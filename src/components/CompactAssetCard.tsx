import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  FileSearch,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  X,
} from 'lucide-react';
import { ChangeEvent, memo, useRef, useState } from 'react';
import { MAGNIFIC_AI_MODELS, PLATFORM_PRESETS } from '../data/presets';
import { MediaItem, PlatformId, ValidationResult } from '../types/metadata';
import { copyTextToClipboard, OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES, normalizeShutterstockCategory } from '../utils/csvExporter';
import {
  cleanKeywordsDetailed,
  OPTIMAL_KW_MAX,
  OPTIMAL_KW_MIN,
  STRICT_TITLE_MAX,
  validateItem,
} from '../utils/fileParser';

interface CompactAssetCardProps {
  item: MediaItem;
  platform: PlatformId;
  validation?: ValidationResult;
  onUpdate: (id: string, patch: Partial<MediaItem>) => void;
  onRemove: (id: string) => void;
  onPreview: (item: MediaItem) => void;
  onAttachEpsPreview: (id: string, file: File) => void;
  onCleanKeywords: (id: string, removedDuplicates: number, trimmedChanges: boolean) => void;
  onInspectMetadata: (item: MediaItem) => void;
  onEmbedJpg: (item: MediaItem) => void;
  onGenerateAi: (item: MediaItem) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const CompactAssetCard = memo(function CompactAssetCard({
  item,
  platform,
  validation: validationProp,
  onUpdate,
  onRemove,
  onPreview,
  onAttachEpsPreview,
  onCleanKeywords,
  onInspectMetadata,
  onEmbedJpg,
  onGenerateAi,
  onToast,
}: CompactAssetCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copiedField, setCopiedField] = useState<'title' | 'kw' | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const preset = PLATFORM_PRESETS[platform];
  const validation = validationProp ?? validateItem(item, platform);

  const isShutterstockVideo = platform === 'shutterstock' && item.format === 'VIDEO';
  const videoCategorySet = new Set<string>(OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES);
  const categoryOptions = isShutterstockVideo
    ? OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES.map((cat) => ({ value: cat, label: cat }))
    : preset.categories;
  const primaryPhotoOnly =
    isShutterstockVideo && Boolean(item.category) && !videoCategorySet.has(item.category);
  const secondaryPhotoOnly =
    isShutterstockVideo && Boolean(item.secondaryCategory) && !videoCategorySet.has(item.secondaryCategory);
  const mappedPrimary = primaryPhotoOnly
    ? normalizeShutterstockCategory(item.category, true) || 'Backgrounds/Textures'
    : item.category;
  const mappedSecondary = secondaryPhotoOnly
    ? normalizeShutterstockCategory(item.secondaryCategory, true) || 'Backgrounds/Textures'
    : item.secondaryCategory;

  const isGenerating = item.aiStatus === 'generating';
  const isError = item.aiStatus === 'error';
  const isDone = item.aiStatus === 'done' || (validation.status === 'ready' && !isGenerating);

  const handleCopy = async (field: 'title' | 'kw', text: string) => {
    if (!text.trim()) return;
    if (await copyTextToClipboard(text)) {
      setCopiedField(field);
      onToast(field === 'title' ? 'Title কপি হয়েছে!' : 'Keywords কপি হয়েছে!', 'success');
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
    }
  };

  const handleCleanKw = () => {
    const res = cleanKeywordsDetailed(item.keywords);
    onUpdate(item.id, { keywords: res.cleaned });
    onCleanKeywords(item.id, res.removedDuplicates, res.trimmedChanges);
  };

  const handleAttachFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onAttachEpsPreview(item.id, f);
    e.target.value = '';
  };

  const titleOverStrict = validation.titleLength > STRICT_TITLE_MAX;
  const kwCountClass =
    validation.keywordTier === 'high'
      ? 'text-rose-600 dark:text-rose-300'
      : validation.keywordTier === 'optimal'
        ? 'text-emerald-600 dark:text-emerald-300'
        : validation.keywordTier === 'low'
          ? 'text-amber-600 dark:text-amber-300'
          : 'text-ink-muted';

