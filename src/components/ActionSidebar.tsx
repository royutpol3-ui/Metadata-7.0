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

  const statItems: Array<{
    id: FilterMode;
    label: string;
    value: number;
    accentClass: string;
    barClass: string;
  }> = [
    {
      id: 'all',
      label: 'Total',
      value: totalCount,
      accentClass: 'text-ink',
      barClass: 'from-cyan-400 to-indigo-500',
    },
    {
      id: 'ready',
      label: 'Ready',
      value: readyCount,
      accentClass: 'text-emerald-700 dark:text-emerald-300',
      barClass: 'from-emerald-400 to-teal-500',
    },
    {
      id: 'incomplete',
      label: 'Incomplete',
      value: incompleteCount,
      accentClass: 'text-amber-700 dark:text-amber-300',
      barClass: 'from-amber-400 to-orange-500',
    },
    {
      id: 'error',
      label: 'Errors',
      value: errorCount,
      accentClass: 'text-rose-600 dark:text-rose-300',
      barClass: 'from-rose-400 to-pink-500',
    },
  ];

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

  return (
    <>
      {/* Desktop Sticky Cosmic Right Sidebar */}
      <aside
        aria-label="Platform preset and export actions"
        className="hidden lg:flex flex-col w-[320px] xl:w-[344px] shrink-0 p-4 xl:p-5 gap-3.5 sticky top-[68px] h-[calc(100vh-68px)] overflow-y-auto border-l border-line bg-surface/50 dark:bg-[#0d1226]/55 backdrop-blur-xl"
      >
        {/* Card 1: Platform Preset 2x3 Grid */}
        <section className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13px] font-semibold text-ink">Platform Preset</h2>
            <span className="text-[11px] font-mono tabular-nums text-accent-text">
              {preset.minKeywords}–{preset.maxKeywords} kw
            </span>
          </div>
          <div
            role="tablist"
            aria-label="Stock platform preset"
            className="grid grid-cols-2 gap-2"
          >
            {PLATFORM_ORDER.map((id) => {
              const isActive = id === platform;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => onPlatformChange(id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-cyan-400/60 bg-gradient-to-br from-indigo-500/24 via-violet-500/18 to-cyan-500/14 text-ink shadow-[0_0_16px_rgba(99,102,241,0.22)]'
                      : 'border-line bg-surface-subtle/60 text-ink-secondary hover:text-ink hover:border-violet-400/45'
                  }`}
                >
                  <PlatformBadge id={id} />
                  <span className="text-[11.5px] font-semibold leading-tight truncate">
                    {getDisplayName(id)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11.5px] text-ink-muted leading-relaxed">{preset.description}</p>
        </section>

        {/* Card 2: Active Preset CSV Spec */}
        <section className="surface-card rounded-2xl p-4">
          <h3 className="text-[13px] font-semibold text-ink mb-2">
            CSV Columns{platformCsvDelimiter(platform) === ';' ? ' (semicolon ;)' : ''}
          </h3>
          <p className="text-[11.5px] font-mono text-ink-secondary leading-relaxed break-words">
            {includeAiColumn && allowAiCol
              ? [...preset.csvHeaders, 'Generative AI'].join(', ')
              : preset.csvHeaders.join(platformCsvDelimiter(platform) === ';' ? '; ' : ', ')}
          </p>
          <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-between text-[11.5px] text-ink-muted">
            <span>Title limit</span>
            <span className="font-mono tabular-nums font-semibold text-ink">
              {preset.titleMaxLength} chars
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-ink-muted">
            <span>Optimal keywords</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
              25–{Math.min(50, preset.maxKeywords)} tags
            </span>
          </div>
        </section>

        {/* Card 3: Global Generative AI Disclosure */}
        <section className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h3 className="text-[13px] font-semibold text-ink inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-violet-500 dark:text-violet-300" aria-hidden="true" />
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
            className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              allMarkedAi
                ? 'border-cyan-400/55 bg-indigo-500/18 text-ink'
                : someMarkedAi
                ? 'border-violet-400/45 bg-violet-500/12 text-ink'
                : 'border-line bg-surface-subtle/60 text-ink hover:border-cyan-400/45'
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
              className={`relative inline-flex h-5 w-10 shrink-0 rounded-full transition-all ${
                allMarkedAi
                  ? 'bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 shadow-[0_0_12px_rgba(99,102,241,0.5)]'
                  : someMarkedAi
                  ? 'bg-indigo-500/55'
                  : 'bg-slate-400/35 dark:bg-slate-700/80'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform mt-0.5 ${
                  allMarkedAi ? 'translate-x-5' : someMarkedAi ? 'translate-x-3' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </section>

        {/* Card 4: Batch Status Summary */}
        <section className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-[13px] font-semibold text-ink">Batch Summary</h3>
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
                  className={`relative overflow-hidden text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'border-cyan-400/60 bg-indigo-500/18 shadow-[0_0_14px_rgba(56,189,248,0.18)]'
                      : 'border-line bg-surface-subtle/55 hover:border-violet-400/40'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${stat.barClass}`}
                  />
                  <span className={`block text-lg font-bold font-mono tabular-nums ${stat.accentClass}`}>
                    {stat.value}
                  </span>
                  <span className="block text-[11px] text-ink-muted">{stat.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bulk & Export Controls */}
        <section className="surface-card rounded-2xl p-4 flex flex-col gap-2.5 mt-auto">
          <button
            type="button"
            disabled={totalCount === 0}
            onClick={onOpenBulkEdit}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-accent-soft border border-accent/40 text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            Full Bulk Edit Drawer {selectedCount > 0 ? `(${selectedCount})` : ''}
          </button>

          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-line text-xs font-medium text-ink-muted hover:text-ink hover:border-cyan-400/50 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo last bulk edit
            </button>
          )}

          <div className="h-px bg-line my-0.5" />

          <div className="flex items-center justify-between gap-2">
            <label htmlFor="export-scope" className="text-xs font-medium text-ink-muted">
              Export Scope
            </label>
            <select
              id="export-scope"
              value={exportScope}
              onChange={(e) => onExportScopeChange(e.target.value as ExportScope)}
              className="rounded-lg bg-surface-subtle border border-line px-2.5 py-1 text-xs text-ink focus:border-cyan-400 focus:outline-none cursor-pointer"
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
              className="rounded-lg bg-surface-subtle border border-line px-2.5 py-1 text-xs text-ink focus:border-cyan-400 focus:outline-none cursor-pointer"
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
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug ${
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

          <div className="grid grid-cols-2 gap-2 mt-0.5">
            <button
              type="button"
              disabled={exportableCount === 0}
              onClick={onExportCsv}
              className="cosmic-cta inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-white transition-all whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Download CSV
            </button>
            <button
              type="button"
              disabled={exportableCount === 0}
              onClick={onCopyCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-accent-soft border border-accent/50 text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {csvCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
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
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-sky-500/15 border border-sky-400/45 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            {zipBusy ? 'Creating ZIP...' : 'CSV + SEO JPGs (ZIP)'}
          </button>

          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onOpenCsvPreview}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-line bg-surface-subtle/70 text-xs font-medium text-ink hover:border-cyan-400/50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Eye className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            Preview CSV Output
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={onDownloadStandalone}
              title="Save a single self-contained offline HTML file to run Roy Metadata Pro anywhere"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-muted hover:text-accent-text transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Offline HTML
            </button>
            <button
              type="button"
              disabled={draftCount === 0}
              onClick={onClearDrafts}
              title="Clear saved localStorage metadata drafts without removing open files"
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Clear Drafts{draftCount > 0 ? ` (${draftCount})` : ''}
            </button>
          </div>
        </section>
      </aside>

      {/* Mobile Compact Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/90 backdrop-blur-xl border-t border-line px-3 py-2.5 flex items-center justify-between gap-2">
        <select
          aria-label="Platform preset"
          value={platform}
          onChange={(e) => onPlatformChange(e.target.value as PlatformId)}
          className="h-10 rounded-xl bg-surface-subtle border border-line px-2 text-xs font-semibold text-ink focus:border-cyan-400 focus:outline-none max-w-[116px]"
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
            className={`h-10 inline-flex items-center gap-1 px-2.5 rounded-xl border text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer ${
              allMarkedAi
                ? 'border-cyan-400/50 bg-indigo-500/20 text-accent-text'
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
            className="h-10 inline-flex items-center gap-1 px-2.5 rounded-xl bg-accent-soft border border-accent/45 text-xs font-semibold text-ink disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            {csvCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            )}
            Copy
          </button>
          <button
            type="button"
            disabled={exportableCount === 0}
            onClick={onExportCsv}
            className="cosmic-cta h-10 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>
        </div>
      </div>
    </>
  );
}
