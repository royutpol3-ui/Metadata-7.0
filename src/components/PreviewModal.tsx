import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { MediaItem } from '../types/metadata';
import { formatFileSize } from '../utils/fileParser';

interface PreviewModalProps {
  item: MediaItem | null;
  hasPrev: boolean;
  hasNext: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function PreviewModal({
  item,
  hasPrev,
  hasNext,
  onClose,
  onPrev,
  onNext,
}: PreviewModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      else if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item || !item.previewUrl) return null;

  const dimsLabel =
    item.width && item.height
      ? `${item.width} × ${item.height} ${item.dimensionUnit}`
      : 'Vector EPS';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 backdrop-blur-sm p-4 sm:p-6 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${item.filename}`}
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-4 text-white mb-3">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-semibold truncate">{item.filename}</h2>
          <p className="text-xs font-mono tabular-nums text-white/75">
            {item.format} · {dimsLabel} · {formatFileSize(item.fileSize)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="w-9 h-9 rounded-md border border-line bg-surface flex items-center justify-center text-ink hover:border-accent cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div
        className="relative flex-1 min-h-0 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {hasPrev && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous image"
            className="absolute left-2 sm:left-4 z-10 w-10 h-10 rounded-full bg-surface/90 border border-line text-ink flex items-center justify-center hover:border-accent cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        <img
          src={item.previewUrl}
          alt={item.title || item.filename}
          referrerPolicy="no-referrer"
          className="max-w-full max-h-full object-contain rounded-md border border-line bg-surface"
        />

        {hasNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next image"
            className="absolute right-2 sm:right-4 z-10 w-10 h-10 rounded-full bg-surface/90 border border-line text-ink flex items-center justify-center hover:border-accent cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {item.title && (
        <p className="mt-3 text-center text-xs sm:text-sm text-white/80 max-w-2xl mx-auto truncate">
          {item.title}
        </p>
      )}
    </div>
  );
}
