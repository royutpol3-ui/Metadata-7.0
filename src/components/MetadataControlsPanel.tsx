import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Eye,
  FileCode2,
  KeyRound,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { PLATFORM_ORDER, PLATFORM_PRESETS } from '../data/presets';
import type { ExportScope, PlatformId } from '../types/metadata';
import { platformAllowsAiColumn, platformAllowsBom } from '../utils/csvExporter';

type AssetMode = 'photo' | 'vector' | 'video';

function PlatformIcon({ id }: { id: PlatformId }) {
  switch (id) {
    case 'adobe':
      return (
        <span className="w-7 h-7 rounded-lg bg-[#0b1f3a] border border-cyan-400/45 flex items-center justify-center text-[10.5px] font-extrabold text-cyan-200">
          St
        </span>
      );
    case 'shutterstock':
      return (
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center">
          <span className="w-3.5 h-3.5 rounded-[2px] border-2 border-white/95" aria-hidden="true" />
        </span>
      );
    case 'freepik':
      return (
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-xs font-extrabold text-white">
          F
        </span>
      );
    case 'magnific':
      return (
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-fuchsia-500 to-violet-600 flex items-center justify-center text-xs font-extrabold text-white">
          M
        </span>
      );
    case 'vecteezy':
      return (
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center text-[13px] font-extrabold text-white">
          v
        </span>
      );
    case 'dreamstime':
      return (
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-xs font-extrabold text-white">
          D
        </span>
      );
  }
}

interface MetadataControlsPanelProps {
  platform: PlatformId;
  onPlatformChange: (p: PlatformId) => void;
  assetMode: AssetMode;
  onAssetModeChange: (m: AssetMode) => void;
  maxTitleLength: number;
  onMaxTitleLengthChange: (v: number) => void;
  keywordCount: number;
  onKeywordCountChange: (v: number) => void;
  singleWordKeywords: boolean;
  onSingleWordKeywordsChange: (v: boolean) => void;
  styleHint: string;
  onStyleHintChange: (v: string) => void;
  bannedKeywords: string;
  onBannedKeywordsChange: (v: string) => void;
  autoGenerateOnDrop: boolean;
  onAutoGenerateOnDropChange: (v: boolean) => void;
  hasOwnApiKey: boolean;
  activeKeyCount?: number;
  onOpenApiKeyModal: () => void;
  onSwitchToPrompts: () => void;
  onResetControls: () => void;
  // Secondary CSV options (tucked neatly inside collapsible accordion)
  totalCount: number;
  selectedCount: number;
  readyCount: number;
  aiCount: number;
  onToggleAllAi: (next: boolean) => void;
  exportScope: ExportScope;
  onExportScopeChange: (s: ExportScope) => void;
  extensionMode: string;
  onExtensionModeChange: (e: string) => void;
  includeAiColumn: boolean;
  onIncludeAiColumnChange: (v: boolean) => void;
  includeBom: boolean;
  onIncludeBomChange: (v: boolean) => void;
  canUndo: boolean;
  onUndo: () => void;
  onOpenBulkEdit: () => void;
  onOpenCsvPreview: () => void;
  onCopyCsv: () => void;
  csvCopied: boolean;
  draftCount: number;
  onClearDrafts: () => void;
  onDownloadStandalone: () => void;
}

