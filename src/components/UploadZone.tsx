import { CloudUpload, FilePlus2, Layers } from 'lucide-react';
import { DragEvent, KeyboardEvent, useRef, useState } from 'react';

interface UploadZoneProps {
  compact: boolean;
  isProcessing: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleBatch: () => void;
}

const FORMAT_LABELS = ['JPG', 'PNG', 'WebP', 'EPS', 'AI', 'SVG', 'MP4'];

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
      className={`surface-card rounded-2xl transition-colors cursor-pointer select-none ${
        isDragging ? 'ring-2 ring-[#1c1c1e]/40 dark:ring-zinc-400/50 border-line-strong' : 'hover:border-line-strong'
      } ${
        compact
          ? 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'
          : 'p-4 sm:p-5'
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
            <div className="w-9 h-9 rounded-lg bg-surface-subtle border border-line flex items-center justify-center shrink-0">
              <FilePlus2 className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">
                {isDragging ? 'Release to add files' : 'Drop JPG, PNG, WebP, EPS, AI, SVG, or Video files'}
              </p>
              <p className="text-xs text-ink-muted">
                AI Vision generates accurate titles &amp; keywords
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
            className="cosmic-cta px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? 'Reading...' : 'Browse Files'}
          </button>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-subtle/50 px-6 py-10 sm:py-12 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center mb-4">
            <CloudUpload
              className="w-6 h-6 text-ink-secondary"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>

          <h2 className="text-lg sm:text-[21px] font-semibold tracking-tight text-ink [text-wrap:balance]">
            {isDragging ? 'Drop files to begin tagging' : 'Drop stock files for AI metadata & SEO'}
          </h2>
          <p className="mt-2 text-[13px] text-ink-muted leading-relaxed max-w-md">
            Drag and drop JPG, PNG, WebP, EPS, AI, SVG, or MP4/MOV clips. Generate accurate titles, keywords, and platform-ready CSV exports.
          </p>

          {/* Quiet monochrome format badges */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {FORMAT_LABELS.map((label) => (
              <span
                key={label}
                className="px-2.5 py-0.5 rounded-md border border-line bg-surface text-[11px] font-mono font-medium text-ink-secondary"
              >
                .{label}
              </span>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openPicker();
              }}
              disabled={isProcessing}
              className="cosmic-cta px-5 py-2.5 rounded-lg text-[13px] font-semibold text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[13px] font-medium text-ink transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
              Load Sample Batch
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
