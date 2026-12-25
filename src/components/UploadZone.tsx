import { CloudUpload, FilePlus2, Layers } from 'lucide-react';
import { DragEvent, KeyboardEvent, useRef, useState } from 'react';

interface UploadZoneProps {
  compact: boolean;
  isProcessing: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleBatch: () => void;
}

const FORMAT_PILLS: Array<{ label: string; cls: string }> = [
  {
    label: 'JPG',
    cls: 'border-sky-400/45 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  {
    label: 'PNG',
    cls: 'border-indigo-400/45 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
  {
    label: 'WebP',
    cls: 'border-emerald-400/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  {
    label: 'EPS',
    cls: 'border-violet-400/45 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  {
    label: 'AI',
    cls: 'border-amber-400/45 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  {
    label: 'SVG',
    cls: 'border-pink-400/45 bg-pink-500/12 text-pink-700 dark:text-pink-300',
  },
  {
    label: 'MP4',
    cls: 'border-purple-400/45 bg-purple-500/12 text-purple-700 dark:text-purple-300',
  },
];

export function UploadZone({
  compact,
  isProcessing,
  onFilesSelected,
  onLoadSampleBatch,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Drop JPG, PNG, or EPS files here or click to browse"
      onClick={openPicker}
      onKeyDown={handleKeyDown}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`cosmic-dropzone rounded-2xl overflow-hidden transition-all cursor-pointer select-none ${
        isDragging ? 'ring-2 ring-cyan-400/80 scale-[1.004]' : 'hover:border-cyan-400/50'
      } ${
        compact
          ? 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'
          : 'px-6 py-11 sm:py-14 flex flex-col items-center justify-center text-center min-h-[340px]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.eps,.ai,.svg,.mp4,.mov,.webm,.m4v,image/jpeg,image/png,image/webp,application/postscript,image/x-eps,application/illustrator,image/svg+xml,video/mp4,video/quicktime,video/webm"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {compact ? (
        <>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400/25 via-indigo-500/25 to-fuchsia-500/25 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <FilePlus2 className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">
                {isDragging ? 'Release to add files' : 'Drop JPG, PNG, WebP, EPS, AI, SVG, or Video files'}
              </p>
              <p className="text-xs text-ink-muted">
                AI Vision generates accurate titles &amp; keywords — no API key required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPicker();
            }}
            disabled={isProcessing}
            className="cosmic-cta px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? 'Reading...' : 'Browse Files'}
          </button>
        </>
      ) : (
        <div className="max-w-xl w-full flex flex-col items-center relative">
          {/* Cosmic Floating File Orb Illustration */}
          <div className="relative w-full max-w-[420px] h-[168px] flex items-center justify-center mb-3 pointer-events-none">
            {/* Soft nebula halo behind orb */}
            <div
              aria-hidden="true"
              className="absolute w-52 h-52 rounded-full bg-gradient-to-tr from-cyan-400/25 via-indigo-500/28 to-fuchsia-500/25 blur-2xl"
            />

            {/* Delicate orbital rings */}
            <svg
              aria-hidden="true"
              viewBox="0 0 420 168"
              className="absolute inset-0 w-full h-full opacity-55 dark:opacity-75"
              fill="none"
            >
              <defs>
                <linearGradient id="cosmic-orbit-a" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.1" />
                  <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#c084fc" stopOpacity="0.1" />
                </linearGradient>
                <linearGradient id="cosmic-orbit-b" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.1" />
                  <stop offset="50%" stopColor="#818cf8" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#e879f9" stopOpacity="0.15" />
                </linearGradient>
              </defs>
              <ellipse
                cx="210"
                cy="90"
                rx="156"
                ry="42"
                stroke="url(#cosmic-orbit-a)"
                strokeWidth="1.4"
                transform="rotate(-9 210 90)"
              />
              <ellipse
                cx="210"
                cy="86"
                rx="132"
                ry="48"
                stroke="url(#cosmic-orbit-b)"
                strokeWidth="1.2"
                strokeDasharray="6 6"
                transform="rotate(8 210 86)"
              />
            </svg>

            {/* Left floating format badges */}
            <div className="hidden sm:flex flex-col items-end gap-2.5 absolute left-4 top-6 animate-float-slow">
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-[10px] font-bold tracking-wider text-white shadow-[0_6px_18px_rgba(99,102,241,0.45)] -rotate-12 translate-x-7">
                PNG
              </span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-sky-400 to-cyan-600 text-[10px] font-bold tracking-wider text-white shadow-[0_6px_18px_rgba(14,165,233,0.45)] -rotate-6 -translate-x-1">
                JPG
              </span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 text-[10px] font-bold tracking-wider text-white shadow-[0_6px_18px_rgba(16,185,129,0.45)] rotate-6 translate-x-8">
                WebP
              </span>
            </div>

            {/* Right floating format badges */}
            <div className="hidden sm:flex flex-col items-start gap-2.5 absolute right-4 top-6 animate-float-delayed">
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-fuchsia-500 to-purple-600 text-[10px] font-bold tracking-wider text-white shadow-[0_6px_18px_rgba(192,38,211,0.45)] rotate-12 -translate-x-7">
                EPS
              </span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-[10px] font-bold tracking-wider text-slate-950 shadow-[0_6px_18px_rgba(245,158,11,0.45)] rotate-6 translate-x-1">
                AI
              </span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-[10px] font-bold tracking-wider text-white shadow-[0_6px_18px_rgba(124,58,237,0.45)] -rotate-6 -translate-x-8">
                MP4
              </span>
            </div>

            {/* Central glowing cloud-upload orb */}
            <div className="relative flex items-center justify-center w-28 h-28 rounded-full bg-gradient-to-br from-cyan-400/25 via-indigo-500/20 to-fuchsia-500/25 border border-cyan-300/45 shadow-[0_0_48px_rgba(56,189,248,0.35),inset_0_0_24px_rgba(255,255,255,0.2)]">
              <div className="w-[82px] h-[82px] rounded-full bg-gradient-to-br from-cyan-300/35 via-sky-400/25 to-violet-500/35 border border-white/40 flex items-center justify-center shadow-[0_0_28px_rgba(139,92,246,0.4)]">
                <CloudUpload
                  className="w-10 h-10 text-cyan-700 dark:text-white drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <h2 className="text-xl sm:text-[26px] font-bold tracking-tight text-ink [text-wrap:balance]">
            {isDragging ? 'Drop files to begin tagging' : 'Drop stock files for AI metadata & SEO'}
          </h2>
          <p className="mt-2.5 text-sm text-ink-muted leading-relaxed max-w-md">
            Drag and drop JPG, PNG, WebP, EPS, AI, SVG, or MP4/MOV clips. Generate accurate image-aware titles, keywords, and platform-ready CSV exports.
          </p>

          {/* Colorful Format Pills */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {FORMAT_PILLS.map((pill) => (
              <span
                key={pill.label}
                className={`px-3 py-1 rounded-full border text-[11px] font-semibold tracking-wide ${pill.cls}`}
              >
                {pill.label}
              </span>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openPicker();
              }}
              disabled={isProcessing}
              className="cosmic-cta px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? 'Reading files...' : 'Select Images / Vectors / Video'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLoadSampleBatch();
              }}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-line bg-surface-subtle hover:border-cyan-400/60 text-sm font-medium text-ink transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-4 h-4 text-accent-text" aria-hidden="true" />
              Load Sample Batch
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
