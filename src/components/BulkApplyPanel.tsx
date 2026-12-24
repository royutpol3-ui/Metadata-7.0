import { ChevronDown, ChevronUp, Layers, RotateCcw } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { PLATFORM_PRESETS } from '../data/presets';
import { BulkEditPayload, PlatformId } from '../types/metadata';

interface BulkApplyPanelProps {
  platform: PlatformId;
  totalCount: number;
  selectedCount: number;
  canUndo: boolean;
  onUndo: () => void;
  onApply: (payload: BulkEditPayload) => void;
}

export function BulkApplyPanel({
  platform,
  totalCount,
  selectedCount,
  canUndo,
  onUndo,
  onApply,
}: BulkApplyPanelProps) {
  const preset = PLATFORM_PRESETS[platform];
  const [expanded, setExpanded] = useState(true);
  const [scope, setScope] = useState<'selected' | 'all'>(
    selectedCount > 0 ? 'selected' : 'all'
  );
  const [titleMode, setTitleMode] = useState<'prefix' | 'suffix'>('prefix');
  const [titleText, setTitleText] = useState('');
  const [keywordMode, setKeywordMode] = useState<'append' | 'remove'>('append');
  const [keywordText, setKeywordText] = useState('');
  const [categoryValue, setCategoryValue] = useState('');
  const [generativeAiMode, setGenerativeAiMode] = useState<'keep' | 'true' | 'false'>('keep');

  useEffect(() => {
    setScope(selectedCount > 0 ? 'selected' : 'all');
  }, [selectedCount]);

  const targetCount = scope === 'selected' ? selectedCount : totalCount;

  const hasPendingChange =
    titleText.trim().length > 0 ||
    keywordText.trim().length > 0 ||
    categoryValue !== '' ||
    generativeAiMode !== 'keep';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!hasPendingChange || targetCount === 0) return;

    const payload: BulkEditPayload = {
      scope,
      titleMode: titleText.trim() ? titleMode : 'keep',
      titleValue: titleText,
      descriptionMode: 'keep',
      descriptionValue: '',
      keywordMode: keywordText.trim() ? keywordMode : 'keep',
      keywordValue: keywordText,
      categoryMode: categoryValue ? 'set' : 'keep',
      categoryValue,
      editorialMode: 'keep',
      illustrationMode: 'keep',
      generativeAiMode,
    };

    onApply(payload);
    setTitleText('');
    setKeywordText('');
    setCategoryValue('');
    setGenerativeAiMode('keep');
  };

  return (
    <section
      aria-label="Bulk Apply Panel"
      className="rounded-lg bg-surface border border-line overflow-hidden"
    >
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-2 text-left cursor-pointer group"
        >
          <Layers className="w-4 h-4 text-accent-text" aria-hidden="true" />
          <span className="text-[13.5px] font-semibold text-ink group-hover:text-accent-text transition-colors">
            Bulk Apply
          </span>
          <span className="text-xs text-ink-muted">
            Keywords, title prefix/suffix, category &amp; AI flag
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Bulk apply target scope"
            className="flex items-center gap-1 p-0.5 rounded-md bg-surface-subtle border border-line"
          >
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => setScope('selected')}
              className={`px-2.5 py-1 rounded text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                scope === 'selected'
                  ? 'bg-accent-soft text-ink ring-1 ring-accent/80'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Selected ({selectedCount})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-accent-soft text-ink ring-1 ring-accent/80'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All ({totalCount})
            </button>
          </div>

          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              title="Undo last bulk change"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-line bg-surface-subtle text-[11.5px] font-medium text-ink-muted hover:text-ink hover:border-accent transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Undo
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <form
          onSubmit={handleSubmit}
          className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 items-end"
        >
          {/* Keywords Append / Remove */}
          <div className="xl:col-span-4 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="bulk-apply-kw" className="text-[11.5px] font-medium text-ink-muted">
                Keywords
              </label>
              <div className="inline-flex rounded bg-surface-subtle p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setKeywordMode('append')}
                  className={`px-1.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                    keywordMode === 'append'
                      ? 'bg-accent-soft text-accent-text'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Append
                </button>
                <button
                  type="button"
                  onClick={() => setKeywordMode('remove')}
                  className={`px-1.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                    keywordMode === 'remove'
                      ? 'bg-accent-soft text-[#FCA5A5]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Remove
                </button>
              </div>
            </div>
            <input
              id="bulk-apply-kw"
              type="text"
              value={keywordText}
              onChange={(e) => setKeywordText(e.target.value)}
              placeholder={
                keywordMode === 'append'
                  ? 'Add comma-separated keywords...'
                  : 'Keywords to remove...'
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[12.5px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
            />
          </div>

          {/* Title Prefix / Suffix */}
          <div className="xl:col-span-3 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="bulk-apply-title" className="text-[11.5px] font-medium text-ink-muted">
                Title Text
              </label>
              <div className="inline-flex rounded bg-surface-subtle p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setTitleMode('prefix')}
                  className={`px-1.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                    titleMode === 'prefix'
                      ? 'bg-accent-soft text-accent-text'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Prepend
                </button>
                <button
                  type="button"
                  onClick={() => setTitleMode('suffix')}
                  className={`px-1.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                    titleMode === 'suffix'
                      ? 'bg-accent-soft text-accent-text'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Append
                </button>
              </div>
            </div>
            <input
              id="bulk-apply-title"
              type="text"
              value={titleText}
              onChange={(e) => setTitleText(e.target.value)}
              placeholder={
                titleMode === 'prefix' ? 'Prefix (e.g. Minimalist )' : 'Suffix (e.g.  background)'
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[12.5px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
            />
          </div>

          {/* Category */}
          <div className="xl:col-span-2 flex flex-col gap-1">
            <label htmlFor="bulk-apply-cat" className="text-[11.5px] font-medium text-ink-muted">
              Category
            </label>
            <select
              id="bulk-apply-cat"
              value={categoryValue}
              onChange={(e) => setCategoryValue(e.target.value)}
              className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-[12.5px] text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="">Keep current</option>
              {preset.categories.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Generative AI Flag */}
          <div className="xl:col-span-1 flex flex-col gap-1 min-w-[104px]">
            <label htmlFor="bulk-apply-ai" className="text-[11.5px] font-medium text-ink-muted">
              Gen AI Flag
            </label>
            <select
              id="bulk-apply-ai"
              value={generativeAiMode}
              onChange={(e) =>
                setGenerativeAiMode(e.target.value as 'keep' | 'true' | 'false')
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-2 py-2 text-[12.5px] text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="keep">Keep</option>
              <option value="true">Set Yes</option>
              <option value="false">Set No</option>
            </select>
          </div>

          {/* Submit */}
          <div className="xl:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={!hasPendingChange || targetCount === 0}
              className="w-full px-4 py-2 rounded-md bg-accent text-[12.5px] font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Apply to {targetCount} {targetCount === 1 ? 'item' : 'items'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
