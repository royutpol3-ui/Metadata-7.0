import {
  Archive,
  Check,
  Copy,
  Cpu,
  Download,
  Eye,
  FileCode2,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { PLATFORM_ORDER, PLATFORM_PRESETS } from '../data/presets';
import { ExportScope, FilterMode, PlatformId } from '../types/metadata';
import {
  platformAllowsAiColumn,
  platformAllowsBom,
  platformCsvDelimiter,
} from '../utils/csvExporter';

interface ActionSidebarProps {
  platform: PlatformId;
  onPlatformChange: (platform: PlatformId) => void;
  totalCount: number;
  readyCount: number;
  incompleteCount: number;
  errorCount: number;
  selectedCount: number;
  aiCount: number;
  onToggleAllAi: (nextValue: boolean) => void;
  activeFilter: FilterMode;
  onFilterChange: (filter: FilterMode) => void;
  exportScope: ExportScope;
  onExportScopeChange: (scope: ExportScope) => void;
  includeBom: boolean;
  onIncludeBomChange: (value: boolean) => void;
  includeAiColumn: boolean;
  onIncludeAiColumnChange: (value: boolean) => void;
  exportableCount: number;
  canUndo: boolean;
  onUndo: () => void;
  onOpenBulkEdit: () => void;
  onOpenCsvPreview: () => void;
  onExportCsv: () => void;
  onExportZipBundle: () => void;
  zipBusy: boolean;
  extensionMode: string;
  onExtensionModeChange: (value: string) => void;
  onCopyCsv: () => void;
  csvCopied: boolean;
  draftCount: number;
  onClearDrafts: () => void;
  onDownloadStandalone: () => void;
  shutterstockIssueCount?: number;
}

export function ActionSidebar({
  platform,
  onPlatformChange,
  totalCount,
  readyCount,
  incompleteCount,
  errorCount,
  selectedCount,
  aiCount,
  onToggleAllAi,
  activeFilter,
  onFilterChange,
  exportScope,
  onExportScopeChange,
  includeBom,
  onIncludeBomChange,
  includeAiColumn,
  onIncludeAiColumnChange,
  exportableCount,
  canUndo,
  onUndo,
  onOpenBulkEdit,
  onOpenCsvPreview,
  onExportCsv,
  onExportZipBundle,
  zipBusy,
  extensionMode,
  onExtensionModeChange,
  onCopyCsv,
  csvCopied,
  draftCount,
  onClearDrafts,
  onDownloadStandalone,
  shutterstockIssueCount = 0,
}: ActionSidebarProps) {
  const preset = PLATFORM_PRESETS[platform];
  const allowAiCol = platformAllowsAiColumn(platform);
  const allowBom = platformAllowsBom(platform);
  const allMarkedAi = totalCount > 0 && aiCount === totalCount;
  const someMarkedAi = aiCount > 0 && aiCount < totalCount;

  const statItems: Array<{
    id: FilterMode;
    label: string;
    value: number;
    accentClass: string;
  }> = [
    { id: 'all', label: 'Total', value: totalCount, accentClass: 'text-ink' },
    { id: 'ready', label: 'Ready', value: readyCount, accentClass: 'text-emerald-700 dark:text-emerald-300' },
    { id: 'incomplete', label: 'Incomplete', value: incompleteCount, accentClass: 'text-amber-700 dark:text-amber-300' },
    { id: 'error', label: 'Errors', value: errorCount, accentClass: 'text-rose-600 dark:text-rose-300' },
  ];

  return (
    <>
      {/* Desktop Sticky Right Action Bar */}
      <aside
        aria-label="Platform preset and export actions"
        className="hidden lg:flex flex-col w-[320px] xl:w-[340px] shrink-0 bg-surface border-l border-line p-5 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto"
      >
        {/* Platform Preset Switcher */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold text-ink-muted">Platform Preset</h2>
            <span className="text-[11px] font-mono tabular-nums text-accent-text">
              {preset.minKeywords}–{preset.maxKeywords} kw
            </span>
          </div>
          <div
            role="tablist"
            aria-label="Stock platform preset"
            className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-surface-subtle"
          >
            {PLATFORM_ORDER.map((id) => {
              const p = PLATFORM_PRESETS[id];
              const isActive = id === platform;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => onPlatformChange(id)}
                  className={`px-1.5 py-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-accent-soft text-ink ring-1 ring-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {p.id === 'adobe'
                    ? 'Adobe'
                    : p.id === 'shutterstock'
                      ? 'Shutterstock'
                      : p.id === 'freepik'
                        ? 'Freepik'
                        : p.id === 'magnific'
                          ? 'Magnific'
                          : p.id === 'vecteezy'
                            ? 'Vecteezy'
                            : 'Dreamstime'}
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-xs text-ink-muted leading-relaxed">{preset.description}</p>
        </section>

        {/* Active Preset Spec */}
        <section className="mt-4 pt-4 border-t border-line">
          <h3 className="text-xs font-semibold text-ink-muted mb-2">
            CSV Columns{platformCsvDelimiter(platform) === ';' ? ' (semicolon ;)' : ''}
          </h3>
          <p className="text-[11.5px] font-mono text-ink/90 leading-relaxed break-words">
            {includeAiColumn && allowAiCol
              ? [...preset.csvHeaders, 'Generative AI'].join(', ')
              : preset.csvHeaders.join(platformCsvDelimiter(platform) === ';' ? '; ' : ', ')}
          </p>
          <div className="mt-2.5 flex items-center justify-between text-[11.5px] text-ink-muted">
            <span>Title limit</span>
            <span className="font-mono tabular-nums text-ink">
              {preset.titleMaxLength} chars
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11.5px] text-ink-muted">
            <span>Optimal keywords</span>
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              25–{Math.min(50, preset.maxKeywords)}
            </span>
          </div>
        </section>

        {/* Global Generative AI Asset Toggle */}
        <section className="mt-4 pt-4 border-t border-line">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-semibold text-ink-muted inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
              Global AI Disclosure
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-accent-text">
              {aiCount}/{totalCount}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allMarkedAi}
            disabled={totalCount === 0}
            onClick={() => onToggleAllAi(!allMarkedAi)}
            className={`w-full flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              allMarkedAi
                ? 'border-accent bg-accent-soft text-ink'
                : someMarkedAi
                ? 'border-accent/55 bg-accent-soft/45 text-ink'
                : 'border-line bg-surface-subtle text-ink hover:border-accent/70'
            }`}
          >
            <div>
              <span className="block text-xs font-semibold">Generative AI Asset</span>
              <span className="block text-[11px] text-ink-muted">
                {allMarkedAi
                  ? 'All items marked Yes'
                  : someMarkedAi
                  ? `${aiCount} marked Yes (click to mark all)`
                  : 'Apply Yes to all items'}
              </span>
            </div>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                allMarkedAi ? 'bg-accent' : someMarkedAi ? 'bg-accent/50' : 'bg-line-strong'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transform transition-transform mt-0.5 ${
                  allMarkedAi ? 'translate-x-4.5' : someMarkedAi ? 'translate-x-2.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </section>

        {/* Batch Status Summary */}
        <section className="mt-4 pt-4 border-t border-line">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-ink-muted">Batch Summary</h3>
            {selectedCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-accent-text">
                {selectedCount} selected
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {statItems.map((stat) => {
              const active = activeFilter === stat.id;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => onFilterChange(stat.id)}
                  className={`text-left px-3 py-2 rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent-soft ring-1 ring-accent'
                      : 'bg-surface-subtle hover:bg-surface-subtle'
                  }`}
                >
                  <span className={`block text-lg font-bold font-mono tabular-nums ${stat.accentClass}`}>
                    {stat.value}
                  </span>
                  <span className="block text-[11px] text-ink-muted">{stat.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bulk & Undo */}
        <section className="mt-4 pt-4 border-t border-line flex flex-col gap-2">
          <button
            type="button"
            disabled={totalCount === 0}
            onClick={onOpenBulkEdit}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-accent-soft border border-accent/45 text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            Full Bulk Edit Drawer {selectedCount > 0 ? `(${selectedCount})` : ''}
          </button>

          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line text-xs font-medium text-ink-muted hover:text-ink hover:border-accent transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo last bulk edit
            </button>
          )}
        </section>

        {/* Export Controls */}
        <section className="mt-auto pt-4 border-t border-line flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="export-scope" className="text-xs font-medium text-ink-muted">
              Export Scope
            </label>
            <select
              id="export-scope"
              value={exportScope}
              onChange={(e) => onExportScopeChange(e.target.value as ExportScope)}
              className="rounded-md bg-surface-subtle border border-line px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="all">All files ({totalCount})</option>
              <option value="selected">Selected ({selectedCount})</option>
              <option value="ready">Ready only ({readyCount})</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label htmlFor="export-ext" className="text-xs font-medium text-ink-muted">
              Filename Ext
            </label>
            <select
              id="export-ext"
              value={extensionMode}
              onChange={(e) => onExtensionModeChange(e.target.value)}
              className="rounded-md bg-surface-subtle border border-line px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="keep">Keep Original</option>
              <option value="jpg">Force .jpg</option>
              <option value="eps">Force .eps</option>
              <option value="ai">Force .ai</option>
              <option value="svg">Force .svg</option>
              <option value="mp4">Force .mp4</option>
              <option value="mov">Force .mov</option>
            </select>
          </div>

          <label
            className={`inline-flex items-center gap-2 text-xs transition-colors ${
              !allowAiCol
                ? 'text-ink-muted/60 cursor-not-allowed'
                : 'text-ink-muted cursor-pointer hover:text-ink'
            }`}
          >
            <input
              type="checkbox"
              checked={allowAiCol ? includeAiColumn : false}
              disabled={!allowAiCol}
              onChange={(e) => onIncludeAiColumnChange(e.target.checked)}
              className="w-3.5 h-3.5 accent-accent cursor-pointer disabled:cursor-not-allowed"
            />
            <span>
              Include Generative AI column
              {!allowAiCol ? ` (Auto off — ${preset.shortName} safe)` : ''}
            </span>
          </label>

          <label
            className={`inline-flex items-center gap-2 text-xs transition-colors ${
              !allowBom
                ? 'text-ink-muted/60 cursor-not-allowed'
                : 'text-ink-muted cursor-pointer hover:text-ink'
            }`}
          >
            <input
              type="checkbox"
              checked={allowBom ? includeBom : false}
              disabled={!allowBom}
              onChange={(e) => onIncludeBomChange(e.target.checked)}
              className="w-3.5 h-3.5 accent-accent cursor-pointer disabled:cursor-not-allowed"
            />
            <span>
              Include UTF-8 BOM (Excel safe)
              {!allowBom ? ' (Auto off — no BOM)' : ''}
            </span>
          </label>

          {exportableCount > 0 && (
            <p
              className={`rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
                shutterstockIssueCount > 0
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {shutterstockIssueCount > 0
                ? `${shutterstockIssueCount}টি ফাইলে ${preset.shortName} সমস্যা আছে — Preview-তে নাম ও কারণ দেখুন।`
                : `সব ${exportableCount}টি ফাইল ${preset.shortName} CSV-র জন্য প্রস্তুত${allowBom && includeBom ? '' : ' (UTF-8, no BOM)'}।`}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 mt-1">
            <button
              type="button"
              disabled={exportableCount === 0}
              onClick={onExportCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md bg-accent text-xs font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Download CSV
            </button>
            <button
              type="button"
              disabled={exportableCount === 0}
              onClick={onCopyCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md bg-accent-soft border border-accent/55 text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {csvCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
                  Copy CSV
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={exportableCount === 0 || zipBusy}
            onClick={onExportZipBundle}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-sky-500/15 border border-sky-500/45 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            {zipBusy ? 'Creating ZIP...' : 'CSV + SEO JPGs (ZIP)'}
          </button>

          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onOpenCsvPreview}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-line bg-surface-subtle text-xs font-medium text-ink hover:border-accent transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Eye className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            Preview CSV Output
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onDownloadStandalone}
              title="Save a single self-contained offline HTML file to run Roy Metadata Pro anywhere"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-ink-muted hover:text-accent-text transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Offline HTML
            </button>
            <button
              type="button"
              disabled={draftCount === 0}
              onClick={onClearDrafts}
              title="Clear saved localStorage metadata drafts without removing open files"
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Clear Drafts{draftCount > 0 ? ` (${draftCount})` : ''}
            </button>
          </div>
        </section>
      </aside>

      {/* Mobile Compact Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-sm border-t border-line px-3 py-2.5 flex items-center justify-between gap-2">
        <select
          aria-label="Platform preset"
          value={platform}
          onChange={(e) => onPlatformChange(e.target.value as PlatformId)}
          className="h-10 rounded-md bg-surface-subtle border border-line px-2 text-xs font-semibold text-ink focus:border-accent focus:outline-none max-w-[116px]"
        >
          {PLATFORM_ORDER.map((id) => (
            <option key={id} value={id}>
              {PLATFORM_PRESETS[id].shortName}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={allMarkedAi}
            disabled={totalCount === 0}
            onClick={() => onToggleAllAi(!allMarkedAi)}
            title="Toggle Generative AI Asset on all items"
            className={`h-10 inline-flex items-center gap-1 px-2.5 rounded-md border text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer ${
              allMarkedAi
                ? 'border-accent bg-accent-soft text-accent-text'
                : 'border-line bg-surface-subtle text-ink-muted'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            AI {aiCount}/{totalCount}
          </button>
          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onCopyCsv}
            aria-label="Copy CSV"
            className="h-10 inline-flex items-center gap-1 px-2.5 rounded-md bg-accent-soft border border-accent/45 text-xs font-semibold text-ink disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            {csvCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            )}
            Copy
          </button>
          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onExportCsv}
            className="h-10 inline-flex items-center gap-1 px-3 rounded-md bg-accent text-xs font-semibold text-accent-ink disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>
        </div>
      </div>
    </>
  );
}
