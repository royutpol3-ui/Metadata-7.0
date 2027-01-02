import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Copy,
  Download,
  Import,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  generateAiPrompt,
  getUserGeminiApiKeys,
  QuotaExceededError,
  QuotaUpdate,
} from '../services/aiService';
import { MediaItem } from '../types/metadata';
import { runWithConcurrency } from '../utils/batchUtils';
import { copyTextToClipboard, downloadTextFile, escapeCsvCell } from '../utils/csvExporter';
import { ensureCopyrightSafePrompt } from '../utils/promptSafety';
import { GenerationCompleteModal } from './GenerationCompleteModal';

const COPIED_PROMPTS_STORAGE_KEY = 'roy-metadata-pro:copied-prompts:v1';

interface CopiedPromptState {
  copiedKeys: Record<string, number>;
  lastActiveKey: string | null;
}

function loadCopiedPromptState(): CopiedPromptState {
  try {
    const raw = window.localStorage.getItem(COPIED_PROMPTS_STORAGE_KEY);
    if (!raw) return { copiedKeys: {}, lastActiveKey: null };
    const parsed = JSON.parse(raw) as Partial<CopiedPromptState>;
    return {
      copiedKeys: parsed.copiedKeys && typeof parsed.copiedKeys === 'object' ? parsed.copiedKeys : {},
      lastActiveKey: typeof parsed.lastActiveKey === 'string' ? parsed.lastActiveKey : null,
    };
  } catch {
    return { copiedKeys: {}, lastActiveKey: null };
  }
}

function getPromptKey(filename: string, kind: 'flow' | 'firefly'): string {
  return `${filename}::${kind}`;
}

export interface PromptItem {
  id: string;
  filename: string;
  previewUrl: string;
  blob: Blob;
  status: 'pending' | 'processing' | 'done' | 'error';
  googleFlow: string;
  adobeFirefly: string;
  errorMsg: string;
}

