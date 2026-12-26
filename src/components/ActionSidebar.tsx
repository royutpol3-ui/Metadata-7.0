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

function PlatformBadge({ id }: { id: PlatformId }) {
  switch (id) {
    case 'adobe':
      return (
        <span className="w-6 h-6 rounded-md bg-[#0b1f3a] border border-cyan-400/45 flex items-center justify-center text-[10px] font-extrabold text-cyan-200 shrink-0">
          St
        </span>
      );
    case 'shutterstock':
      return (
        <span className="w-6 h-6 rounded-md bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shrink-0">
          <span className="w-3 h-3 rounded-[2px] border-2 border-white/95" aria-hidden="true" />
        </span>
      );
    case 'freepik':
      return (
        <span className="w-6 h-6 rounded-md bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-[11px] font-extrabold text-white shrink-0">
          F
        </span>
      );
    case 'magnific':
      return (
        <span className="w-6 h-6 rounded-md bg-gradient-to-br from-fuchsia-500 to-violet-600 flex items-center justify-center text-[11px] font-extrabold text-white shrink-0">
          M
        </span>
      );
    case 'vecteezy':
      return (
        <span className="w-6 h-6 rounded-md bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center text-[12px] font-extrabold text-white shrink-0">
          v
        </span>
      );
    case 'dreamstime':
      return (
        <span className="w-6 h-6 rounded-md bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-[11px] font-extrabold text-white shrink-0">
          D
        </span>
      );
  }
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

  const getDisplayName = (id: PlatformId) => {
    switch (id) {
      case 'adobe':
        return 'Adobe Stock';
      case 'shutterstock':
        return 'Shutterstock';
      case 'freepik':
        return 'Freepik';
      case 'magnific':
        return 'Magnific';
      case 'vecteezy':
        return 'Vecteezy';
      case 'dreamstime':
        return 'Dreamstime';
    }
  };

  const delimiter = platformCsvDelimiter(platform);
  const csvHeaderLine =
    includeAiColumn && allowAiCol
      ? [...preset.csvHeaders, 'Generative AI'].join(delimiter === ';' ? '; ' : ', ')
      : preset.csvHeaders.join(delimiter === ';' ? '; ' : ', ');

  const statusMeta = [
    {
      id: 'all' as FilterMode,
      label: 'Total',
      value: totalCount,
      valueClass: 'text-ink',
      topBar: 'from-cyan-400 to-indigo-500',
    },
    {
      id: 'ready' as FilterMode,
      label: 'Ready',
      value: readyCount,
      valueClass: 'text-emerald-700 dark:text-emerald-300',
      topBar: 'from-emerald-400 to-teal-500',
    },
    {
      id: 'incomplete' as FilterMode,
      label: 'Incomplete',
      value: incompleteCount,
      valueClass: 'text-amber-700 dark:text-amber-300',
      topBar: 'from-amber-400 to-orange-500',
    },
    {
      id: 'error' as FilterMode,
      label: 'Errors',
      value: errorCount,
      valueClass: 'text-rose-600 dark:text-rose-300',
      topBar: 'from-rose-400 to-pink-500',
    },
  ];

  return (
    <>
      {/* Desktop Single-Panel Stylish Command Dock (zero clipping, full feature parity) */}
      <aside
        aria-label="Platform preset and export actions"
        className="hidden lg:block w-[356px] xl:w-[392px] shrink-0 p-2.5 xl:p-3 sticky top-[68px] self-start max-h-[calc(100vh-68px)] overflow-y-auto"
      >
        <div className="surface-card rounded-2xl shrink-0 divide-y divide-line">
          {/* Luminous Cyan -> Indigo -> Fuchsia Top Hairline */}
          <div
            aria-hidden="true"
            className="h-[2px] w-full rounded-t-2xl bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
          />

          {/* Zone 1: Full-Name 2x3 Platform Selector + Spec Readout */}
          <section className="px-3.5 py-2.5 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[12.5px] font-bold tracking-tight text-ink whitespace-nowrap">
                Export Platforms
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-ink-muted whitespace-nowrap">
                {preset.titleMaxLength}ch · {preset.minKeywords}–{preset.maxKeywords} tags
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Stock platform preset"
              className="grid grid-cols-2 gap-1.5"
            >
              {PLATFORM_ORDER.map((id) => {
                const isActive = id === platform;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    title={getDisplayName(id)}
                    onClick={() => onPlatformChange(id)}
                    className={`h-8 flex items-center gap-2 px-2 rounded-xl border text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent-sky ${
                      isActive
                        ? 'border-cyan-400/70 bg-gradient-to-r from-indigo-500/24 via-violet-500/18 to-cyan-500/14 text-ink shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                        : 'border-line bg-surface-subtle/55 text-ink-secondary hover:text-ink hover:bg-surface-hover hover:border-line-strong'
                    }`}
                  >
                    <PlatformBadge id={id} />
                    <span className="text-[11.5px] font-semibold leading-none whitespace-nowrap truncate">
                      {getDisplayName(id)}
                    </span>
                  </button>
                );
              })}
            </div>

            <p
              title={`${preset.description} — Columns: ${csvHeaderLine}`}
              className="flex items-center gap-1.5 text-[10.5px] text-ink-muted min-w-0"
            >
              <span className="text-ink-muted shrink-0">CSV:</span>
              <span className="font-mono text-ink-secondary truncate flex-1">
                {csvHeaderLine}
              </span>
              {delimiter === ';' && (
                <span className="font-mono text-accent-text shrink-0">(;)</span>
              )}
            </p>
          </section>

          {/* Zone 2: 4-Column Interactive Batch Status Filter Strip */}
          <section
            aria-label="Filter batch by status"
            className="grid grid-cols-4 divide-x divide-line bg-surface-subtle/35 dark:bg-[#0b1022]/45"
          >
            {statusMeta.map((stat) => {
              const active = activeFilter === stat.id;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => onFilterChange(stat.id)}
                  className={`relative py-1.5 px-1 text-center transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-indigo-500/16 dark:bg-indigo-500/22'
                      : 'hover:bg-surface-hover/70'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${stat.topBar}`}
                    />
                  )}
                  <span
                    className={`block text-[14.5px] font-bold font-mono tabular-nums leading-tight ${stat.valueClass}`}
                  >
                    {stat.value}
                  </span>
                  <span className="block text-[9.5px] font-medium text-ink-muted mt-0.5 leading-none truncate">
                    {stat.label}
                  </span>
                </button>
              );
            })}
          </section>

          {/* Zone 3: Compact Settings Matrix (All Options Preserved) */}
          <section className="px-3.5 py-2.5 space-y-2">
            {/* Global AI Disclosure Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={allMarkedAi}
              disabled={totalCount === 0}
              onClick={() => onToggleAllAi(!allMarkedAi)}
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                allMarkedAi
                  ? 'border-cyan-400/55 bg-indigo-500/16 text-ink'
                  : someMarkedAi
                    ? 'border-violet-400/45 bg-violet-500/12 text-ink'
                    : 'border-line bg-surface-subtle/50 text-ink hover:border-line-strong'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Cpu className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0" aria-hidden="true" />
                <span className="text-[11.5px] font-semibold truncate">
                  Generative AI Asset
                </span>
              </span>
              <span className="inline-flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono tabular-nums text-accent-text">
                  {aiCount}/{totalCount}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-[18px] w-8 rounded-full transition-all ${
                    allMarkedAi
                      ? 'bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500'
                      : someMarkedAi
                        ? 'bg-indigo-500/55'
                        : 'bg-slate-400/35 dark:bg-slate-700/80'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transform transition-transform mt-[2px] ${
                      allMarkedAi ? 'translate-x-[15px]' : someMarkedAi ? 'translate-x-[9px]' : 'translate-x-[2px]'
                    }`}
                  />
                </span>
              </span>
            </button>

            {/* Side-by-Side Export Scope & Filename Ext */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="block text-[10.5px] font-medium text-ink-muted leading-none">
                  Export Scope
                </span>
                <select
                  id="export-scope"
                  value={exportScope}
                  onChange={(e) => onExportScopeChange(e.target.value as ExportScope)}
                  className="cosmic-input w-full h-8 rounded-lg px-2 text-[11.5px] font-medium text-ink cursor-pointer"
                >
                  <option value="all">All ({totalCount})</option>
                  <option value="selected">Selected ({selectedCount})</option>
                  <option value="ready">Ready ({readyCount})</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-[10.5px] font-medium text-ink-muted leading-none">
                  Filename Extension
                </span>
                <select
                  id="export-ext"
                  value={extensionMode}
                  onChange={(e) => onExtensionModeChange(e.target.value)}
                  className="cosmic-input w-full h-8 rounded-lg px-2 text-[11.5px] font-medium text-ink cursor-pointer"
                >
                  <option value="keep">Keep Original</option>
                  <option value="jpg">Force .jpg</option>
                  <option value="eps">Force .eps</option>
                  <option value="ai">Force .ai</option>
                  <option value="svg">Force .svg</option>
                  <option value="mp4">Force .mp4</option>
                  <option value="mov">Force .mov</option>
                </select>
              </label>
            </div>

            {/* Side-by-Side CSV Checkboxes */}
            <div className="grid grid-cols-2 gap-2">
              <label
                title={
                  allowAiCol
                    ? 'Include Generative AI disclosure column in CSV'
                    : `Auto off for ${preset.shortName} safety`
                }
                className={`inline-flex items-center gap-1.5 text-[11px] leading-none whitespace-nowrap ${
                  !allowAiCol
                    ? 'text-ink-muted/60 cursor-not-allowed'
                    : 'text-ink-secondary cursor-pointer hover:text-ink'
                }`}
              >
                <input
                  type="checkbox"
                  checked={allowAiCol ? includeAiColumn : false}
                  disabled={!allowAiCol}
                  onChange={(e) => onIncludeAiColumnChange(e.target.checked)}
                  className="w-3.5 h-3.5 accent-accent cursor-pointer disabled:cursor-not-allowed shrink-0"
                />
                <span className="truncate">AI Column{!allowAiCol ? ' (off)' : ''}</span>
              </label>

              <label
                title={
                  allowBom
                    ? 'Include UTF-8 BOM for Excel compatibility'
                    : 'Auto off (UTF-8 without BOM required)'
                }
                className={`inline-flex items-center gap-1.5 text-[11px] leading-none whitespace-nowrap ${
                  !allowBom
                    ? 'text-ink-muted/60 cursor-not-allowed'
                    : 'text-ink-secondary cursor-pointer hover:text-ink'
                }`}
              >
                <input
                  type="checkbox"
                  checked={allowBom ? includeBom : false}
                  disabled={!allowBom}
                  onChange={(e) => onIncludeBomChange(e.target.checked)}
                  className="w-3.5 h-3.5 accent-accent cursor-pointer disabled:cursor-not-allowed shrink-0"
                />
                <span className="truncate">UTF-8 BOM{!allowBom ? ' (off)' : ''}</span>
              </label>
            </div>

            {/* Bulk Edit Drawer + Conditional Undo */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={totalCount === 0}
                onClick={onOpenBulkEdit}
                className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-accent-soft border border-accent/35 text-[11.5px] font-semibold text-ink hover:bg-accent-soft-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
                <span>Bulk Edit{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
              </button>
              {canUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  title="Undo last bulk edit"
                  className="h-8 inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-line bg-surface-subtle/60 text-[11.5px] font-medium text-ink-muted hover:text-ink hover:border-line-strong transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Undo
                </button>
              )}
            </div>
          </section>

          {/* Zone 4: Full Export Deck (Download CSV + CSV+ZIP Prominent Side-by-Side) */}
          <section className="px-3.5 py-2.5 space-y-2 rounded-b-2xl bg-surface-subtle/25 dark:bg-[#090e1f]/45">
            {exportableCount > 0 && (
              <p
                className={`text-[11px] leading-snug font-medium flex items-center justify-between gap-2 ${
                  shutterstockIssueCount > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <span className="truncate">
                  {shutterstockIssueCount > 0
                    ? `${shutterstockIssueCount}টি ফাইলে সমস্যা — Preview দেখুন`
                    : `${exportableCount}টি ফাইল ${preset.shortName} CSV-র জন্য প্রস্তুত`}
                </span>
                <span className="font-mono text-[10px] text-ink-muted shrink-0">
                  {allowBom && includeBom ? 'BOM' : 'UTF-8'}
                </span>
              </p>
            )}

            {/* Primary Dual Export Buttons: Download CSV & CSV + ZIP */}
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                disabled={exportableCount === 0}
                onClick={onExportCsv}
                className="col-span-3 cosmic-cta h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-[12.5px] font-bold text-white transition-all whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Download CSV{exportableCount > 0 ? ` (${exportableCount})` : ''}
                </span>
              </button>

              <button
                type="button"
                disabled={exportableCount === 0 || zipBusy}
                onClick={onExportZipBundle}
                title="Download CSV + SEO-embedded JPGs as ZIP"
                className="col-span-2 h-10 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-cyan-400/55 bg-sky-500/16 hover:bg-sky-600 hover:text-white hover:border-sky-500 text-[12px] font-bold text-sky-700 dark:text-cyan-200 shadow-[0_0_14px_rgba(56,189,248,0.14)] transition-all whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{zipBusy ? 'Zipping...' : 'CSV + ZIP'}</span>
              </button>
            </div>

            {/* Secondary Action Row: Copy CSV & Preview CSV */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={exportableCount === 0}
                onClick={onCopyCsv}
                className="h-8 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg border border-line bg-surface-subtle/75 hover:bg-surface-hover hover:border-line-strong text-[11.5px] font-semibold text-ink transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {csvCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                    Copied CSV
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-accent-text shrink-0" aria-hidden="true" />
                    Copy CSV
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={exportableCount === 0}
                onClick={onOpenCsvPreview}
                className="h-8 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg border border-line bg-surface-subtle/75 hover:bg-surface-hover hover:border-line-strong text-[11.5px] font-semibold text-ink transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Eye className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                Preview CSV
              </button>
            </div>

            {/* Footer Utility Row: Offline HTML & Clear Drafts */}
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-ink-muted">
              <button
                type="button"
                onClick={onDownloadStandalone}
                title="Save a single self-contained offline HTML file to run Roy Metadata Pro anywhere"
                className="inline-flex items-center gap-1 hover:text-accent-text transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileCode2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                Offline HTML
              </button>
              <span aria-hidden="true" className="text-line-strong">·</span>
              <button
                type="button"
                disabled={draftCount === 0}
                onClick={onClearDrafts}
                title="Clear saved localStorage metadata drafts without removing open files"
                className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Clear Drafts{draftCount > 0 ? ` (${draftCount})` : ''}
              </button>
            </div>
          </section>
        </div>
      </aside>

      {/* Mobile Compact Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/90 backdrop-blur-xl border-t border-line px-2.5 py-2.5 flex items-center justify-between gap-1.5">
        <select
          aria-label="Platform preset"
          value={platform}
          onChange={(e) => onPlatformChange(e.target.value as PlatformId)}
          className="h-10 rounded-xl bg-surface-subtle border border-line px-2 text-xs font-semibold text-ink focus:border-cyan-400 focus:outline-none max-w-[104px] shrink-0"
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
            className={`h-10 inline-flex items-center gap-1 px-2 rounded-xl border text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer ${
              allMarkedAi
                ? 'border-cyan-400/50 bg-indigo-500/20 text-accent-text'
                : 'border-line bg-surface-subtle text-ink-muted'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            {aiCount}/{totalCount}
          </button>
          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onCopyCsv}
            aria-label="Copy CSV"
            title="Copy CSV"
            className="h-10 inline-flex items-center justify-center px-2.5 rounded-xl bg-accent-soft border border-accent/45 text-xs font-semibold text-ink disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            {csvCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            disabled={exportableCount === 0 || zipBusy}
            onClick={onExportZipBundle}
            aria-label="Download CSV + ZIP"
            title="CSV + ZIP"
            className="h-10 inline-flex items-center gap-1 px-2.5 rounded-xl border border-cyan-400/50 bg-sky-500/15 text-[11px] font-semibold text-sky-700 dark:text-cyan-200 disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            {zipBusy ? '...' : 'ZIP'}
          </button>
          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onExportCsv}
            className="cosmic-cta h-10 inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>
        </div>
      </div>
    </>
  );
}
