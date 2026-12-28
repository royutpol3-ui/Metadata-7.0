import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eraser,
  FileSearch,
  ImagePlus,
  Loader2,
  Maximize2,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ChangeEvent, memo, useRef } from 'react';
import { MAGNIFIC_AI_MODELS, PLATFORM_PRESETS } from '../data/presets';
import { MediaItem, PlatformId, ValidationResult } from '../types/metadata';
import {
  cleanKeywordsDetailed,
  filenameToTitle,
  formatFileSize,
  OPTIMAL_KW_MAX,
  OPTIMAL_KW_MIN,
  STRICT_TITLE_MAX,
  validateItem,
} from '../utils/fileParser';
import {
  OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES,
  normalizeShutterstockCategory,
} from '../utils/csvExporter';

interface AssetCardProps {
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
}

export const AssetCard = memo(function AssetCard({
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
}: AssetCardProps) {
  const preset = PLATFORM_PRESETS[platform];
  const validation = validationProp ?? validateItem(item, platform);
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const isShutterstockVideo = platform === 'shutterstock' && item.format === 'VIDEO';
  const videoCategorySet = new Set<string>(OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES);
  const categoryOptions = isShutterstockVideo
    ? OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES.map((cat) => ({ value: cat, label: cat }))
    : preset.categories;
  const primaryPhotoOnly =
    isShutterstockVideo && Boolean(item.category) && !videoCategorySet.has(item.category);
  const secondaryPhotoOnly =
    isShutterstockVideo &&
    Boolean(item.secondaryCategory) &&
    !videoCategorySet.has(item.secondaryCategory);
  const mappedPrimary = primaryPhotoOnly
    ? normalizeShutterstockCategory(item.category, true) || 'Backgrounds/Textures'
    : item.category;
  const mappedSecondary = secondaryPhotoOnly
    ? normalizeShutterstockCategory(item.secondaryCategory, true) || 'Backgrounds/Textures'
    : item.secondaryCategory;

  const dimsLabel =
    item.width && item.height
      ? `${item.width} × ${item.height} ${item.dimensionUnit}${item.durationSec ? ` · ${item.durationSec}s` : ''}`
      : item.format === 'EPS' || item.format === 'AI' || item.format === 'SVG'
      ? `Vector ${item.format}`
      : item.format === 'VIDEO'
      ? 'Video Clip'
      : 'Unknown size';

  const statusStyles =
    validation.status === 'ready'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
      : validation.status === 'error'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
      : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/40';

  const StatusIcon =
    validation.status === 'ready'
      ? CheckCircle2
      : validation.status === 'error'
      ? AlertCircle
      : Clock;

  const titleOverStrict = validation.titleLength > STRICT_TITLE_MAX;
  const titleOverPreset = validation.titleLength > preset.titleMaxLength;
  const titleEmpty = validation.titleIssue === 'empty';
  const descOver = validation.descriptionLength > preset.descriptionMaxLength;

  const kwBadgeClass =
    validation.keywordTier === 'high'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
      : validation.keywordTier === 'optimal'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
      : validation.keywordTier === 'low'
      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/40'
      : 'bg-accent-soft text-accent-text border-accent/40';

  const kwBadgeText =
    validation.keywordTier === 'high'
      ? `${validation.keywordCount}/${preset.maxKeywords} · Over limit`
      : validation.keywordTier === 'optimal'
      ? `${validation.keywordCount}/${preset.maxKeywords} · Optimal`
      : validation.keywordTier === 'low'
      ? `${validation.keywordCount}/${preset.maxKeywords} · Low`
      : `${validation.keywordCount}/${preset.maxKeywords} kw`;

  const handleAttachChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onAttachEpsPreview(item.id, file);
    e.target.value = '';
  };

  const handleCleanClick = () => {
    const result = cleanKeywordsDetailed(item.keywords);
    onUpdate(item.id, { keywords: result.cleaned });
    onCleanKeywords(item.id, result.removedDuplicates, result.trimmedChanges);
  };

  return (
    <article
      className={`rounded-lg bg-surface border transition-colors flex flex-col overflow-hidden ${
        item.selected ? 'border-accent' : 'border-line hover:border-line-strong'
      }`}
    >
      {/* Thumbnail Well */}
      <div className="relative aspect-[16/10] bg-[#070D19] overflow-hidden group">
        {item.previewUrl ? (
          <img
            src={item.previewUrl}
            alt={item.title || item.filename}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onClick={() => onPreview(item)}
            className="w-full h-full object-cover cursor-zoom-in transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-surface-subtle via-surface to-accent-soft">
            <span className="font-mono text-xl font-semibold tracking-widest text-accent-text">
              {item.format}
            </span>
            <span className="mt-1 text-xs font-mono tabular-nums text-ink-muted">
              {dimsLabel}
            </span>
            {item.epsInfo?.creator && (
              <span className="mt-0.5 text-[11px] text-ink-muted/80 max-w-[90%] truncate">
                {item.epsInfo.creator}
              </span>
            )}
            <button
              type="button"
              onClick={() => attachInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-subtle border border-line text-[11px] font-medium text-ink hover:border-accent transition-colors cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
              Attach Preview JPG/PNG
            </button>
            <input
              ref={attachInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              className="hidden"
              onChange={handleAttachChange}
            />
          </div>
        )}

        {/* Measured bottom scrim for format & dimensions contrast */}
        {item.previewUrl && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
        )}

        {/* Top-left selection checkbox */}
        <label
          className="absolute top-2.5 left-2.5 flex items-center justify-center w-7 h-7 rounded-md bg-surface/90 border border-line cursor-pointer hover:border-accent transition-colors"
          title={`Select ${item.filename}`}
        >
          <input
            type="checkbox"
            checked={item.selected}
            onChange={(e) => onUpdate(item.id, { selected: e.target.checked })}
            className="w-4 h-4 accent-accent cursor-pointer"
            aria-label={`Select ${item.filename}`}
          />
        </label>

        {/* Top-right actions */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {item.previewUrl && (
            <button
              type="button"
              onClick={() => onPreview(item)}
              aria-label={`Enlarge ${item.filename}`}
              title="Enlarge preview"
              className="w-7 h-7 rounded-md bg-surface/90 border border-line text-ink flex items-center justify-center hover:border-accent transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.filename}`}
            title="Remove file"
            className="w-7 h-7 rounded-md bg-surface/90 border border-line text-ink-muted flex items-center justify-center hover:border-rose-500/70 hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom info overlay when image preview is rendered */}
        {item.previewUrl && (
          <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-white drop-shadow-xs">
            <span className="inline-flex items-center gap-1.5">
              <span>
                {item.format}
                {item.previewIsEmbedded ? ' · Embedded' : ''}
              </span>
              {item.generativeAi && (
                <span className="rounded bg-violet-600/90 border border-violet-300/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Gen AI
                </span>
              )}
            </span>
            <span>{dimsLabel}</span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex flex-col gap-3.5 flex-1">
        {/* Filename + Overall Status Pill */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3
              className="text-[13.5px] font-semibold text-ink truncate"
              title={item.filename}
            >
              {item.filename}
            </h3>
            <p className="text-[11.5px] text-ink-muted font-mono tabular-nums mt-0.5 truncate">
              {item.format} · {dimsLabel} · {formatFileSize(item.fileSize)}
            </p>
          </div>
          <span
            title={
              validation.issues.length > 0
                ? validation.issues.join(' · ')
                : 'Passes active preset rules'
            }
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusStyles}`}
          >
            <StatusIcon className="w-3 h-3" aria-hidden="true" />
            {validation.label}
          </span>
        </div>

        {/* AI Generate / Regenerate Action Row */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            disabled={item.aiStatus === 'generating'}
            onClick={() => onGenerateAi(item)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-3 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {item.aiStatus === 'generating' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ইমেজ দেখে SEO তৈরি হচ্ছে...
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                {item.aiStatus === 'done' ? 'AI দিয়ে পুনরায় তৈরি করুন' : 'AI Title & Keywords তৈরি করুন'}
              </>
            )}
          </button>
          {item.aiError && (
            <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-500/35 rounded-md px-2.5 py-1.5">
              {item.aiError}
            </p>
          )}
        </div>

        {/* Title Field with Strict Length Warning Badge */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`title-${item.id}`} className="text-xs font-medium text-ink-muted">
              Title
              <span className="text-accent-text ml-0.5">*</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdate(item.id, { title: filenameToTitle(item.filename) })}
                title="Generate clean title from filename"
                className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-accent-text transition-colors cursor-pointer"
              >
                <Wand2 className="w-3 h-3" aria-hidden="true" />
                From file
              </button>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  titleOverStrict || titleOverPreset
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : titleEmpty
                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                    : 'text-ink-muted'
                }`}
              >
                {validation.titleLength}/{preset.titleMaxLength}
              </span>
            </div>
          </div>
          <input
            id={`title-${item.id}`}
            type="text"
            value={item.title}
            onChange={(e) => onUpdate(item.id, { title: e.target.value })}
            placeholder="Concise, descriptive asset title..."
            className={`w-full rounded-md bg-surface-subtle border px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted/55 transition-colors focus:outline-none ${
              titleOverStrict || titleOverPreset
                ? 'border-red-500/80 focus:border-red-400'
                : titleEmpty
                ? 'border-amber-500/70 focus:border-amber-400'
                : 'border-line focus:border-accent'
            }`}
          />
          {titleEmpty && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
              Title is required — enter a descriptive title before exporting.
            </span>
          )}
          {titleOverStrict && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              Title exceeds 200 characters ({validation.titleLength}/200).
            </span>
          )}
          {!titleOverStrict && titleOverPreset && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              Exceeds {preset.name} limit ({validation.titleLength}/{preset.titleMaxLength} chars).
            </span>
          )}
        </div>

        {/* Description Field */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`desc-${item.id}`} className="text-xs font-medium text-ink-muted">
              Description
              {preset.descriptionRequired && <span className="text-accent-text ml-0.5">*</span>}
            </label>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                descOver ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-ink-muted'
              }`}
            >
              {validation.descriptionLength}/{preset.descriptionMaxLength}
            </span>
          </div>
          <input
            id={`desc-${item.id}`}
            type="text"
            value={item.description}
            onChange={(e) => onUpdate(item.id, { description: e.target.value })}
            placeholder={
              platform === 'shutterstock'
                ? 'Required for Shutterstock CSV (falls back to Title if blank)'
                : 'Optional editorial or subject description...'
            }
            className={`w-full rounded-md bg-surface-subtle border px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted/55 transition-colors focus:outline-none ${
              descOver
                ? 'border-red-500/80 focus:border-red-400'
                : 'border-line focus:border-accent'
            }`}
          />
        </div>

        {/* Keywords Field with Live Validation Badges & Clean Keywords Button */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <label htmlFor={`kw-${item.id}`} className="text-xs font-medium text-ink-muted">
              Keywords
              <span className="text-accent-text ml-0.5">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-mono font-semibold tabular-nums whitespace-nowrap ${kwBadgeClass}`}
                title={`Optimal microstock range: ${OPTIMAL_KW_MIN}–${OPTIMAL_KW_MAX} keywords`}
              >
                {kwBadgeText}
              </span>
              {validation.duplicateCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200 whitespace-nowrap">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  {validation.duplicateCount} dup
                </span>
              )}
            </div>
          </div>

          <textarea
            id={`kw-${item.id}`}
            rows={3}
            value={item.keywords}
            onChange={(e) => onUpdate(item.id, { keywords: e.target.value })}
            placeholder="keyword one, keyword two, keyword three..."
            className={`w-full rounded-md bg-surface-subtle border px-3 py-2 text-[12.5px] leading-relaxed text-ink placeholder:text-ink-muted/55 resize-y transition-colors focus:outline-none ${
              validation.keywordTier === 'high'
                ? 'border-red-500/80 focus:border-red-400'
                : validation.duplicateCount > 0
                ? 'border-amber-500/70 focus:border-amber-400'
                : validation.keywordTier === 'optimal'
                ? 'border-emerald-500/50 focus:border-accent'
                : 'border-line focus:border-accent'
            }`}
          />

          {(() => {
            const top5 = item.keywords
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 5);
            if (top5.length === 0) return null;
            return (
              <div
                className="flex flex-wrap items-center gap-1 pt-0.5"
                title="প্রথম ৫টি কিওয়ার্ড Adobe Stock / Shutterstock সার্চ র‍্যাংকিংয়ের জন্য সবচেয়ে গুরুত্বপূর্ণ"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300 mr-0.5">
                  Top 5:
                </span>
                {top5.map((kw, idx) => (
                  <span
                    key={`${kw}-${idx}`}
                    className="inline-flex items-center gap-1 rounded border border-indigo-400/40 bg-indigo-500/10 px-1.5 py-0.5 text-[10.5px] font-medium text-ink"
                  >
                    <span className="font-mono text-[9.5px] font-bold text-indigo-600 dark:text-indigo-300">
                      {idx + 1}
                    </span>
                    <span className="truncate max-w-[130px]">{kw}</span>
                  </span>
                ))}
              </div>
            );
          })()}

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-ink-muted">
              Optimal: {OPTIMAL_KW_MIN}–{Math.min(OPTIMAL_KW_MAX, preset.maxKeywords)} unique
            </p>
            <button
              type="button"
              onClick={handleCleanClick}
              disabled={!item.keywords.trim()}
              title="Automatically trim whitespace, remove empty entries, and deduplicate keywords"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                validation.needsCleaning
                  ? 'border-accent/60 bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
                  : 'border-line bg-surface-subtle text-ink-muted hover:text-ink hover:border-accent'
              }`}
            >
              <Eraser className="w-3 h-3" aria-hidden="true" />
              Clean Keywords
            </button>
          </div>
        </div>

        {/* Category Selector */}
        <div className="flex flex-col gap-1.5">
          <div
            className={`grid gap-2.5 ${
              platform === 'shutterstock' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div className="flex flex-col gap-1">
              <label htmlFor={`cat-${item.id}`} className="text-xs font-medium text-ink-muted">
                {platform === 'shutterstock' ? 'Primary Category' : 'Category'}
                {preset.categoryRequired && <span className="text-accent-text ml-0.5">*</span>}
              </label>
              <select
                id={`cat-${item.id}`}
                value={item.category}
                onChange={(e) => onUpdate(item.id, { category: e.target.value })}
                className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-[12.5px] text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="">Select category...</option>
                {primaryPhotoOnly && (
                  <option value={item.category}>
                    {item.category} → {mappedPrimary}
                  </option>
                )}
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {platform === 'shutterstock' && (
              <div className="flex flex-col gap-1">
                <label htmlFor={`cat2-${item.id}`} className="text-xs font-medium text-ink-muted">
                  Secondary (Optional)
                </label>
                <select
                  id={`cat2-${item.id}`}
                  value={item.secondaryCategory}
                  onChange={(e) => onUpdate(item.id, { secondaryCategory: e.target.value })}
                  className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-[12.5px] text-ink focus:border-accent focus:outline-none cursor-pointer"
                >
                  <option value="">None</option>
                  {secondaryPhotoOnly && (
                    <option value={item.secondaryCategory}>
                      {item.secondaryCategory} → {mappedSecondary}
                    </option>
                  )}
                  {categoryOptions
                    .filter((opt) => opt.value !== item.category && opt.value !== mappedPrimary)
                    .map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
          {(primaryPhotoOnly || secondaryPhotoOnly) && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Shutterstock Video CSV-তে &ldquo;
              {primaryPhotoOnly ? item.category : item.secondaryCategory}&rdquo; গ্রহণযোগ্য নয় — এক্সপোর্টের সময় অটো-ম্যাপ হবে।
            </p>
          )}
        </div>

        {/* Freepik / Magnific Optional Prompt (& AI Model for Magnific) */}
        {(platform === 'freepik' || platform === 'magnific') && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`prompt-${item.id}`} className="text-xs font-medium text-ink-muted">
                Prompt <span className="text-ink-muted/70 font-normal">(Optional)</span>
              </label>
              <textarea
                id={`prompt-${item.id}`}
                rows={2}
                value={item.prompt}
                onChange={(e) => onUpdate(item.id, { prompt: e.target.value })}
                placeholder={`Optional generation prompt exported in ${preset.shortName} CSV...`}
                className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[12.5px] leading-relaxed text-ink placeholder:text-ink-muted/55 resize-y focus:border-accent focus:outline-none"
              />
            </div>

            {platform === 'magnific' && (
              <div className="flex flex-col gap-1">
                <label htmlFor={`model-${item.id}`} className="text-xs font-medium text-ink-muted">
                  AI Model <span className="text-ink-muted/70 font-normal">(Magnific CSV)</span>
                </label>
                <input
                  id={`model-${item.id}`}
                  type="text"
                  list={`magnific-models-${item.id}`}
                  value={item.aiModel ?? ''}
                  onChange={(e) => onUpdate(item.id, { aiModel: e.target.value })}
                  placeholder="e.g. Magnific AI, Flux, Midjourney 6"
                  className="w-full rounded-md bg-surface-subtle border border-line px-3 py-1.5 text-[12.5px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
                />
                <datalist id={`magnific-models-${item.id}`}>
                  {MAGNIFIC_AI_MODELS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {item.generativeAi && (
                  <p className="text-[11px] text-accent-text">
                    CSV এক্সপোর্টের সময় Keywords-এ অটো <span className="font-mono">_ai_generated</span> যুক্ত হবে।
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Submission Flags Row including Generative AI Asset toggle */}
        <div className="mt-auto pt-2.5 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink transition-colors">
              <input
                type="checkbox"
                checked={item.editorial}
                onChange={(e) => onUpdate(item.id, { editorial: e.target.checked })}
                className="w-3.5 h-3.5 accent-accent cursor-pointer"
              />
              Editorial
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-ink transition-colors">
              <input
                type="checkbox"
                checked={item.illustration}
                onChange={(e) => onUpdate(item.id, { illustration: e.target.checked })}
                className="w-3.5 h-3.5 accent-accent cursor-pointer"
              />
              Illustration
            </label>
          </div>

          {/* Per-item Generative AI Asset toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={item.generativeAi}
            onClick={() => onUpdate(item.id, { generativeAi: !item.generativeAi })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              item.generativeAi
                ? 'border-accent bg-accent-soft text-accent-text'
                : 'border-line bg-surface-subtle text-ink-muted hover:text-ink hover:border-line-strong'
            }`}
            title="Mark this file as a Generative AI asset for microstock disclosure tracking"
          >
            <Cpu className="w-3 h-3" aria-hidden="true" />
            Generative AI Asset
            <span
              aria-hidden="true"
              className={`ml-0.5 inline-block w-2 h-2 rounded-full ${
                item.generativeAi ? 'bg-accent' : 'bg-[#475569]'
              }`}
            />
          </button>
        </div>

        {/* Offline SEO Embed Row (JPG EXIF+XMP / Illustrator EPS, AI, SVG XMP+DSC) */}
        {(item.format === 'JPG' ||
          item.format === 'EPS' ||
          item.format === 'AI' ||
          item.format === 'SVG') && (
          <div className="pt-2.5 border-t border-line flex flex-wrap items-center gap-2">
            {item.format === 'JPG' && (
              <button
                type="button"
                onClick={() => onInspectMetadata(item)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-line bg-surface-subtle text-[11.5px] font-medium text-ink hover:border-accent transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSearch className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
                Inspect
                {item.jpegMeta && item.jpegMeta.tagCount > 0 && (
                  <span className="font-mono tabular-nums text-[10.5px] text-accent-text">
                    ({item.jpegMeta.tagCount})
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              disabled={!item.sourceFile}
              onClick={() => onEmbedJpg(item)}
              title={
                item.format === 'JPG'
                  ? 'Inject EXIF & XMP metadata into a copy of this JPG without re-encoding'
                  : `Inject Adobe XMP & DSC metadata into a copy of this ${item.format} without altering vector artwork`
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-accent-soft border border-accent/55 text-[11.5px] font-semibold text-ink hover:bg-accent-soft-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
              Embed &amp; Download {item.format}
            </button>
          </div>
        )}

        {item.sampleDraftRestored && (
          <span className="text-[11px] text-accent-text">Draft restored from browser storage</span>
        )}
      </div>
    </article>
  );
});