export function MetadataControlsPanel({
  platform,
  onPlatformChange,
  assetMode,
  onAssetModeChange,
  maxTitleLength,
  onMaxTitleLengthChange,
  keywordCount,
  onKeywordCountChange,
  singleWordKeywords,
  onSingleWordKeywordsChange,
  styleHint,
  onStyleHintChange,
  bannedKeywords,
  onBannedKeywordsChange,
  autoGenerateOnDrop,
  onAutoGenerateOnDropChange,
  hasOwnApiKey,
  activeKeyCount,
  onOpenApiKeyModal,
  onSwitchToPrompts,
  onResetControls,
  totalCount,
  selectedCount,
  readyCount,
  aiCount,
  onToggleAllAi,
  exportScope,
  onExportScopeChange,
  extensionMode,
  onExtensionModeChange,
  includeAiColumn,
  onIncludeAiColumnChange,
  includeBom,
  onIncludeBomChange,
  canUndo,
  onUndo,
  onOpenBulkEdit,
  onOpenCsvPreview,
  onCopyCsv,
  csvCopied,
  draftCount,
  onClearDrafts,
  onDownloadStandalone,
}: MetadataControlsPanelProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const allowAiCol = platformAllowsAiColumn(platform);
  const allowBom = platformAllowsBom(platform);
  const allMarkedAi = totalCount > 0 && aiCount === totalCount;

  return (
    <aside className="w-full lg:w-[318px] xl:w-[336px] shrink-0">
      <div className="surface-card rounded-2xl p-4 space-y-4 lg:sticky lg:top-[84px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-[14.5px] font-bold text-ink">
            <Settings className="w-4 h-4 text-accent-text" aria-hidden="true" />
            Generation Controls
          </h2>
          <button
            type="button"
            onClick={onResetControls}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line bg-surface-subtle hover:bg-surface-hover text-[11px] font-semibold text-ink-secondary hover:text-ink cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        {/* Mode Switcher + Set API Button (matching reference video) */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-lg border border-line bg-surface-subtle p-1 gap-0.5">
            <button
              type="button"
              className="px-3.5 py-1.5 rounded-md bg-[#1c1c1e] dark:bg-[#f4f4f5] text-white dark:text-[#141416] text-xs font-semibold cursor-default whitespace-nowrap"
            >
              Metadata
            </button>
            <button
              type="button"
              onClick={onSwitchToPrompts}
              className="px-3.5 py-1.5 rounded-md text-ink-secondary hover:text-ink text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
            >
              Prompts
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              hasOwnApiKey
                ? 'border-emerald-600/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                : 'border-amber-600/35 bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-200'
            }`}
          >
            <KeyRound className="w-3 h-3" aria-hidden="true" />
            {hasOwnApiKey
              ? activeKeyCount === 2
                ? '2 APIs ✓'
                : 'API Ready ✓'
              : 'Set API'}
          </button>
        </div>

        {/* Select Platform */}
        <div className="space-y-2 pt-1 border-t border-line/70">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-ink-secondary">
              Select Platform
            </span>
            <span className="text-[11px] font-bold text-accent-text">
              {PLATFORM_PRESETS[platform].shortName}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {PLATFORM_ORDER.map((id) => {
              const active = platform === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={PLATFORM_PRESETS[id].name}
                  aria-label={PLATFORM_PRESETS[id].name}
                  onClick={() => onPlatformChange(id)}
                  className={`relative flex items-center justify-center p-1 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1c1c1e] dark:border-zinc-300 bg-surface-subtle ring-1 ring-[#1c1c1e]/25 dark:ring-zinc-300/30'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <PlatformIcon id={id} />
                  {active && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#1c1c1e] dark:bg-[#f4f4f5] text-white dark:text-[#141416] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Title Length Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="ctrl-max-title" className="text-[12px] font-medium text-ink">
              Title Length (max)
            </label>
            <span className="text-[11.5px] font-mono tabular-nums font-semibold text-ink-secondary">
              {maxTitleLength} chars
            </span>
          </div>
          <input
            id="ctrl-max-title"
            type="range"
            min={40}
            max={200}
            step={5}
            value={maxTitleLength}
            onChange={(e) => onMaxTitleLengthChange(Number(e.target.value))}
            className="cosmic-slider w-full cursor-pointer"
          />
        </div>

        {/* Keywords Count Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="ctrl-kw-count" className="text-[12px] font-medium text-ink">
              Keywords Count
            </label>
            <span className="text-[11.5px] font-mono tabular-nums font-semibold text-ink-secondary">
              {keywordCount} (15–50)
            </span>
          </div>
          <input
            id="ctrl-kw-count"
            type="range"
            min={15}
            max={50}
            step={1}
            value={keywordCount}
            onChange={(e) => onKeywordCountChange(Number(e.target.value))}
            className="cosmic-slider w-full cursor-pointer"
          />
        </div>

        {/* Single-word keywords toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={singleWordKeywords}
          onClick={() => onSingleWordKeywordsChange(!singleWordKeywords)}
          className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer"
        >
          <span className="text-[12px] font-medium text-ink">Single-word keywords</span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
              singleWordKeywords ? 'bg-[#1c1c1e] dark:bg-[#f4f4f5]' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
                singleWordKeywords ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>

        {/* Media Type Hint */}
        <div className="space-y-1">
          <label htmlFor="ctrl-media-type" className="block text-[11.5px] font-medium text-ink-secondary">
            Media Type Hint
          </label>
          <select
            id="ctrl-media-type"
            value={assetMode}
            onChange={(e) => onAssetModeChange(e.target.value as AssetMode)}
            className="cosmic-input w-full rounded-xl px-3 py-2 text-xs font-medium text-ink cursor-pointer"
          >
            <option value="photo">Photo / AI Image</option>
            <option value="vector">Vector / Illustration</option>
            <option value="video">Video / Motion Clip</option>
          </select>
        </div>

        {/* Compact Optional Hints */}
        <div className="space-y-2">
          <input
            type="text"
            value={styleHint}
            onChange={(e) => onStyleHintChange(e.target.value)}
            placeholder="Prefix / Style hint (optional)"
            className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink placeholder:text-ink-muted/70"
          />
          <input
            type="text"
            value={bannedKeywords}
            onChange={(e) => onBannedKeywordsChange(e.target.value)}
            placeholder="Negative / Banned words (comma separated)"
            className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink placeholder:text-ink-muted/70"
          />
        </div>

        {/* Auto-AI toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={autoGenerateOnDrop}
          onClick={() => onAutoGenerateOnDropChange(!autoGenerateOnDrop)}
          className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer"
        >
          <span className="text-[12px] font-medium text-ink">Auto-generate on upload</span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
              autoGenerateOnDrop ? 'bg-[#1c1c1e] dark:bg-[#f4f4f5]' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
                autoGenerateOnDrop ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>

        {/* Collapsible More CSV Options (keeps sidebar super light by default!) */}
        <div className="border-t border-line pt-2.5">
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className="w-full flex items-center justify-between text-[11.5px] font-semibold text-ink-secondary hover:text-ink cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              More CSV &amp; Batch Options
            </span>
            {moreOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {moreOpen && (
            <div className="mt-3 space-y-2.5 text-xs">
              <button
                type="button"
                role="switch"
                aria-checked={allMarkedAi}
                disabled={totalCount === 0}
                onClick={() => onToggleAllAi(!allMarkedAi)}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-subtle px-2.5 py-1.5 text-[11.5px] font-medium text-ink disabled:opacity-45 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-accent-text" />
                  Generative AI ({aiCount}/{totalCount})
                </span>
                <span className={allMarkedAi ? 'text-emerald-600 dark:text-emerald-300 font-bold' : 'text-ink-muted'}>
                  {allMarkedAi ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10.5px] text-ink-muted">Export Scope</span>
                  <select
                    value={exportScope}
                    onChange={(e) => onExportScopeChange(e.target.value as ExportScope)}
                    className="cosmic-input w-full rounded-lg px-2 py-1.5 text-[11.5px] text-ink"
                  >
                    <option value="all">All ({totalCount})</option>
                    <option value="selected">Selected ({selectedCount})</option>
                    <option value="ready">Ready ({readyCount})</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10.5px] text-ink-muted">Filename Ext</span>
                  <select
                    value={extensionMode}
                    onChange={(e) => onExtensionModeChange(e.target.value)}
                    className="cosmic-input w-full rounded-lg px-2 py-1.5 text-[11.5px] text-ink"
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

              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
                <label className={`inline-flex items-center gap-1.5 ${!allowAiCol ? 'opacity-50' : 'cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    checked={allowAiCol ? includeAiColumn : false}
                    disabled={!allowAiCol}
                    onChange={(e) => onIncludeAiColumnChange(e.target.checked)}
                    className="accent-accent"
                  />
                  AI Column
                </label>
                <label className={`inline-flex items-center gap-1.5 ${!allowBom ? 'opacity-50' : 'cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    checked={allowBom ? includeBom : false}
                    disabled={!allowBom}
                    onChange={(e) => onIncludeBomChange(e.target.checked)}
                    className="accent-accent"
                  />
                  UTF-8 BOM
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={totalCount === 0}
                  onClick={onOpenBulkEdit}
                  className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover disabled:opacity-45 text-[11px] font-semibold text-ink cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Bulk Edit
                </button>
                <button
                  type="button"
                  disabled={totalCount === 0}
                  onClick={onOpenCsvPreview}
                  className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover disabled:opacity-45 text-[11px] font-semibold text-ink cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  Preview CSV
                </button>
                <button
                  type="button"
                  disabled={totalCount === 0}
                  onClick={onCopyCsv}
                  className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover disabled:opacity-45 text-[11px] font-semibold text-ink cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {csvCopied ? 'Copied!' : 'Copy CSV'}
                </button>
                <button
                  type="button"
                  onClick={onDownloadStandalone}
                  className="inline-flex items-center justify-center gap-1 h-8 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11px] font-semibold text-ink cursor-pointer"
                >
                  <FileCode2 className="w-3 h-3" />
                  Offline HTML
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[10.5px] text-ink-muted">
                {canUndo ? (
                  <button
                    type="button"
                    onClick={onUndo}
                    className="inline-flex items-center gap-1 text-accent-text hover:underline cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    Undo Bulk Edit
                  </button>
                ) : (
                  <span>Saved drafts: {draftCount}</span>
                )}
                {draftCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearDrafts}
                    className="text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
                  >
                    Clear drafts
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
