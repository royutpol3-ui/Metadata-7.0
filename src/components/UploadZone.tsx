import { FilePlus2, FolderUp, Layers } from 'lucide-react';
import { DragEvent, KeyboardEvent, useRef, useState } from 'react';

interface UploadZoneProps {
  compact: boolean;
  isProcessing: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleBatch: () => void;
}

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
      className={`relative rounded-lg border border-dashed transition-colors cursor-pointer select-none ${
        isDragging
          ? 'border-accent bg-accent-soft'
          : 'border-line bg-surface hover:border-accent/70'
      } ${
        compact
          ? 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'
          : 'px-6 py-14 sm:py-20 flex flex-col items-center justify-center text-center'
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
            <div className="w-9 h-9 rounded-md bg-accent-soft flex items-center justify-center shrink-0">
              <FilePlus2 className="w-4 h-4 text-accent-text" aria-hidden="true" />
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
            className="px-3.5 py-2 rounded-md bg-accent-soft text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? 'Reading...' : 'Browse Files'}
          </button>
        </>
      ) : (
        <div className="max-w-lg flex flex-col items-center">
          <div className="w-12 h-12 rounded-lg bg-accent-soft/75 flex items-center justify-center mb-5">
            <FolderUp className="w-6 h-6 text-accent-text" aria-hidden="true" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink [text-wrap:balance]">
            {isDragging ? 'Drop files to begin tagging' : 'Drop stock files for AI metadata & SEO'}
          </h2>
          <p className="mt-2.5 text-sm text-ink-muted leading-relaxed">
            Drag and drop JPG, PNG, WebP, EPS, AI, SVG, or MP4/MOV clips. Generate accurate image-aware titles, keywords, and platform-ready CSV exports instantly.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openPicker();
              }}
              disabled={isProcessing}
              className="px-5 py-2.5 rounded-md bg-accent text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-line bg-surface-subtle text-sm font-medium text-ink hover:border-accent transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-4 h-4 text-accent-text" aria-hidden="true" />
              Load Sample Batch
            </button>
          </div>
          <p className="mt-5 text-xs text-ink-muted font-mono tabular-nums">
            JPG · PNG · WebP · EPS · AI · SVG · MP4 · MOV — Zero API setup required
          </p>
        </div>
      )}
    </div>
  );
}
