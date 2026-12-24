import { X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { PLATFORM_PRESETS } from '../data/presets';
import { BulkEditPayload, PlatformId } from '../types/metadata';

interface BulkEditDrawerProps {
  open: boolean;
  platform: PlatformId;
  totalCount: number;
  selectedCount: number;
  onClose: () => void;
  onApply: (payload: BulkEditPayload) => void;
}

const INITIAL_FORM: Omit<BulkEditPayload, 'scope'> = {
  titleMode: 'keep',
  titleValue: '',
  descriptionMode: 'keep',
  descriptionValue: '',
  keywordMode: 'keep',
  keywordValue: '',
  categoryMode: 'keep',
  categoryValue: '',
  editorialMode: 'keep',
  illustrationMode: 'keep',
  generativeAiMode: 'keep',
};

export function BulkEditDrawer({
  open,
  platform,
  totalCount,
  selectedCount,
  onClose,
  onApply,
}: BulkEditDrawerProps) {
  const preset = PLATFORM_PRESETS[platform];
  const [scope, setScope] = useState<'selected' | 'all'>(selectedCount > 0 ? 'selected' : 'all');
  const [form, setForm] = useState(INITIAL_FORM);

  useEffect(() => {
    if (open) {
      setScope(selectedCount > 0 ? 'selected' : 'all');
    }
  }, [open, selectedCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const affectedCount = scope === 'selected' ? selectedCount : totalCount;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (affectedCount === 0) return;
    onApply({ scope, ...form });
    setForm(INITIAL_FORM);
    onClose();
  };

  const hasChanges =
    form.titleMode !== 'keep' ||
    form.descriptionMode !== 'keep' ||
    form.keywordMode !== 'keep' ||
    form.categoryMode !== 'keep' ||
    form.editorialMode !== 'keep' ||
    form.illustrationMode !== 'keep' ||
    form.generativeAiMode !== 'keep';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 dark:bg-black/70 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-edit-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-surface border-l border-line flex flex-col animate-slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h2 id="bulk-edit-title" className="text-base font-semibold text-ink">
              Bulk Edit Metadata
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Preset: {preset.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk edit drawer"
            className="w-8 h-8 rounded-md border border-line flex items-center justify-center text-ink-muted hover:text-ink hover:border-accent transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {/* Scope Selector */}
          <div>
            <span className="block text-xs font-medium text-ink-muted mb-2">Apply To</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-surface-subtle">
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => setScope('selected')}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  scope === 'selected'
                    ? 'bg-accent-soft text-ink ring-1 ring-accent'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Selected ({selectedCount})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  scope === 'all'
                    ? 'bg-accent-soft text-ink ring-1 ring-accent'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                All Files ({totalCount})
              </button>
            </div>
          </div>

          {/* Title Action */}
          <div className="flex flex-col gap-2">
            <label htmlFor="bulk-title-mode" className="text-xs font-medium text-ink-muted">
              Title
            </label>
            <select
              id="bulk-title-mode"
              value={form.titleMode}
              onChange={(e) =>
                setForm({ ...form, titleMode: e.target.value as BulkEditPayload['titleMode'] })
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="keep">Keep existing titles</option>
              <option value="replace">Replace title</option>
              <option value="prefix">Add prefix to title</option>
              <option value="suffix">Add suffix to title</option>
              <option value="from-filename">Generate cleanly from filename</option>
            </select>
            {(form.titleMode === 'replace' ||
              form.titleMode === 'prefix' ||
              form.titleMode === 'suffix') && (
              <input
                type="text"
                value={form.titleValue}
                onChange={(e) => setForm({ ...form, titleValue: e.target.value })}
                placeholder={
                  form.titleMode === 'prefix'
                    ? 'e.g. Minimalist '
                    : form.titleMode === 'suffix'
                    ? 'e.g. — 4K vector background'
                    : 'New title for all targeted items...'
                }
                className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
              />
            )}
          </div>

          {/* Description Action */}
          <div className="flex flex-col gap-2">
            <label htmlFor="bulk-desc-mode" className="text-xs font-medium text-ink-muted">
              Description
            </label>
            <select
              id="bulk-desc-mode"
              value={form.descriptionMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  descriptionMode: e.target.value as BulkEditPayload['descriptionMode'],
                })
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="keep">Keep existing descriptions</option>
              <option value="replace">Replace description</option>
              <option value="append">Append text to description</option>
              <option value="copy-title">Copy each item&apos;s Title</option>
            </select>
            {(form.descriptionMode === 'replace' || form.descriptionMode === 'append') && (
              <textarea
                rows={2}
                value={form.descriptionValue}
                onChange={(e) => setForm({ ...form, descriptionValue: e.target.value })}
                placeholder="Description text..."
                className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
              />
            )}
          </div>

          {/* Keywords Action */}
          <div className="flex flex-col gap-2">
            <label htmlFor="bulk-kw-mode" className="text-xs font-medium text-ink-muted">
              Keywords
            </label>
            <select
              id="bulk-kw-mode"
              value={form.keywordMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  keywordMode: e.target.value as BulkEditPayload['keywordMode'],
                })
              }
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="keep">Keep existing keywords</option>
              <option value="append">Append &amp; deduplicate keywords</option>
              <option value="remove">Remove specific keywords</option>
              <option value="replace">Replace all keywords</option>
              <option value="dedupe">Deduplicate &amp; trim only</option>
            </select>
            {(form.keywordMode === 'append' ||
              form.keywordMode === 'remove' ||
              form.keywordMode === 'replace') && (
              <textarea
                rows={3}
                value={form.keywordValue}
                onChange={(e) => setForm({ ...form, keywordValue: e.target.value })}
                placeholder="comma, separated, keywords..."
                className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-[12.5px] text-ink placeholder:text-ink-muted/55 focus:border-accent focus:outline-none"
              />
            )}
          </div>

          {/* Category Action */}
          <div className="flex flex-col gap-2">
            <label htmlFor="bulk-cat-mode" className="text-xs font-medium text-ink-muted">
              Category ({preset.shortName})
            </label>
            <select
              id="bulk-cat-mode"
              value={form.categoryMode === 'keep' ? '' : form.categoryValue}
              onChange={(e) => {
                const v = e.target.value;
                setForm({
                  ...form,
                  categoryMode: v ? 'set' : 'keep',
                  categoryValue: v,
                });
              }}
              className="w-full rounded-md bg-surface-subtle border border-line px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="">Keep existing categories</option>
              {preset.categories.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Flags */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bulk-editorial" className="text-xs font-medium text-ink-muted">
                Editorial
              </label>
              <select
                id="bulk-editorial"
                value={form.editorialMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    editorialMode: e.target.value as BulkEditPayload['editorialMode'],
                  })
                }
                className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="keep">Keep</option>
                <option value="true">Set Yes</option>
                <option value="false">Set No</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bulk-illustration" className="text-xs font-medium text-ink-muted">
                Illustration
              </label>
              <select
                id="bulk-illustration"
                value={form.illustrationMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    illustrationMode: e.target.value as BulkEditPayload['illustrationMode'],
                  })
                }
                className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="keep">Keep</option>
                <option value="true">Set Yes</option>
                <option value="false">Set No</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bulk-gen-ai" className="text-xs font-medium text-ink-muted">
                Generative AI
              </label>
              <select
                id="bulk-gen-ai"
                value={form.generativeAiMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    generativeAiMode: e.target.value as BulkEditPayload['generativeAiMode'],
                  })
                }
                className="w-full rounded-md bg-surface-subtle border border-line px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="keep">Keep</option>
                <option value="true">Set Yes</option>
                <option value="false">Set No</option>
              </select>
            </div>
          </div>

          <div className="mt-auto pt-4 border-t border-line flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md border border-line text-sm font-medium text-ink hover:border-line-strong transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!hasChanges || affectedCount === 0}
              className="px-4 py-2 rounded-md bg-accent text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Apply to {affectedCount} {affectedCount === 1 ? 'file' : 'files'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