interface PromptTabProps {
  sourceItems: MediaItem[];
  userApiKey?: string;
  canBypassQuotaLimits?: boolean;
  onBeforeRun?: () => boolean;
  onOpenApiKeyModal?: () => void;
  onSwitchToMetadata?: () => void;
  onQuotaUpdate: (q: QuotaUpdate) => void;
  onQuotaExceeded: (msg: string) => void;
  onRecordActivity?: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PromptTab({
  sourceItems,
  userApiKey,
  canBypassQuotaLimits = false,
  onBeforeRun,
  onOpenApiKeyModal,
  onSwitchToMetadata,
  onQuotaUpdate,
  onQuotaExceeded,
  onRecordActivity,
  onToast,
}: PromptTabProps) {
  const [items, setItems] = useState<PromptItem[]>([]);
  const [aspectRatio, setAspectRatio] = useState('auto');
  const [detailLevel, setDetailLevel] = useState<'detailed' | 'concise' | 'vector'>('detailed');
  const [whiteBgOnly, setWhiteBgOnly] = useState(false);
  const [includeCameraParams, setIncludeCameraParams] = useState(false);
  const [promptView, setPromptView] = useState<'flow' | 'firefly'>('flow');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [copiedState, setCopiedState] = useState<CopiedPromptState>(loadCopiedPromptState);
  const abortRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(COPIED_PROMPTS_STORAGE_KEY, JSON.stringify(copiedState));
    } catch {
      // Ignore storage quota errors
    }
  }, [copiedState]);

  const markPromptCopied = (filename: string, kind: 'flow' | 'firefly') => {
    const key = getPromptKey(filename, kind);
    setCopiedState((prev) => ({
      copiedKeys: { ...prev.copiedKeys, [key]: Date.now() },
      lastActiveKey: key,
    }));
  };

  const resetCopiedMarks = () => {
    setCopiedState({ copiedKeys: {}, lastActiveKey: null });
    onToast('সব প্রম্পটের কপি হাইলাইট রিসেট করা হয়েছে।', 'info');
  };

  const hasOwnKey =
    (userApiKey && userApiKey.trim().length >= 20) ||
    getUserGeminiApiKeys().activeKeys.length > 0;
  const copiedCount = Object.keys(copiedState.copiedKeys).length;
  const importable = sourceItems.filter((i) => i.frameBlob || (i.sourceFile && !i.isVector && !i.isVideo));

  const doneItems = items.filter((i) => i.status === 'done');
  const pendingItems = items.filter((i) => i.status === 'pending' || i.status === 'processing');
  const errorItems = items.filter((i) => i.status === 'error');

  const addFiles = (files: FileList | File[]) => {
    const next: PromptItem[] = [];
    for (const file of Array.from(files)) {
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
        continue;
      }
      next.push({
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        filename: file.name,
        previewUrl: URL.createObjectURL(file),
        blob: file,
        status: 'pending',
        googleFlow: '',
        adobeFirefly: '',
        errorMsg: '',
      });
    }
    if (next.length === 0) {
      onToast('সঠিক JPG, PNG বা WebP ইমেজ সিলেক্ট করুন।', 'info');
      return;
    }
    setItems((prev) => [...prev, ...next]);
    onToast(`${next.length}টি ইমেজ যুক্ত হয়েছে।`, 'success');
  };

  const handleImportFromTab1 = () => {
    const added: PromptItem[] = [];
    for (const src of importable) {
      const blob = src.frameBlob || src.sourceFile;
      if (!blob) continue;
      added.push({
        id: `p-imp-${src.id}-${Math.random().toString(36).slice(2, 6)}`,
        filename: src.filename,
        previewUrl: URL.createObjectURL(blob),
        blob,
        status: 'pending',
        googleFlow: '',
        adobeFirefly: '',
        errorMsg: '',
      });
    }
    if (added.length === 0) return;
    setItems((prev) => [...prev, ...added]);
    onToast(`Metadata ট্যাব থেকে ${added.length}টি ইমেজ নেওয়া হয়েছে।`, 'success');
  };

  const clearAll = () => {
    items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setItems([]);
    setCompleteModalOpen(false);
    setCopiedState({ copiedKeys: {}, lastActiveKey: null });
    onToast('সব প্রম্পট ও কপি হাইলাইট ক্লিয়ার হয়েছে।', 'info');
  };

  const removeItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const resetControls = () => {
    setAspectRatio('auto');
    setDetailLevel('detailed');
    setWhiteBgOnly(false);
    setIncludeCameraParams(false);
    onToast('Prompt controls রিসেট হয়েছে।', 'info');
  };

  const applyPromptModifiers = (rawPrompt: string): string => {
    const parts = [rawPrompt.trim()];
    if (whiteBgOnly && !/pure white background|isolated on white/i.test(rawPrompt)) {
      parts.push('isolated on a pure seamless white studio background');
    }
    if (includeCameraParams && !/mm lens|f\/|aperture|depth of field/i.test(rawPrompt)) {
      parts.push('shot on 50mm lens, f/2.8, soft studio lighting, crisp focus');
    }
    const combined = parts.filter(Boolean).join(', ');
    return combined ? ensureCopyrightSafePrompt(combined, 1200) : '';
  };

  const runItems = async (targets: PromptItem[], openCompleteAfter: boolean) => {
    if (targets.length === 0) return;
    if (onBeforeRun && !onBeforeRun()) return;
    if (!hasOwnKey) {
      onToast('প্রম্পট তৈরি করতে প্রথমে আপনার ফ্রি Google API Key বসান!', 'info');
      onOpenApiKeyModal?.();
      return;
    }

    setProcessing(true);
    abortRef.current = false;
    setProgress({ current: 0, total: targets.length });
    let anySuccess = false;

    await runWithConcurrency({
      items: targets,
      concurrency: canBypassQuotaLimits ? 3 : 1,
      shouldStop: () => abortRef.current,
      onProgress: (completed, total) => setProgress({ current: completed, total }),
      worker: async (target) => {
        setItems((prev) =>
          prev.map((x) => (x.id === target.id ? { ...x, status: 'processing', errorMsg: '' } : x))
        );
        try {
          const result = await generateAiPrompt({
            imageBlob: target.blob,
            filename: target.filename,
            aspectRatio,
            detailLevel,
            userApiKey,
          });
          if (result.quota) onQuotaUpdate(result.quota);
          else onRecordActivity?.();
          anySuccess = true;
          setItems((prev) =>
            prev.map((x) =>
              x.id === target.id
                ? {
                    ...x,
                    status: 'done',
                    googleFlow: applyPromptModifiers(result.prompts.googleFlow),
                    adobeFirefly: applyPromptModifiers(result.prompts.adobeFirefly),
                    errorMsg: '',
                  }
                : x
            )
          );
          return 'ok';
        } catch (err) {
          if (err instanceof QuotaExceededError) {
            setItems((prev) =>
              prev.map((x) => (x.id === target.id ? { ...x, status: 'pending' } : x))
            );
            abortRef.current = true;
            onQuotaExceeded(err.message);
            return 'stop';
          }
          const msg = err instanceof Error ? err.message : 'প্রম্পট তৈরি হয়নি।';
          console.error('[PromptTab] Prompt generation failed for item:', {
            filename: target.filename,
            message: msg,
            error: err,
          });
          setItems((prev) =>
            prev.map((x) =>
              x.id === target.id ? { ...x, status: 'error', errorMsg: msg } : x
            )
          );
          if (/ফ্রী লিমিট শেষ|আজকের ফ্রি AI লিমিট|আজকের ফ্রি লিমিট/i.test(msg)) {
            abortRef.current = true;
            onQuotaExceeded(msg);
            return 'stop';
          }
          if (/API Key টি সঠিক নয়|কাজ করছে না|মেয়াদোত্তীর্ণ|GEMINI_API_KEY/i.test(msg)) {
            abortRef.current = true;
            onToast(msg, 'error');
            onOpenApiKeyModal?.();
            return 'stop';
          }
          if (/DB_403_PERMISSION_DENIED|CLIENT_COMMIT_FAILED|QUOTA_COMMIT_NOT_VERIFIED|QUOTA_RECORD_FAILED/i.test(msg)) {
            onToast(msg, 'error');
          }
          return 'error';
        }
      },
    });

    setProcessing(false);
    if (openCompleteAfter && anySuccess && !abortRef.current) {
      setCompleteModalOpen(true);
    }
  };

  const runBatch = () => {
    const targets = items.filter((i) => i.status !== 'done');
    void runItems(targets, true);
  };

  const downloadTxt = () => {
    if (doneItems.length === 0) return;
    const text = doneItems
      .map(
        (i, idx) =>
          `### ${idx + 1}. ${i.filename}\nGoogle Flow / Imagen 3:\n${i.googleFlow}\n\nAdobe Firefly:\n${i.adobeFirefly}\n`
      )
      .join('\n----------------------------------------\n\n');
    downloadTextFile(text, `roy-prompts-${new Date().toISOString().slice(0, 10)}.txt`, 'text/plain;charset=utf-8');
  };

  const downloadCsv = () => {
    if (doneItems.length === 0) return;
    const rows = [
      ['Filename', 'Google Flow / Imagen 3', 'Adobe Firefly'],
      ...doneItems.map((i) => [i.filename, i.googleFlow, i.adobeFirefly]),
    ];
    const body = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    downloadTextFile(body, `roy-prompts-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
  };

  const copyAllFlow = async () => {
    if (doneItems.length === 0) return;
    const ok = await copyTextToClipboard(doneItems.map((i) => i.googleFlow).join('\n\n'));
    if (ok) {
      const now = Date.now();
      setCopiedState((prev) => {
        const nextKeys = { ...prev.copiedKeys };
        for (const item of doneItems) nextKeys[getPromptKey(item.filename, 'flow')] = now;
        const last = doneItems[doneItems.length - 1];
        return { copiedKeys: nextKeys, lastActiveKey: getPromptKey(last.filename, 'flow') };
      });
      onToast('সব Google Flow প্রম্পট কপি ও হাইলাইট হয়েছে!', 'success');
    }
  };

  const activeTargetsCount = items.filter((i) => i.status !== 'done').length;

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start pb-20">
      {/* Left Sticky Card: Lightweight Generation Controls */}
      <aside className="w-full lg:w-[318px] xl:w-[336px] shrink-0">
        <div className="surface-card rounded-2xl p-4 space-y-4 lg:sticky lg:top-[84px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-[14.5px] font-bold text-ink">
              <Settings className="w-4 h-4 text-accent-text" aria-hidden="true" />
              Generation Controls
            </h2>
            <button
              type="button"
              onClick={resetControls}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line bg-surface-subtle hover:bg-surface-hover text-[11px] font-semibold text-ink-secondary hover:text-ink cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          </div>

          {/* Mode Toggle + Set API */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-full border border-line bg-surface-subtle/80 p-1 gap-0.5">
              <button
                type="button"
                onClick={() => onSwitchToMetadata?.()}
                className="px-3.5 py-1.5 rounded-full text-ink-secondary hover:text-ink text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                Metadata
              </button>
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-sky-600 to-cyan-600 text-white text-xs font-bold shadow-xs cursor-default whitespace-nowrap"
              >
                Prompts
              </button>
            </div>
            <button
              type="button"
              onClick={() => onOpenApiKeyModal?.()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                hasOwnKey
                  ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-400/75 bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-xs'
              }`}
            >
              <KeyRound className="w-3 h-3" aria-hidden="true" />
              {hasOwnKey ? 'API Ready ✓' : 'Set API'}
            </button>
          </div>

          <div className="space-y-3 pt-2 border-t border-line/70">
            {/* White Background toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={whiteBgOnly}
              onClick={() => setWhiteBgOnly((v) => !v)}
              className="w-full flex items-center justify-between gap-2 py-0.5 text-left cursor-pointer"
            >
              <span className="text-[12px] font-medium text-ink">White Background Image</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
                  whiteBgOnly ? 'bg-sky-500' : 'bg-slate-400/35 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
                    whiteBgOnly ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>

            {/* Camera Parameters toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={includeCameraParams}
              onClick={() => setIncludeCameraParams((v) => !v)}
              className="w-full flex items-center justify-between gap-2 py-0.5 text-left cursor-pointer"
            >
              <span className="text-[12px] font-medium text-ink">Camera Parameters</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
                  includeCameraParams ? 'bg-sky-500' : 'bg-slate-400/35 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
                    includeCameraParams ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>

            {/* Detail Style */}
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-ink-secondary">Detail Style</label>
              <select
                value={detailLevel}
                onChange={(e) => setDetailLevel(e.target.value as 'detailed' | 'concise' | 'vector')}
                className="cosmic-input w-full rounded-xl px-3 py-2 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="detailed">Rich &amp; Commercial</option>
                <option value="concise">Clean &amp; Concise</option>
                <option value="vector">Flat Vector Style</option>
              </select>
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-ink-secondary">Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="cosmic-input w-full rounded-xl px-3 py-2 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="auto">Auto-detect</option>
                <option value="16:9">16:9 (Widescreen)</option>
                <option value="3:2">3:2 (Stock Photo)</option>
                <option value="1:1">1:1 (Square)</option>
                <option value="4:5">4:5 (Vertical)</option>
                <option value="9:16">9:16 (Mobile)</option>
              </select>
            </div>

            {importable.length > 0 && (
              <button
                type="button"
                onClick={handleImportFromTab1}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-surface-subtle border border-line hover:border-cyan-400/50 text-xs font-semibold text-ink cursor-pointer transition-colors"
              >
                <Import className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                Metadata ট্যাব থেকে নিন ({importable.length})
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Right Workspace */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Upload Files Box */}
        <section
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
          className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div>
            <h2 className="text-base font-bold text-ink">Upload Files</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              রেফারেন্স ইমেজ আপলোড করুন — ৮৫%+ মিল রেখে Google Flow ও Adobe Firefly প্রম্পট তৈরি হবে।
            </p>
          </div>
          <div className="cosmic-dropzone rounded-xl border-dashed py-8 px-4 text-center cursor-pointer transition-all hover:border-cyan-400/60">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="cosmic-icon-glow w-11 h-11 rounded-2xl flex items-center justify-center mx-auto mb-2.5">
              <Upload className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
            </div>
            <p className="text-sm font-semibold text-ink">Drag &amp; drop files here, or click to select</p>
            <p className="text-[11px] text-ink-muted mt-1">JPG, PNG, WebP ইমেজ সাপোর্ট করে</p>
          </div>
        </section>

        {/* Single Clean Action Bar */}
        <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink-secondary">
            {items.length === 0 ? 'No files uploaded yet.' : `${items.length} file(s) loaded.`}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={clearAll}
              disabled={items.length === 0 && copiedCount === 0}
              className="h-9 px-3.5 rounded-full border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
            >
              Clear All
            </button>
            {processing && (
              <button
                type="button"
                onClick={() => {
                  abortRef.current = true;
                }}
                className="inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Stop
              </button>
            )}
            {doneItems.length > 0 && activeTargetsCount === 0 ? (
              <>
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="cosmic-cta inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Prompt CSV
                </button>
                <button
                  type="button"
                  onClick={downloadTxt}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-ink cursor-pointer"
                >
                  .TXT
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={runBatch}
                disabled={processing || activeTargetsCount === 0}
                className="inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating ({progress.current}/{progress.total})
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3.5 h-3.5" />
                    Generate Prompts
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Summary & Engine Switch */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="font-semibold">Summary:</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold">
                {doneItems.length} done
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-800 dark:text-amber-200 font-semibold">
                {pendingItems.length} pending
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 font-semibold">
                {errorItems.length} error
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPromptView('flow')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    promptView === 'flow' ? 'bg-accent-soft text-accent-text' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Google Flow
                </button>
                <button
                  type="button"
                  onClick={() => setPromptView('firefly')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    promptView === 'firefly' ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Adobe Firefly
                </button>
              </div>
              {copiedCount > 0 && (
                <button
                  type="button"
                  onClick={resetCopiedMarks}
                  className="text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  Reset Copy Marks ({copiedCount})
                </button>
              )}
              {doneItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => void copyAllFlow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface hover:border-accent text-[11px] font-semibold text-ink cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy All
                </button>
              )}
            </div>
          </div>
        )}

        {/* Lightweight Clean Table/List (matching reference video!) */}
        {items.length > 0 ? (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    <th className="py-2.5 px-3 w-10 text-center">SN</th>
                    <th className="py-2.5 px-3 w-28">Preview</th>
                    <th className="py-2.5 px-3">
                      Prompt ({promptView === 'flow' ? 'Google Flow / Imagen 3' : 'Adobe Firefly'})
                    </th>
                    <th className="py-2.5 px-3 w-32 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((item, idx) => {
                    const text = promptView === 'flow' ? item.googleFlow : item.adobeFirefly;
                    const pKey = getPromptKey(item.filename, promptView);
                    const isCopied = Boolean(copiedState.copiedKeys[pKey]);
                    const isActive = copiedState.lastActiveKey === pKey;

                    return (
                      <tr
                        key={item.id}
                        className={`align-top transition-colors ${
                          isActive
                            ? 'bg-amber-500/8'
                            : isCopied
                              ? 'bg-emerald-500/6'
                              : 'hover:bg-surface-subtle/35'
                        }`}
                      >
                        <td className="py-3 px-3 text-center text-xs font-mono text-ink-muted">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <div className="w-24 space-y-1">
                            <img
                              src={item.previewUrl}
                              alt={item.filename}
                              className="w-24 h-16 object-cover rounded-lg border border-line bg-surface-subtle"
                            />
                            <p className="text-[10px] font-mono text-ink-muted truncate" title={item.filename}>
                              {item.filename}
                            </p>
                          </div>
                        </td>
                        <td className="py-3 px-3 min-w-[260px]">
                          {item.errorMsg ? (
                            <p className="text-xs text-rose-600 dark:text-rose-300">{item.errorMsg}</p>
                          ) : text ? (
                            <div className="space-y-2">
                              <textarea
                                rows={3}
                                readOnly
                                value={text}
                                className="w-full rounded-lg border border-line bg-surface-subtle/60 px-2.5 py-2 text-xs text-ink leading-relaxed resize-y focus:outline-none"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (await copyTextToClipboard(text)) {
                                      markPromptCopied(item.filename, promptView);
                                      onToast(
                                        `${promptView === 'flow' ? 'Google Flow' : 'Adobe Firefly'} প্রম্পট কপি হয়েছে!`,
                                        'success'
                                      );
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                    isActive
                                      ? 'bg-amber-400 text-slate-950'
                                      : isCopied
                                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50'
                                        : 'bg-surface border border-line hover:border-cyan-400/60 text-ink'
                                  }`}
                                >
                                  {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  {isCopied ? 'Copied ✓' : 'Copy'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-ink-muted italic">
                              Generate চাপলে এখানে প্রম্পট দেখা যাবে...
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex flex-col items-end gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                                item.status === 'done'
                                  ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : item.status === 'processing'
                                    ? 'border-sky-400/45 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                    : item.status === 'error'
                                      ? 'border-rose-400/45 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                      : 'border-amber-400/45 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                              }`}
                            >
                              {item.status === 'processing' && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                              {item.status === 'done'
                                ? 'Done'
                                : item.status === 'processing'
                                  ? 'Working'
                                  : item.status === 'error'
                                    ? 'Error'
                                    : 'Pending'}
                            </span>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={processing}
                                onClick={() => void runItems([item], false)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover disabled:opacity-45 text-[10.5px] font-semibold text-ink cursor-pointer"
                              >
                                <RefreshCw className="w-2.5 h-2.5" />
                                {item.status === 'done' ? 'Redo' : 'Run'}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                aria-label="Remove"
                                className="inline-flex items-center justify-center w-6 h-6 rounded-lg border border-line bg-surface-subtle hover:bg-rose-500/15 text-ink-muted hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="surface-card rounded-2xl py-10 px-6 text-center text-xs text-ink-muted">
            আপনার তৈরি করা প্রম্পটগুলো এখানে পরিষ্কার টেবিলে দেখা যাবে।
          </div>
        )}
      </div>

      {/* Floating Bottom-Center Export / Download Pill */}
      {doneItems.length > 0 && (
        <button
          type="button"
          onClick={() => setCompleteModalOpen(true)}
          className="cosmic-cta fixed bottom-5 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-xs font-semibold shadow-md cursor-pointer transition-colors"
        >
          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
          Export / Download
        </button>
      )}

      <GenerationCompleteModal
        mode="prompt"
        open={completeModalOpen}
        doneCount={doneItems.length}
        pendingCount={pendingItems.length}
        errorCount={errorItems.length}
        onDownloadCsv={downloadCsv}
        onDownloadTxt={downloadTxt}
        onCopyAllFlow={() => void copyAllFlow()}
        onClose={() => setCompleteModalOpen(false)}
      />
    </div>
  );
}