  return (
    <article
      className={`rounded-2xl border bg-surface transition-colors ${
        item.selected
          ? 'border-accent/65 ring-1 ring-accent/25'
          : isError
            ? 'border-rose-400/55'
            : 'border-line hover:border-line-strong'
      }`}
    >
      <div className="p-3 sm:p-3.5 flex flex-col sm:flex-row gap-3.5">
        {/* Left: Compact Thumbnail */}
        <div className="relative w-full sm:w-[92px] h-36 sm:h-[92px] rounded-xl overflow-hidden border border-line bg-surface-subtle shrink-0 group">
          {item.previewUrl ? (
            <img
              src={item.previewUrl}
              alt={item.filename}
              onClick={() => onPreview(item)}
              className="w-full h-full object-cover cursor-pointer"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[10px] font-bold text-ink-muted">
              <span>{item.format}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            title="Remove file"
            aria-label={`Remove ${item.filename}`}
            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center shadow cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-mono font-bold text-white uppercase">
            {item.format}
          </span>
        </div>

        {/* Right: Clean stacked Title & Keywords */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="checkbox"
                checked={item.selected}
                onChange={(e) => onUpdate(item.id, { selected: e.target.checked })}
                aria-label={`Select ${item.filename}`}
                className="w-3.5 h-3.5 accent-accent cursor-pointer shrink-0"
              />
              <span className="text-xs font-semibold text-ink truncate max-w-[200px] sm:max-w-[260px]" title={item.filename}>
                {item.filename}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                  isGenerating
                    ? 'border-sky-400/50 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                    : isError
                      ? 'border-rose-400/50 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      : isDone
                        ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-400/45 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                }`}
              >
                {isGenerating && <Loader2 className="w-2.5 h-2.5 animate-spin" aria-hidden="true" />}
                {isGenerating ? 'Working...' : isError ? 'Error' : isDone ? 'Done' : 'Pending'}
              </span>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onGenerateAi(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover hover:border-accent/50 disabled:opacity-45 text-[11px] font-semibold text-ink cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} aria-hidden="true" />
                {item.aiStatus === 'done' ? 'Regenerate' : 'Generate'}
              </button>

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                title="Category, Releases, Embed & more"
                aria-label="Toggle more metadata options"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink cursor-pointer"
              >
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {isError && item.aiError && (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.aiError}</span>
            </p>
          )}

          {/* Title Row */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">
                Title{' '}
                <span className={`font-mono font-semibold normal-case ${titleOverStrict ? 'text-rose-500' : 'text-ink-muted/80'}`}>
                  ({validation.titleLength}/{preset.titleMaxLength})
                </span>
              </span>
              <button
                type="button"
                disabled={!item.title.trim()}
                onClick={() => void handleCopy('title', item.title)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-line bg-surface-subtle hover:border-cyan-400/60 disabled:opacity-40 text-[10.5px] font-semibold text-ink cursor-pointer"
              >
                {copiedField === 'title' ? <Check className="w-2.5 h-2.5 text-emerald-500" /> : <Copy className="w-2.5 h-2.5" />}
                {copiedField === 'title' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <input
              type="text"
              value={item.title}
              onChange={(e) => onUpdate(item.id, { title: e.target.value })}
              placeholder="Title appears here after generating..."
              className="w-full rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
            />
          </div>

          {/* Keywords Row */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">
                Keywords{' '}
                <span className={`font-mono font-semibold normal-case ${kwCountClass}`}>
                  {validation.keywordCount} keywords
                  {validation.keywordCount > 0 && validation.keywordCount < OPTIMAL_KW_MIN ? ` (min ${OPTIMAL_KW_MIN})` : ''}
                  {validation.keywordCount > OPTIMAL_KW_MAX && validation.keywordCount <= preset.maxKeywords ? '' : ''}
                </span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!item.keywords.trim()}
                  onClick={handleCleanKw}
                  title="Clean duplicate keywords & trim"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-line bg-surface-subtle hover:border-amber-400/60 disabled:opacity-40 text-[10px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <Eraser className="w-2.5 h-2.5" />
                  Clean
                </button>
                <button
                  type="button"
                  disabled={!item.keywords.trim()}
                  onClick={() => void handleCopy('kw', item.keywords)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-line bg-surface-subtle hover:border-cyan-400/60 disabled:opacity-40 text-[10.5px] font-semibold text-ink cursor-pointer"
                >
                  {copiedField === 'kw' ? <Check className="w-2.5 h-2.5 text-emerald-500" /> : <Copy className="w-2.5 h-2.5" />}
                  {copiedField === 'kw' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={item.keywords}
              onChange={(e) => onUpdate(item.id, { keywords: e.target.value })}
              placeholder="comma, separated, keywords..."
              className="w-full rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-1.5 text-[11.5px] text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none resize-none leading-snug"
            />
          </div>
        </div>
      </div>

      {/* Expandable Stock Details (keeps full features with zero visual bloat) */}
      {expanded && (
        <div className="border-t border-line bg-surface-subtle/40 px-3.5 py-3 space-y-2.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {preset.categories.length > 0 && (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-ink-muted">Category</span>
                <select
                  value={mappedPrimary}
                  onChange={(e) => onUpdate(item.id, { category: e.target.value })}
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="">Select category...</option>
                  {categoryOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {platform === 'shutterstock' && (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-ink-muted">Secondary Category</span>
                <select
                  value={mappedSecondary}
                  onChange={(e) => onUpdate(item.id, { secondaryCategory: e.target.value })}
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="">None</option>
                  {categoryOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {(platform === 'adobe' || platform === 'dreamstime') && (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-ink-muted">Releases (optional)</span>
                <input
                  type="text"
                  value={item.releases}
                  onChange={(e) => onUpdate(item.id, { releases: e.target.value })}
                  placeholder="Model/Property release name"
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
              </label>
            )}

            {platform === 'magnific' && (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-ink-muted">AI Model</span>
                <select
                  value={item.aiModel || 'Midjourney'}
                  onChange={(e) => onUpdate(item.id, { aiModel: e.target.value })}
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  {MAGNIFIC_AI_MODELS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-ink-secondary">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.generativeAi}
                  onChange={(e) => onUpdate(item.id, { generativeAi: e.target.checked })}
                  className="accent-accent cursor-pointer"
                />
                Generative AI
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.illustration}
                  onChange={(e) => onUpdate(item.id, { illustration: e.target.checked })}
                  className="accent-accent cursor-pointer"
                />
                Illustration
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(item.format === 'EPS' || item.format === 'AI') && (
                <>
                  <input
                    ref={attachInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAttachFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-semibold text-ink cursor-pointer"
                  >
                    <ImagePlus className="w-3 h-3" />
                    Preview Img
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => onPreview(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-semibold text-ink cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => onInspectMetadata(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-semibold text-ink cursor-pointer"
              >
                <FileSearch className="w-3 h-3" />
                Inspect
              </button>
              <button
                type="button"
                onClick={() => onEmbedJpg(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-surface-hover text-[11px] font-semibold text-accent-text cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Embed File
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
});
