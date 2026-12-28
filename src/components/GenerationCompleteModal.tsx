import {
  Archive,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { PLATFORM_ORDER, PLATFORM_PRESETS } from '../data/presets';
import type { PlatformId } from '../types/metadata';

interface MetadataCompleteProps {
  mode: 'metadata';
  open: boolean;
  doneCount: number;
  pendingCount: number;
  errorCount: number;
  platform: PlatformId;
  onPlatformChange: (p: PlatformId) => void;
  exportableCount: number;
  rowIssues?: Array<{ filename: string; reasons: string[] }>;
  onAutoFixIssues?: () => void;
  zipBusy: boolean;
  onDownloadCsv: () => void;
  onDownloadZip: () => void;
  onPreviewCsv: () => void;
  onCopyCsv: () => void;
  onOpenBulkEdit: () => void;
  onClose: () => void;
}

interface PromptCompleteProps {
  mode: 'prompt';
  open: boolean;
  doneCount: number;
  pendingCount: number;
  errorCount: number;
  onDownloadCsv: () => void;
  onDownloadTxt: () => void;
  onCopyAllFlow: () => void;
  onClose: () => void;
}

type GenerationCompleteModalProps = MetadataCompleteProps | PromptCompleteProps;

export function GenerationCompleteModal(props: GenerationCompleteModalProps) {
  const { open, doneCount, pendingCount, errorCount, onClose } = props;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/72 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gen-complete-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-surface border border-line p-5 sm:p-6 shadow-2xl animate-scale-in space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="gen-complete-title" className="text-base font-bold text-ink leading-tight">
              Generation complete
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {props.mode === 'metadata'
                ? 'ফাইল তৈরি সম্পন্ন! নিচে থেকে CSV অথবা CSV + ZIP (শুধু ইমেজ + CSV) ডাউনলোড করুন।'
                : 'প্রম্পট তৈরি সম্পন্ন! নিচে থেকে CSV অথবা TXT ডাউনলোড করুন।'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2.5 text-center">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Done
            </span>
            <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-200 leading-tight mt-0.5">
              {doneCount}
            </p>
          </div>
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-center">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <Clock className="w-3 h-3" aria-hidden="true" />
              Pending
            </span>
            <p className="text-lg font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-200 leading-tight mt-0.5">
              {pendingCount}
            </p>
          </div>
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2.5 text-center">
            <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              Error
            </span>
            <p className="text-lg font-extrabold font-mono tabular-nums text-rose-700 dark:text-rose-200 leading-tight mt-0.5">
              {errorCount}
            </p>
          </div>
        </div>

        {props.mode === 'metadata' ? (
          <div className="space-y-3">
            {props.rowIssues && props.rowIssues.length > 0 ? (
              <div className="rounded-xl border border-amber-400/55 bg-amber-500/12 px-3 py-2.5 text-[11px] text-amber-900 dark:text-amber-200 space-y-2 max-h-40 overflow-y-auto">
                <div className="space-y-1">
                  <p className="font-bold">
                    সতর্কতা: {props.rowIssues.length}টি ফাইলে CSV সমস্যা পাওয়া গেছে (মিস হতে পারে):
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {props.rowIssues.slice(0, 5).map((issue, idx) => (
                      <li key={`${issue.filename}-${idx}`}>
                        <span className="font-mono font-semibold">{issue.filename}</span> — {issue.reasons[0]}
                      </li>
                    ))}
                    {props.rowIssues.length > 5 && (
                      <li>...এবং আরও {props.rowIssues.length - 5}টি ফাইল</li>
                    )}
                  </ul>
                </div>
                {props.onAutoFixIssues && (
                  <button
                    type="button"
                    onClick={props.onAutoFixIssues}
                    className="w-full h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
                  >
                    সব সমস্যা অটো-ঠিক করুন (CSV ও ইমেজ নাম)
                  </button>
                )}
              </div>
            ) : (
              props.exportableCount > 0 && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>সব ফাইল CSV ও স্টক সাইটের জন্য ১০০% প্রস্তুত</span>
                </div>
              )
            )}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/70 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted whitespace-nowrap">
                CSV Export As:
              </span>
              <select
                value={props.platform}
                onChange={(e) => props.onPlatformChange(e.target.value as PlatformId)}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                {PLATFORM_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {PLATFORM_PRESETS[id].name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={props.exportableCount === 0}
              onClick={props.onDownloadCsv}
              className="cosmic-cta w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg disabled:opacity-45 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Download Metadata CSV
            </button>

            <button
              type="button"
              disabled={props.exportableCount === 0 || props.zipBusy}
              onClick={props.onDownloadZip}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-line-strong bg-surface hover:bg-surface-hover disabled:opacity-45 text-ink text-xs font-semibold cursor-pointer transition-colors"
            >
              {props.zipBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-accent-text" aria-hidden="true" />
                  ZIP তৈরি হচ্ছে...
                </>
              ) : (
                <>
                  <Archive className="w-4 h-4 text-accent-text" aria-hidden="true" />
                  Download CSV + ZIP (Images + CSV)
                </>
              )}
            </button>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={props.exportableCount === 0}
                onClick={props.onPreviewCsv}
                className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface hover:bg-surface-hover disabled:opacity-45 text-[11px] font-semibold text-ink-secondary cursor-pointer"
              >
                <Eye className="w-3 h-3" aria-hidden="true" />
                Preview
              </button>
              <button
                type="button"
                disabled={props.exportableCount === 0}
                onClick={props.onCopyCsv}
                className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface hover:bg-surface-hover disabled:opacity-45 text-[11px] font-semibold text-ink-secondary cursor-pointer"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                Copy CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  props.onOpenBulkEdit();
                }}
                className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-semibold text-ink-secondary cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                Bulk Edit
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={doneCount === 0}
              onClick={props.onDownloadCsv}
              className="cosmic-cta w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg disabled:opacity-45 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Download Prompt CSV
            </button>
            <button
              type="button"
              disabled={doneCount === 0}
              onClick={props.onDownloadTxt}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover disabled:opacity-45 text-ink text-xs font-bold cursor-pointer transition-colors"
            >
              <FileText className="w-4 h-4 text-accent-text" aria-hidden="true" />
              Download Prompt TXT
            </button>
            <button
              type="button"
              disabled={doneCount === 0}
              onClick={props.onCopyAllFlow}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-line bg-surface hover:bg-surface-hover disabled:opacity-45 text-[11.5px] font-semibold text-ink-secondary cursor-pointer"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              Copy All Google Flow Prompts
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
