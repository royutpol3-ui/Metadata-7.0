import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Import,
  KeyRound,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { generateAiPrompt, QuotaExceededError, QuotaUpdate } from '../services/aiService';
import { MediaItem } from '../types/metadata';
import { runWithConcurrency } from '../utils/batchUtils';
import { copyTextToClipboard, downloadTextFile, escapeCsvCell } from '../utils/csvExporter';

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
  onOpenApiKeyModal?: () => void;
  onQuotaUpdate: (q: QuotaUpdate) => void;
  onQuotaExceeded: (msg: string) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PromptTab({
  sourceItems,
  userApiKey,
  onOpenApiKeyModal,
  onQuotaUpdate,
  onQuotaExceeded,
  onToast,
}: PromptTabProps) {
  const [items, setItems] = useState<PromptItem[]>([]);
  const [aspectRatio, setAspectRatio] = useState('auto');
  const [detailLevel, setDetailLevel] = useState<'detailed' | 'concise' | 'vector'>('detailed');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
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

  const copiedCount = Object.keys(copiedState.copiedKeys).length;
  const importable = sourceItems.filter((i) => i.frameBlob || (i.sourceFile && !i.isVector && !i.isVideo));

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
    if (next.length > 0) {
      setItems((prev) => [...prev, ...next]);
      onToast(`${next.length}টি ইমেজ প্রম্পট লিস্টে যোগ হয়েছে।`, 'success');
    }
  };

  const handleImportFromTab1 = () => {
    const next: PromptItem[] = [];
    const existingNames = new Set(items.map((x) => x.filename));
    for (const src of importable) {
      if (existingNames.has(src.filename)) continue;
      const blob = src.frameBlob || src.sourceFile;
      if (!blob) continue;
      next.push({
        id: `p-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        filename: src.filename,
        previewUrl: URL.createObjectURL(blob),
        blob,
        status: 'pending',
        googleFlow: '',
        adobeFirefly: '',
        errorMsg: '',
      });
    }
    if (next.length === 0) {
      onToast('নতুন কোনো ইমেজ পাওয়া যায়নি।', 'info');
      return;
    }
    setItems((prev) => [...prev, ...next]);
    onToast(`Tab 1 থেকে ${next.length}টি ইমেজ ইমপোর্ট হয়েছে।`, 'success');
  };

  const clearAll = () => {
    abortRef.current = true;
    items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setItems([]);
    setProgress({ current: 0, total: 0 });
    setCopiedState({ copiedKeys: {}, lastActiveKey: null });
    onToast('সব ইমেজ ও প্রম্পট ক্লিয়ার হয়েছে! নতুন ইমেজ দিন।', 'info');
  };

  const removeItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const hasOwnKey = Boolean(userApiKey && userApiKey.trim().length >= 20);

  const runBatch = async () => {
    const targets = items.filter((i) => i.status !== 'done');
    if (targets.length === 0) return;

    if (!hasOwnKey) {
      onToast('প্রম্পট তৈরি করতে প্রথমে আপনার ফ্রি Google API Key বসান!', 'info');
      onOpenApiKeyModal?.();
      return;
    }

    setProcessing(true);
    abortRef.current = false;
    setProgress({ current: 0, total: targets.length });

    await runWithConcurrency({
      items: targets,
      concurrency: hasOwnKey ? 3 : 1,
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
          setItems((prev) =>
            prev.map((x) =>
              x.id === target.id
                ? {
                    ...x,
                    status: 'done',
                    googleFlow: result.prompts.googleFlow,
                    adobeFirefly: result.prompts.adobeFirefly,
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
          setItems((prev) =>
            prev.map((x) =>
              x.id === target.id ? { ...x, status: 'error', errorMsg: msg } : x
            )
          );
          if (/আজকের ফ্রি AI লিমিট|আজকের ফ্রি লিমিট|API Key টি সঠিক নয়|কাজ করছে না|মেয়াদোত্তীর্ণ|GEMINI_API_KEY/i.test(msg)) {
            abortRef.current = true;
            onToast(msg, 'error');
            return 'stop';
          }
          return 'error';
        }
      },
    });

    setProcessing(false);
  };

  const doneItems = items.filter((i) => i.status === 'done');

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
    const targets = doneItems.filter((i) => Boolean(i.googleFlow));
    const joined = targets.map((i) => i.googleFlow).join('\n\n');
    if (!joined) return;
    const ok = await copyTextToClipboard(joined);
    if (ok) {
      const now = Date.now();
      setCopiedState((prev) => {
        const nextKeys = { ...prev.copiedKeys };
        for (const item of targets) {
          nextKeys[getPromptKey(item.filename, 'flow')] = now;
        }
        return {
          copiedKeys: nextKeys,
          lastActiveKey: getPromptKey(targets[targets.length - 1].filename, 'flow'),
        };
      });
      onToast('সব Google Flow প্রম্পট কপি ও হাইলাইট হয়েছে!', 'success');
    }
  };

  return (
    <div className="space-y-5">
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Image-to-Prompt Reverse Engineer
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              যেকোনো ছবি থেকে Google Flow / Imagen 3 ও Adobe Firefly-এর জন্য কমার্শিয়াল প্রম্পট তৈরি করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenApiKeyModal?.()}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                hasOwnKey
                  ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-400/70 bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_2px_12px_rgba(251,191,36,0.3)]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              {hasOwnKey ? 'API Ready ✓' : 'Set API'}
            </button>
            {importable.length > 0 && (
              <button
                type="button"
                onClick={handleImportFromTab1}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-subtle border border-line hover:border-cyan-400/50 text-xs font-semibold text-ink cursor-pointer transition-colors"
              >
                <Import className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                Tab 1 থেকে নিন ({importable.length})
              </button>
            )}
            <button
              type="button"
              onClick={downloadTxt}
              disabled={doneItems.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover hover:border-violet-400/50 disabled:opacity-40 text-xs font-semibold text-ink cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              .TXT
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={doneItems.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover hover:border-violet-400/50 disabled:opacity-40 text-xs font-semibold text-ink cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
              .CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-line">
          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">Aspect Ratio</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink"
            >
              <option value="auto">Auto-detect</option>
              <option value="16:9">16:9 (Widescreen)</option>
              <option value="3:2">3:2 (Stock Photo)</option>
              <option value="1:1">1:1 (Square)</option>
              <option value="4:5">4:5 (Vertical)</option>
              <option value="9:16">9:16 (Mobile)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">Detail Style</label>
            <select
              value={detailLevel}
              onChange={(e) => setDetailLevel(e.target.value as 'detailed' | 'concise' | 'vector')}
              className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink"
            >
              <option value="detailed">Rich &amp; Commercial</option>
              <option value="concise">Clean &amp; Concise</option>
              <option value="vector">Flat Vector Style</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-end gap-2">
            <button
              type="button"
              onClick={runBatch}
              disabled={processing || items.filter((i) => i.status !== 'done').length === 0}
              className="cosmic-cta flex-1 flex items-center justify-center gap-2 h-[38px] px-4 rounded-xl disabled:opacity-45 text-white text-xs font-bold cursor-pointer transition-all"
            >
              <Wand2 className="w-4 h-4" />
              {processing ? `প্রসেস হচ্ছে (${progress.current}/${progress.total})` : 'Generate All Prompts'}
            </button>
            {processing && (
              <button
                type="button"
                onClick={() => {
                  abortRef.current = true;
                }}
                className="flex items-center gap-1 h-[38px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            )}
            <button
              type="button"
              onClick={clearAll}
              disabled={items.length === 0 && copiedCount === 0}
              className="inline-flex items-center gap-1.5 h-[38px] px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white disabled:opacity-40 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              সব ক্লিয়ার
            </button>
          </div>
        </div>
      </section>

      <section
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
        className="cosmic-dropzone rounded-2xl border-dashed p-8 sm:p-10 text-center cursor-pointer transition-all hover:border-cyan-400/60"
      >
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
        <div className="cosmic-icon-glow w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <Upload className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
        </div>
        <p className="text-sm sm:text-[15px] font-semibold text-ink">
          একাধিক JPG / PNG / WebP ইমেজ এখানে ড্র্যাগ বা ক্লিক করে আপলোড করুন
        </p>
      </section>

      {(doneItems.length > 0 || copiedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
              সর্বশেষ কপি (কাজ চলছে)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
              আগে কপি করা হয়েছে ({copiedCount})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {copiedCount > 0 && (
              <button
                type="button"
                onClick={resetCopiedMarks}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-amber-500/70 text-xs font-medium text-ink-muted hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                কপি মার্ক রিসেট
              </button>
            )}
            {doneItems.length > 0 && (
              <button
                type="button"
                onClick={copyAllFlow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-accent text-xs font-medium text-ink cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-accent-text" />
                সব Google Flow প্রম্পট কপি করুন
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {items.map((item) => {
          const flowKey = getPromptKey(item.filename, 'flow');
          const fireflyKey = getPromptKey(item.filename, 'firefly');
          const isFlowActive = copiedState.lastActiveKey === flowKey;
          const isFlowCopied = Boolean(copiedState.copiedKeys[flowKey]);
          const isFireflyActive = copiedState.lastActiveKey === fireflyKey;
          const isFireflyCopied = Boolean(copiedState.copiedKeys[fireflyKey]);
          const cardActive = isFlowActive || isFireflyActive;
          const cardAnyCopied = isFlowCopied || isFireflyCopied;

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-4 flex flex-col lg:flex-row gap-4 transition-colors ${
                cardActive
                  ? 'border-amber-500/80 dark:border-amber-400/90 bg-amber-50 dark:bg-amber-950/20 ring-1 ring-amber-400/35'
                  : cardAnyCopied
                    ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/20'
                    : 'border-line bg-surface'
              }`}
            >
              <div className="w-full lg:w-44 shrink-0 space-y-2">
                <img
                  src={item.previewUrl}
                  alt={item.filename}
                  className="w-full h-32 object-contain rounded-lg bg-surface-subtle border border-line"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-ink-muted truncate">{item.filename}</span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    aria-label="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      item.status === 'done'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : item.status === 'processing'
                          ? 'bg-accent-soft text-accent-text'
                          : item.status === 'error'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.status.toUpperCase()}
                  </span>
                  {cardActive ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 border border-amber-400/50">
                      কাজ চলছে
                    </span>
                  ) : cardAnyCopied ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                      <Check className="w-2.5 h-2.5" />
                      ব্যবহৃত
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex-1 space-y-2.5 text-xs min-w-0">
                {item.errorMsg && (
                  <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-rose-700 dark:text-rose-300">
                    {item.errorMsg}
                  </div>
                )}

                <div
                  className={`rounded-lg border p-2.5 transition-colors ${
                    isFlowActive
                      ? 'border-amber-400 bg-amber-500/10'
                      : isFlowCopied
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-transparent p-0'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          isFlowActive
                            ? 'text-amber-700 dark:text-amber-300'
                            : isFlowCopied
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-accent-text'
                        }`}
                      >
                        Google Flow / Imagen 3
                      </span>
                      {isFlowActive && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                          এখন কাজ চলছে
                        </span>
                      )}
                      {!isFlowActive && isFlowCopied && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-800 dark:text-emerald-200">
                          কপি করা হয়েছে
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (await copyTextToClipboard(item.googleFlow)) {
                          markPromptCopied(item.filename, 'flow');
                          onToast('Google Flow প্রম্পট কপি ও হাইলাইট হয়েছে!', 'success');
                        }
                      }}
                      disabled={!item.googleFlow}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold disabled:opacity-40 cursor-pointer transition-colors ${
                        isFlowActive
                          ? 'bg-amber-400 text-slate-950'
                          : isFlowCopied
                            ? 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/50 hover:bg-emerald-500/35'
                            : 'bg-surface-subtle text-ink border border-line hover:border-accent hover:text-accent-text'
                      }`}
                    >
                      {isFlowCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {isFlowActive ? 'কপি করা (কাজ চলছে)' : isFlowCopied ? 'আবার কপি' : 'Copy'}
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    readOnly
                    value={item.googleFlow}
                    placeholder="প্রম্পট তৈরি করতে Generate চাপুন..."
                    className={`w-full rounded-lg border p-2.5 text-xs resize-none ${
                      isFlowActive
                        ? 'border-amber-400/60 bg-surface text-amber-900 dark:text-amber-100'
                        : isFlowCopied
                          ? 'border-emerald-500/45 bg-surface text-emerald-900 dark:text-emerald-100'
                          : 'border-line bg-surface-subtle text-ink'
                    }`}
                  />
                </div>

                <div
                  className={`rounded-lg border p-2.5 transition-colors ${
                    isFireflyActive
                      ? 'border-amber-400 bg-amber-500/10'
                      : isFireflyCopied
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-transparent p-0'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          isFireflyActive
                            ? 'text-amber-700 dark:text-amber-300'
                            : isFireflyCopied
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        Adobe Firefly
                      </span>
                      {isFireflyActive && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                          এখন কাজ চলছে
                        </span>
                      )}
                      {!isFireflyActive && isFireflyCopied && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-800 dark:text-emerald-200">
                          কপি করা হয়েছে
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (await copyTextToClipboard(item.adobeFirefly)) {
                          markPromptCopied(item.filename, 'firefly');
                          onToast('Adobe Firefly প্রম্পট কপি ও হাইলাইট হয়েছে!', 'success');
                        }
                      }}
                      disabled={!item.adobeFirefly}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold disabled:opacity-40 cursor-pointer transition-colors ${
                        isFireflyActive
                          ? 'bg-amber-400 text-slate-950'
                          : isFireflyCopied
                            ? 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/50 hover:bg-emerald-500/35'
                            : 'bg-surface-subtle text-ink border border-line hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300'
                      }`}
                    >
                      {isFireflyCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {isFireflyActive ? 'কপি করা (কাজ চলছে)' : isFireflyCopied ? 'আবার কপি' : 'Copy'}
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    readOnly
                    value={item.adobeFirefly}
                    placeholder="প্রম্পট তৈরি করতে Generate চাপুন..."
                    className={`w-full rounded-lg border p-2.5 text-xs resize-none ${
                      isFireflyActive
                        ? 'border-amber-400/60 bg-surface text-amber-900 dark:text-amber-100'
                        : isFireflyCopied
                          ? 'border-emerald-500/45 bg-surface text-emerald-900 dark:text-emerald-100'
                          : 'border-line bg-surface-subtle text-ink'
                    }`}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
