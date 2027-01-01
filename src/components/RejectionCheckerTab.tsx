import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  Film,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ScanEye,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PLATFORM_ORDER } from '../data/presets';
import {
  extractVideoFramePreview,
  QuotaExceededError,
  runAiRejectionVisualScan,
  type QuotaUpdate,
} from '../services/aiService';
import type { MediaItem, PlatformId } from '../types/metadata';
import { copyTextToClipboard, downloadTextFile } from '../utils/csvExporter';
import { inspectEpsBytes, type EpsInspectionResult } from '../utils/epsInspector';
import { analyzeImageBlobQuality } from '../utils/imageQualityCheck';
import {
  type BatchDuplicateMatch,
  buildRejectionReportCsv,
  buildRiskFixPrompt,
  type CheckerAssetType,
  computeDHashFromRgbaLite,
  DEFAULT_VECTOR_CHECKLIST,
  evaluateRejectionEntry,
  findClosestBatchSimilar,
  getRiskTierLabel,
  normalizeBaseName,
  parseMetadataCsvForChecker,
  PLATFORM_CHECK_RULES,
  type RejectionCheckEntry,
  resolveSimilarContentAssessment,
  RISK_PROMPT_THRESHOLD,
  splitCheckerKeywords,
  VECTOR_CHECKLIST_ITEMS,
  type VectorChecklistState,
} from '../utils/rejectionChecker';

interface RejectionCheckerTabProps {
  sourceItems?: MediaItem[];
  userApiKey?: string;
  onBeforeRun?: () => boolean;
  onOpenApiKeyModal?: () => void;
  onQuotaUpdate?: (q: QuotaUpdate) => void;
  onQuotaExceeded?: (msg: string) => void;
  onRecordActivity?: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'avi', 'mkv']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);

function getFileExt(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

/**
 * Reads natural image dimensions and generates a lightweight <=220px JPEG thumbnail URL,
 * immediately freeing the full-resolution object URL so multi-file queues stay fast & low-RAM.
 */
function readImageMetaAndThumb(
  file: File
): Promise<{ width: number; height: number; previewUrl: string | null }> {
  return new Promise((resolve) => {
    const rawUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || 0;
      const naturalH = img.naturalHeight || 0;
      const maxThumb = 220;
      let w = naturalW;
      let h = naturalH;
      if (w > maxThumb || h > maxThumb) {
        if (w >= h) {
          h = Math.max(1, Math.round((h * maxThumb) / w));
          w = maxThumb;
        } else {
          w = Math.max(1, Math.round((w * maxThumb) / h));
          h = maxThumb;
        }
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(rawUrl);
          resolve({ width: naturalW, height: naturalH, previewUrl: null });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (thumbBlob) => {
            URL.revokeObjectURL(rawUrl);
            if (thumbBlob) {
              resolve({ width: naturalW, height: naturalH, previewUrl: URL.createObjectURL(thumbBlob) });
            } else {
              resolve({ width: naturalW, height: naturalH, previewUrl: null });
            }
          },
          'image/jpeg',
          0.72
        );
      } catch {
        URL.revokeObjectURL(rawUrl);
        resolve({ width: naturalW, height: naturalH, previewUrl: null });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(rawUrl);
      resolve({ width: 0, height: 0, previewUrl: null });
    };
    img.src = rawUrl;
  });
}

/** Reads only a lightweight head+tail slice for large EPS files instead of buffering 40 MB in RAM. */
async function readEpsSampleBytes(file: File): Promise<Uint8Array> {
  const MAX_FULL = 2 * 1024 * 1024;
  if (file.size <= MAX_FULL) {
    return new Uint8Array(await file.arrayBuffer());
  }
  const HEAD_SIZE = 1_536 * 1024;
  const TAIL_SIZE = 256 * 1024;
  const [headBuf, tailBuf] = await Promise.all([
    file.slice(0, HEAD_SIZE).arrayBuffer(),
    file.slice(Math.max(0, file.size - TAIL_SIZE), file.size).arrayBuffer(),
  ]);
  const head = new Uint8Array(headBuf);
  const tail = new Uint8Array(tailBuf);
  const sep = new TextEncoder().encode('\n%__ROY_SLICE__\n');
  const combined = new Uint8Array(head.length + sep.length + tail.length);
  combined.set(head, 0);
  combined.set(sep, head.length);
  combined.set(tail, head.length + sep.length);
  return combined;
}

function formatBytesShort(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Computes a lightweight 64-bit dHash on a 9×8 canvas for same-batch duplicate detection. */
function computeBlobDHash(blob: Blob): Promise<string | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 9;
        canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, 9, 8);
        const rgba = ctx.getImageData(0, 0, 9, 8).data;
        URL.revokeObjectURL(url);
        resolve(computeDHashFromRgbaLite(rgba, 9, 8));
      } catch {
        URL.revokeObjectURL(url);
        resolve(undefined);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

function reEvaluate(entry: RejectionCheckEntry): RejectionCheckEntry {
  return evaluateRejectionEntry({
    id: entry.id,
    filename: entry.filename,
    file: entry.file,
    previewUrl: entry.previewUrl,
    width: entry.width,
    height: entry.height,
    durationSec: entry.durationSec,
    fileSizeBytes: entry.fileSizeBytes,
    format: entry.format,
    mimeType: entry.mimeType,
    title: entry.title,
    keywords: entry.keywords,
    platform: entry.platform,
    assetType: entry.assetType,
    containsGenerativeAI: entry.containsGenerativeAI,
    aiDisclosedConfirmed: entry.aiDisclosedConfirmed,
    vectorChecklist: entry.vectorChecklist,
    epsInspection: entry.epsInspection,
    pixelQuality: entry.pixelQuality,
    dHash: entry.dHash,
    checked: entry.checked,
    aiVisionStatus: entry.aiVisionStatus,
    metadataProvided: entry.metadataProvided,
    aiScan: entry.aiScan,
    aiScanning: entry.aiScanning,
    aiScanError: entry.aiScanError,
  });
}

function isEntryVerifiedSafe(entry: RejectionCheckEntry): boolean {
  if (!entry.checked || entry.riskTier !== 'safe') return false;
  if (entry.assetType === 'vector_pack') return true;
  return entry.aiVisionStatus === 'verified' && (!entry.aiScan?.verdict || entry.aiScan.verdict === 'pass');
}

function riskColorClass(tier: RejectionCheckEntry['riskTier']): string {
  if (tier === 'safe') return 'text-emerald-700 dark:text-emerald-300';
  if (tier === 'review') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
}

interface CheckerEntryCardProps {
  entry: RejectionCheckEntry;
  batchDuplicate: BatchDuplicateMatch | null;
  variation: number;
  copied: boolean;
  metaExpanded: boolean;
  onToggleMeta: (id: string) => void;
  onUpdate: (id: string, patch: Partial<RejectionCheckEntry>) => void;
  onRemove: (id: string) => void;
  onCheckNow: (entry: RejectionCheckEntry, forcePrompt: boolean) => void;
  onCycleVariation: (id: string) => void;
  onCopyPrompt: (id: string, prompt: string) => void;
}

const CheckerEntryCard = memo(function CheckerEntryCard({
  entry,
  batchDuplicate,
  variation,
  copied,
  metaExpanded,
  onToggleMeta,
  onUpdate,
  onRemove,
  onCheckNow,
  onCycleVariation,
  onCopyPrompt,
}: CheckerEntryCardProps) {
  const isChecked = Boolean(entry.checked);
  const isEpsSide = entry.assetType === 'vector_pack';
  const isVideo = entry.assetType === 'video';
  const isEpsParsed = Boolean(entry.epsInspection);
  const verifiedSafe = isEntryVerifiedSafe(entry);
  const partialNoAi =
    isChecked && !isEpsSide && entry.aiVisionStatus !== 'verified' && entry.riskScore < 50;
  const kwCount = splitCheckerKeywords(entry.keywords).length;
  const rule = PLATFORM_CHECK_RULES[entry.platform];
  const isHighRisk = entry.riskTier === 'high' || entry.aiScan?.verdict === 'likely_reject';

  const TierIcon = !isChecked ? Clock : verifiedSafe ? CheckCircle2 : isHighRisk ? ShieldAlert : AlertTriangle;

  const showFixPrompt =
    isChecked && (entry.riskScore >= RISK_PROMPT_THRESHOLD || entry.aiScan?.verdict === 'likely_reject');
  const fixPrompt = showFixPrompt ? buildRiskFixPrompt(entry, variation) : null;
  const similarRisk = isChecked && !isEpsSide ? resolveSimilarContentAssessment(entry, batchDuplicate) : null;

  return (
    <article className="surface-card rounded-xl p-3.5 space-y-2.5">
      {/* Compact Header Row */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="relative w-14 h-12 rounded-lg overflow-hidden border border-line bg-surface-subtle shrink-0 flex items-center justify-center">
            {entry.previewUrl ? (
              <img
                src={entry.previewUrl}
                alt={entry.filename}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : isEpsSide ? (
              <FileCode2 className="w-5 h-5 text-ink-secondary" aria-hidden="true" />
            ) : isVideo ? (
              <Film className="w-5 h-5 text-ink-secondary" aria-hidden="true" />
            ) : (
              <span className="text-[10px] font-semibold text-ink-muted uppercase">
                {entry.format || 'FILE'}
              </span>
            )}
            {isVideo && entry.previewUrl && entry.durationSec ? (
              <span className="absolute bottom-0.5 right-0.5 rounded bg-ink/80 text-surface px-1 py-0.5 text-[9px] font-semibold leading-none tabular-nums">
                {entry.durationSec.toFixed(0)}s
              </span>
            ) : null}
          </div>

          <div className="min-w-0 space-y-0.5">
            <h3 className="text-xs font-semibold text-ink truncate" title={entry.filename}>
              {entry.filename}
            </h3>

            <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-ink-muted tabular-nums">
              {entry.epsInspection?.boundingBox ? (
                <span>
                  {Math.round(entry.epsInspection.boundingBox.width)}×
                  {Math.round(entry.epsInspection.boundingBox.height)} pt
                </span>
              ) : entry.width > 0 && entry.height > 0 ? (
                <span>
                  {entry.width}×{entry.height}
                </span>
              ) : (
                <span>{isEpsSide ? 'EPS' : 'No dims'}</span>
              )}
              {isVideo && entry.durationSec ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{entry.durationSec.toFixed(1)}s</span>
                </>
              ) : !isEpsSide && entry.megapixels > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{entry.megapixels.toFixed(1)} MP</span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span>{formatBytesShort(entry.fileSizeBytes)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {!isChecked ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-line bg-surface-subtle text-[10.5px] font-medium text-ink-secondary">
                  <Clock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  চেক বাকি
                </span>
              ) : partialNoAi ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  আংশিক চেক ({entry.riskScore}%)
                </span>
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10.5px] font-semibold ${
                      verifiedSafe
                        ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                        : isHighRisk
                          ? 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <TierIcon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    {verifiedSafe ? 'Safe' : isHighRisk ? 'High Risk' : 'Review'}
                  </span>
                  <span className={`text-[10.5px] font-semibold tabular-nums ${riskColorClass(entry.riskTier)}`}>
                    {entry.riskScore}%
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onRemove(entry.id)}
          aria-label={`Remove ${entry.filename}`}
          className="p-1 rounded-md border border-line hover:bg-rose-50 dark:hover:bg-rose-950/40 text-ink-muted hover:text-rose-600 transition-colors cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Compact Action Row: Check Now + Toggle Title/Tags */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={entry.aiScanning}
          onClick={() => onCheckNow(entry, false)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
            !isChecked
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'border border-line bg-surface hover:bg-surface-subtle text-ink'
          }`}
        >
          {entry.aiScanning ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              <span>{isEpsSide ? 'চেক হচ্ছে...' : 'AI চেক হচ্ছে...'}</span>
            </>
          ) : !isChecked ? (
            <>
              <Play className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>চেক নাও</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>পুনরায় চেক</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleMeta(entry.id)}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer"
        >
          <span>{entry.metadataProvided ? `টাইটেল/ট্যাগ (${kwCount})` : 'টাইটেল/ট্যাগ'}</span>
          {metaExpanded ? (
            <ChevronUp className="w-3 h-3" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible Title / Keywords / Platform Editor */}
      {metaExpanded && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-line">
          <label className="sm:col-span-6 space-y-0.5">
            <span className="text-[10px] text-ink-muted">Platform</span>
            <select
              value={entry.platform}
              onChange={(e) => onUpdate(entry.id, { platform: e.target.value as PlatformId })}
              className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-[11px] text-ink"
            >
              {PLATFORM_ORDER.map((pid) => (
                <option key={pid} value={pid}>
                  {PLATFORM_CHECK_RULES[pid].label}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-6 flex flex-wrap items-end gap-x-3 gap-y-1 pb-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={entry.containsGenerativeAI}
                onChange={(e) =>
                  onUpdate(entry.id, {
                    containsGenerativeAI: e.target.checked,
                    aiDisclosedConfirmed: e.target.checked ? entry.aiDisclosedConfirmed : false,
                  })
                }
                className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
              />
              <span>AI</span>
            </label>
            {entry.containsGenerativeAI && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={entry.aiDisclosedConfirmed}
                  onChange={(e) => onUpdate(entry.id, { aiDisclosedConfirmed: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
                />
                <span>Disclosed</span>
              </label>
            )}
          </div>

          <label className="sm:col-span-12 space-y-0.5">
            <div className="flex items-center justify-between text-[10px] text-ink-muted">
              <span>Title</span>
              <span className="tabular-nums">
                {entry.title.trim().length}/{rule.titleMaxChars}
              </span>
            </div>
            <input
              type="text"
              value={entry.title}
              onChange={(e) => onUpdate(entry.id, { title: e.target.value })}
              placeholder="Write or paste Title..."
              className="w-full h-8 rounded-lg border border-line bg-surface px-2.5 text-[11px] text-ink"
            />
          </label>

          <label className="sm:col-span-12 space-y-0.5">
            <div className="flex items-center justify-between text-[10px] text-ink-muted">
              <span>Keywords / Tags</span>
              <span className="tabular-nums">
                {kwCount}/{rule.maxKeywords}
              </span>
            </div>
            <textarea
              rows={2}
              value={entry.keywords}
              onChange={(e) => onUpdate(entry.id, { keywords: e.target.value })}
              placeholder="keyword1, keyword2, ..."
              className="w-full rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] text-ink"
            />
          </label>
        </div>
      )}

      {/* Results — Shown ONLY after clicking Check Now */}
      {isChecked && (
        <div className="space-y-2 pt-2 border-t border-line">
          {/* Compact EPS Specs Line */}
          {entry.epsInspection && (
            <div className="rounded-lg bg-surface-subtle/60 border border-line px-2.5 py-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] tabular-nums">
              <span className={entry.epsInspection.illustratorVersion && entry.epsInspection.illustratorVersion > 10.9 ? 'text-rose-700 dark:text-rose-300 font-semibold' : 'text-ink-secondary'}>
                Ver:{' '}
                {entry.epsInspection.illustratorVersion !== null
                  ? `AI ${entry.epsInspection.illustratorVersion}`
                  : entry.epsInspection.isValidEps
                    ? 'EPS'
                    : 'Invalid'}
              </span>
              <span className={entry.epsInspection.colorSpace === 'CMYK' ? 'text-amber-700 dark:text-amber-300 font-semibold' : 'text-ink-secondary'}>
                {entry.epsInspection.colorSpace}
              </span>
              <span className={entry.epsInspection.embeddedRasterCount > 0 ? 'text-rose-700 dark:text-rose-300 font-semibold' : 'text-ink-secondary'}>
                Rasters: {entry.epsInspection.embeddedRasterCount}
              </span>
              <span className={entry.epsInspection.liveFontNames.length > 0 || entry.epsInspection.liveTextOperatorCount > 0 ? 'text-rose-700 dark:text-rose-300 font-semibold' : 'text-ink-secondary'}>
                Fonts: {entry.epsInspection.liveFontNames.length || entry.epsInspection.liveTextOperatorCount}
              </span>
              <span className={entry.epsInspection.transparencyEffectHits.length > 0 ? 'text-amber-700 dark:text-amber-300 font-semibold' : 'text-ink-secondary'}>
                Effects: {entry.epsInspection.transparencyEffectHits.length}
              </span>
            </div>
          )}

          {/* Compact Pixel Quality Line */}
          {entry.pixelQuality && !isEpsParsed && (
            <div className="rounded-lg bg-surface-subtle/60 border border-line px-2.5 py-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] tabular-nums text-ink-secondary">
              <span>
                Sharp:{' '}
                <strong className={entry.pixelQuality.sharpnessScore < 42 ? 'text-rose-700 dark:text-rose-300' : 'text-ink'}>
                  {Math.round(entry.pixelQuality.sharpnessScore)}
                </strong>
              </span>
              <span>
                Contrast: <strong className="text-ink">{entry.pixelQuality.contrastStd.toFixed(0)}</strong>
              </span>
              <span>
                Clip W/B: <strong className="text-ink">{entry.pixelQuality.blownHighlightsPct}%/{entry.pixelQuality.crushedShadowsPct}%</strong>
              </span>
            </div>
          )}

          {/* AI Moderator Note */}
          {entry.aiScan && (
            <div className="rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-1.5 text-[11px] space-y-0.5">
              <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                <span className="inline-flex items-center gap-1">
                  <ScanEye className="w-3 h-3" aria-hidden="true" />
                  AI Review ({entry.aiScan.verdict || entry.aiScan.artifactRisk})
                </span>
                <span className="text-[10px] tabular-nums text-ink-muted">{entry.aiScan.scoreAdjustment}%</span>
              </div>
              <p className="text-ink-secondary leading-snug">{entry.aiScan.summary}</p>
            </div>
          )}

          {/* Stock-site Similar Content Rejection Likelihood */}
          {similarRisk && (
            <div
              className={`rounded-lg border px-2.5 py-2 text-[10.5px] space-y-1.5 ${
                similarRisk.likelihood === 'high'
                  ? 'border-rose-300/80 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30'
                  : similarRisk.likelihood === 'medium'
                    ? 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">সিমিলার আসার সম্ভাবনা</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                      similarRisk.likelihood === 'high'
                        ? 'bg-rose-600 text-white'
                        : similarRisk.likelihood === 'medium'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {similarRisk.likelihood === 'high'
                      ? 'বেশি'
                      : similarRisk.likelihood === 'medium'
                        ? 'মাঝারি'
                        : 'কম'}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      similarRisk.likelihood === 'high'
                        ? 'text-rose-700 dark:text-rose-300'
                        : similarRisk.likelihood === 'medium'
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {similarRisk.percent}%
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    similarRisk.likelihood === 'high'
                      ? 'bg-rose-500'
                      : similarRisk.likelihood === 'medium'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${similarRisk.percent}%` }}
                />
              </div>
              {similarRisk.batchDuplicate && (
                <p className="font-semibold text-rose-700 dark:text-rose-300 leading-snug">
                  একই ব্যাচে মিল: &ldquo;{similarRisk.batchDuplicate.filename}&rdquo; ({similarRisk.batchDuplicate.matchPercent}% সাদৃশ্য)
                </p>
              )}
              {similarRisk.reason && (
                <p className="text-ink-secondary leading-snug">{similarRisk.reason}</p>
              )}
              {similarRisk.tip && (
                <p className="text-ink-muted leading-snug">
                  <strong className="text-ink">পরামর্শ:</strong> {similarRisk.tip}
                </p>
              )}
            </div>
          )}

          {entry.aiScanError && (
            <p className="rounded-lg border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[10.5px] text-amber-900 dark:text-amber-200">
              AI স্ক্যান হয়নি (আংশিক চেক): {entry.aiScanError}
            </p>
          )}

          {/* Flagged Issues */}
          {entry.issues.length > 0 ? (
            <ul className="space-y-1">
              {entry.issues.map((issue) => (
                <li
                  key={issue.id}
                  className="rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-1.5 text-[10.5px] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        issue.severity === 'high'
                          ? 'text-rose-700 dark:text-rose-300'
                          : issue.severity === 'medium'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-ink-secondary'
                      }`}
                    >
                      {issue.title}
                    </span>
                    <span className="text-[9.5px] uppercase text-ink-muted shrink-0">
                      {issue.severity}
                    </span>
                  </div>
                  <p className="text-ink-muted leading-snug">{issue.fix}</p>
                </li>
              ))}
            </ul>
          ) : verifiedSafe ? (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 px-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isEpsParsed ? 'EPS পরিষ্কার — সাবমিটের উপযোগী।' : 'AI ও পিক্সেল চেক সম্পন্ন — বড় কোনো রিস্ক নেই।'}
              </span>
            </p>
          ) : null}

          {/* Reference-Based Unique Passing Prompt (50%+ or likely_reject) */}
          {fixPrompt && (
            <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/75 dark:bg-amber-950/30 p-2.5 space-y-2">
              <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                নতুন পাশ-যোগ্য প্রম্পট ({fixPrompt.source === 'ai' ? 'AI Reference' : 'Auto Fix'})
              </p>

              <textarea
                readOnly
                rows={3}
                value={fixPrompt.prompt}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-amber-200 dark:border-amber-800/60 bg-surface px-2.5 py-1.5 text-[11px] text-ink leading-relaxed resize-none"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {!isEpsParsed && (entry.file || entry.previewUrl) && (
                  <button
                    type="button"
                    disabled={entry.aiScanning}
                    onClick={() => onCheckNow(entry, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-ink text-surface hover:opacity-90 disabled:opacity-50 text-[10.5px] font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>রেফারেন্স প্রম্পট</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onCycleVariation(entry.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300/80 dark:border-amber-700/70 bg-surface hover:bg-surface-subtle text-[10.5px] font-medium text-ink cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>ভিন্ন</span>
                </button>

                <button
                  type="button"
                  onClick={() => onCopyPrompt(entry.id, fixPrompt.prompt)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold cursor-pointer ml-auto"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
});

export function RejectionCheckerTab({
  sourceItems = [],
  userApiKey,
  onBeforeRun,
  onQuotaUpdate,
  onQuotaExceeded,
  onRecordActivity,
  onToast,
}: RejectionCheckerTabProps) {
  const [entries, setEntries] = useState<RejectionCheckEntry[]>([]);
  const [defaultPlatform, setDefaultPlatform] = useState<PlatformId>('adobe');
  const [defaultContainsAI, setDefaultContainsAI] = useState(false);
  const [defaultAiDisclosed, setDefaultAiDisclosed] = useState(false);
  const [globalVectorChecklist, setGlobalVectorChecklist] = useState<VectorChecklistState>({
    ...DEFAULT_VECTOR_CHECKLIST,
  });

  const [isDraggingEps, setIsDraggingEps] = useState(false);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [filterTier, setFilterTier] = useState<'all' | 'pending' | 'high' | 'review' | 'safe'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualType, setManualType] = useState<CheckerAssetType>('photo_ai');
  const [batchCheckingSide, setBatchCheckingSide] = useState<'eps' | 'media' | null>(null);
  const [csvMatchNotice, setCsvMatchNotice] = useState<string | null>(null);
  const [promptVariations, setPromptVariations] = useState<Record<string, number>>({});
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [expandedMetaIds, setExpandedMetaIds] = useState<Record<string, boolean>>({});

  // Manual entry fields
  const [manualFilename, setManualFilename] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualKeywords, setManualKeywords] = useState('');
  const [manualWidth, setManualWidth] = useState('4000');
  const [manualHeight, setManualHeight] = useState('2667');
  const [manualDuration, setManualDuration] = useState('10');

  const epsInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const ownedUrlsRef = useRef<Map<string, string>>(new Map());
  const videoFrameBlobsRef = useRef<Record<string, Blob>>({});

  const revokeEntryUrl = useCallback((id: string) => {
    const url = ownedUrlsRef.current.get(id);
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      ownedUrlsRef.current.delete(id);
    }
    delete videoFrameBlobsRef.current[id];
  }, []);

  useEffect(() => {
    const map = ownedUrlsRef.current;
    return () => {
      map.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      map.clear();
    };
  }, []);

  const updateEntry = useCallback((id: string, patch: Partial<RejectionCheckEntry>) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === id ? reEvaluate({ ...item, ...patch }) : item))
    );
  }, []);

  const toggleMeta = useCallback((id: string) => {
    setExpandedMetaIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const cycleVariation = useCallback((id: string) => {
    setPromptVariations((prev) => ({ ...prev, [id]: ((prev[id] || 0) + 1) % 4 }));
  }, []);

  const parseUploadedFiles = useCallback(
    async (fileList: FileList | File[], side: 'eps' | 'media' | 'csv') => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const csvFiles = files.filter((f) => getFileExt(f.name) === 'csv');
      const assetFiles = files.filter((f) => getFileExt(f.name) !== 'csv');

      let parsedCsvRows: ReturnType<typeof parseMetadataCsvForChecker> = [];
      for (const cf of csvFiles) {
        parsedCsvRows = parsedCsvRows.concat(parseMetadataCsvForChecker(await cf.text()));
      }

      const newEntries: RejectionCheckEntry[] = [];
      const autoExpand: Record<string, boolean> = {};

      for (const file of assetFiles) {
        const ext = getFileExt(file.name);
        const isEps = ext === 'eps';
        const isVideo = VIDEO_EXTS.has(ext) || file.type.startsWith('video/');
        const isImg = IMAGE_EXTS.has(ext) || file.type.startsWith('image/');
        const id = `rc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        let width = 0;
        let height = 0;
        let durationSec: number | undefined;
        let previewUrl: string | null = null;
        let assetType: CheckerAssetType;

        if (isEps) {
          assetType = 'vector_pack';
        } else if (isVideo) {
          assetType = 'video';
          const videoMeta = await extractVideoFramePreview(file);
          width = videoMeta.width || 0;
          height = videoMeta.height || 0;
          durationSec = videoMeta.durationSec > 0 ? videoMeta.durationSec : undefined;
          previewUrl = videoMeta.previewUrl;
          if (previewUrl) ownedUrlsRef.current.set(id, previewUrl);
          if (videoMeta.frameBlob) videoFrameBlobsRef.current[id] = videoMeta.frameBlob;
        } else if (isImg) {
          assetType = side === 'eps' ? 'vector_pack' : 'photo_ai';
          const meta = await readImageMetaAndThumb(file);
          width = meta.width;
          height = meta.height;
          previewUrl = meta.previewUrl;
          if (previewUrl) ownedUrlsRef.current.set(id, previewUrl);
        } else {
          assetType = side === 'eps' ? 'vector_pack' : 'photo_ai';
        }

        const base = normalizeBaseName(file.name);
        const match = parsedCsvRows.find(
          (r) => r.filename.toLowerCase() === file.name.toLowerCase() || normalizeBaseName(r.filename) === base
        );
        if (match?.title || match?.keywords) autoExpand[id] = true;

        newEntries.push(
          evaluateRejectionEntry({
            id,
            filename: file.name,
            file,
            previewUrl,
            width,
            height,
            durationSec,
            fileSizeBytes: file.size,
            format: ext || file.type,
            mimeType: file.type,
            title: match?.title || '',
            keywords: match?.keywords || '',
            platform: match?.platform || defaultPlatform,
            assetType,
            containsGenerativeAI: assetType === 'vector_pack' ? false : defaultContainsAI,
            aiDisclosedConfirmed: assetType === 'vector_pack' ? false : defaultAiDisclosed,
            vectorChecklist: { ...globalVectorChecklist },
            checked: false,
            aiVisionStatus: 'skipped',
          })
        );
      }

      if (Object.keys(autoExpand).length > 0) {
        setExpandedMetaIds((prev) => ({ ...prev, ...autoExpand }));
      }

      if (newEntries.length > 0 && parsedCsvRows.length > 0) {
        setEntries((prev) => {
          const updatedPrev = prev.map((existing) => {
            const base = normalizeBaseName(existing.filename);
            const match = parsedCsvRows.find(
              (r) =>
                r.filename.toLowerCase() === existing.filename.toLowerCase() ||
                normalizeBaseName(r.filename) === base
            );
            if (!match) return existing;
            return reEvaluate({
              ...existing,
              title: match.title || existing.title,
              keywords: match.keywords || existing.keywords,
              platform: match.platform || existing.platform,
            });
          });
          return [...newEntries, ...updatedPrev];
        });
        setCsvMatchNotice(`${newEntries.length}টি ফাইল ও CSV যুক্ত হয়েছে।`);
        onToast(`${newEntries.length}টি ফাইল যুক্ত হয়েছে — "চেক নাও" চাপুন।`, 'info');
      } else if (newEntries.length > 0) {
        setEntries((prev) => [...newEntries, ...prev]);
        onToast(`${newEntries.length}টি ফাইল যোগ হয়েছে — "চেক নাও" চাপুন।`, 'info');
      } else if (parsedCsvRows.length > 0) {
        let matched = 0;
        setEntries((prev) =>
          prev.map((existing) => {
            const base = normalizeBaseName(existing.filename);
            const match = parsedCsvRows.find(
              (r) =>
                r.filename.toLowerCase() === existing.filename.toLowerCase() ||
                normalizeBaseName(r.filename) === base
            );
            if (!match) return existing;
            matched += 1;
            return reEvaluate({
              ...existing,
              title: match.title || existing.title,
              keywords: match.keywords || existing.keywords,
              platform: match.platform || existing.platform,
            });
          })
        );
        if (matched > 0) {
          setCsvMatchNotice(`${matched}টি ফাইলের CSV ম্যাচ হয়েছে।`);
          onToast(`CSV থেকে ${matched}টি ফাইলের টাইটেল ও ট্যাগ যুক্ত হয়েছে।`, 'success');
        } else {
          const orphanRows: RejectionCheckEntry[] = parsedCsvRows.map((row, idx) => {
            const rowExt = getFileExt(row.filename);
            const rowType: CheckerAssetType =
              rowExt === 'eps' || rowExt === 'ai' || rowExt === 'svg'
                ? 'vector_pack'
                : VIDEO_EXTS.has(rowExt)
                  ? 'video'
                  : 'photo_ai';
            return evaluateRejectionEntry({
              id: `rc-csv-${Date.now()}-${idx}`,
              filename: row.filename || `csv_row_${idx + 1}.jpg`,
              file: null,
              previewUrl: null,
              width: 0,
              height: 0,
              fileSizeBytes: 0,
              format: rowExt || 'csv',
              mimeType: '',
              title: row.title,
              keywords: row.keywords,
              platform: row.platform || defaultPlatform,
              assetType: rowType,
              containsGenerativeAI: rowType === 'vector_pack' ? false : defaultContainsAI,
              aiDisclosedConfirmed: rowType === 'vector_pack' ? false : defaultAiDisclosed,
              vectorChecklist: { ...globalVectorChecklist },
              checked: false,
              aiVisionStatus: 'skipped',
            });
          });
          setEntries((prev) => [...orphanRows, ...prev]);
          setCsvMatchNotice(`${orphanRows.length}টি CSV রো যুক্ত হয়েছে।`);
        }
      }
    },
    [defaultAiDisclosed, defaultContainsAI, defaultPlatform, globalVectorChecklist, onToast]
  );

  const handleImportFromWorkspace = async () => {
    const candidates = sourceItems.filter(
      (i) =>
        i.format === 'JPG' ||
        i.format === 'PNG' ||
        i.format === 'EPS' ||
        i.format === 'VIDEO' ||
        i.isVector ||
        i.isVideo ||
        i.sourceFile?.type?.startsWith('image/') ||
        i.sourceFile?.type?.startsWith('video/')
    );
    if (candidates.length === 0) {
      onToast('01. Tab-এ কোনো ফাইল নেই।', 'info');
      return;
    }

    const existingNames = new Set(entries.map((e) => e.filename.toLowerCase()));
    const toImport = candidates.filter((i) => !existingNames.has(i.filename.toLowerCase()));
    if (toImport.length === 0) {
      onToast('সব ফাইল আগেই লোড আছে।', 'info');
      return;
    }

    const imported: RejectionCheckEntry[] = [];
    for (const i of toImport) {
      const id = `rc-ws-${i.id}`;
      const isEps = i.format === 'EPS' || getFileExt(i.filename) === 'eps';
      const isVideo = Boolean(i.isVideo) || i.format === 'VIDEO' || VIDEO_EXTS.has(getFileExt(i.filename));
      let width = i.width || 0;
      let height = i.height || 0;
      let durationSec = i.durationSec;
      let previewUrl = i.previewUrl || null;

      if (isVideo && i.sourceFile instanceof File && (!width || !height || !durationSec)) {
        const videoMeta = await extractVideoFramePreview(i.sourceFile);
        width = width || videoMeta.width || 0;
        height = height || videoMeta.height || 0;
        durationSec = durationSec || (videoMeta.durationSec > 0 ? videoMeta.durationSec : undefined);
        if (!previewUrl && videoMeta.previewUrl) {
          previewUrl = videoMeta.previewUrl;
          ownedUrlsRef.current.set(id, previewUrl);
        }
        if (videoMeta.frameBlob) videoFrameBlobsRef.current[id] = videoMeta.frameBlob;
      }

      const assetType: CheckerAssetType = isEps ? 'vector_pack' : isVideo ? 'video' : 'photo_ai';
      imported.push(
        evaluateRejectionEntry({
          id,
          filename: i.filename,
          file: i.sourceFile instanceof File ? i.sourceFile : null,
          previewUrl,
          width,
          height,
          durationSec,
          fileSizeBytes: i.fileSize || 0,
          format: i.format.toLowerCase(),
          mimeType:
            i.sourceFile?.type ||
            (i.format === 'PNG' ? 'image/png' : i.format === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
          title: i.title || '',
          keywords: i.keywords || '',
          platform: defaultPlatform,
          assetType,
          containsGenerativeAI: assetType === 'vector_pack' ? false : i.generativeAi || defaultContainsAI,
          aiDisclosedConfirmed: assetType === 'vector_pack' ? false : defaultAiDisclosed,
          vectorChecklist: { ...globalVectorChecklist },
          checked: false,
          aiVisionStatus: 'skipped',
        })
      );
    }

    setEntries((prev) => [...imported, ...prev]);
    onToast(`01. Tab থেকে ${imported.length}টি ফাইল আনা হয়েছে — "চেক নাও" চাপুন।`, 'info');
  };

  const handleAddManualEntry = () => {
    const cleanName =
      manualFilename.trim() ||
      (manualType === 'vector_pack'
        ? `vector_${entries.length + 1}.eps`
        : manualType === 'video'
          ? `clip_${entries.length + 1}.mp4`
          : `photo_${entries.length + 1}.jpg`);
    const newItem = evaluateRejectionEntry({
      id: `rc-manual-${Date.now()}`,
      filename: cleanName,
      file: null,
      previewUrl: null,
      width: Number(manualWidth) || 0,
      height: Number(manualHeight) || 0,
      durationSec: manualType === 'video' ? Number(manualDuration) || undefined : undefined,
      fileSizeBytes: 0,
      format: getFileExt(cleanName) || (manualType === 'video' ? 'mp4' : 'jpg'),
      mimeType: '',
      title: manualTitle,
      keywords: manualKeywords,
      platform: defaultPlatform,
      assetType: manualType,
      containsGenerativeAI: manualType === 'vector_pack' ? false : defaultContainsAI,
      aiDisclosedConfirmed: manualType === 'vector_pack' ? false : defaultAiDisclosed,
      vectorChecklist: { ...globalVectorChecklist },
      checked: false,
      aiVisionStatus: 'skipped',
    });
    setEntries((prev) => [newItem, ...prev]);
    setManualFilename('');
    setManualTitle('');
    setManualKeywords('');
    setManualOpen(false);
    onToast('ম্যানুয়াল এন্ট্রি যুক্ত হয়েছে।', 'info');
  };

  const getVisualBlobForEntry = async (entry: RejectionCheckEntry): Promise<Blob | null> => {
    if (entry.assetType === 'video') {
      const cached = videoFrameBlobsRef.current[entry.id];
      if (cached) return cached;
    }
    if (entry.file) return entry.file;
    if (entry.previewUrl) {
      const res = await fetch(entry.previewUrl);
      return await res.blob();
    }
    return null;
  };

  const handleCheckEntryNow = useCallback(
    async (entry: RejectionCheckEntry, forcePrompt = false) => {
      const isEpsFile = getFileExt(entry.filename) === 'eps';

      if (isEpsFile) {
        updateEntry(entry.id, { aiScanning: true, aiScanError: null });
        let epsInspection: EpsInspectionResult | null = entry.epsInspection ?? null;
        let width = entry.width;
        let height = entry.height;
        if (entry.file) {
          try {
            const sample = await readEpsSampleBytes(entry.file);
            epsInspection = inspectEpsBytes(sample, entry.file.size);
            if (epsInspection.boundingBox) {
              width = Math.max(0, Math.round(epsInspection.boundingBox.width));
              height = Math.max(0, Math.round(epsInspection.boundingBox.height));
            }
          } catch {
            epsInspection = inspectEpsBytes(new Uint8Array(0), entry.file.size);
          }
        }
        const updated = reEvaluate({
          ...entry,
          epsInspection,
          width,
          height,
          checked: true,
          aiScanning: false,
          aiVisionStatus: 'skipped',
        });
        setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
        onRecordActivity?.();
        onToast(
          updated.issues.length > 0
            ? `${entry.filename}: ${updated.issues.length}টি সমস্যা পাওয়া গেছে।`
            : `${entry.filename}: EPS পরিষ্কার!`,
          updated.issues.length > 0 ? 'info' : 'success'
        );
        return;
      }

      updateEntry(entry.id, { aiScanning: true, aiScanError: null });
      let blob: Blob | null = null;
      try {
        blob = await getVisualBlobForEntry(entry);
      } catch {
        blob = null;
      }

      const [pixelQuality, dHash] = blob
        ? await Promise.all([
            analyzeImageBlobQuality(blob),
            entry.dHash ? Promise.resolve(entry.dHash) : computeBlobDHash(blob),
          ])
        : [entry.pixelQuality ?? null, entry.dHash];

      if (blob) {
        if (onBeforeRun && !onBeforeRun()) {
          updateEntry(entry.id, { aiScanning: false });
          return 'quota' as const;
        }
        try {
          const { scan, quota } = await runAiRejectionVisualScan({
            imageBlob: blob,
            title: entry.title,
            keywords: entry.keywords,
            platform: entry.platform,
            assetType: entry.assetType,
            containsGenerativeAI: entry.containsGenerativeAI,
            forcePrompt,
            userApiKey,
          });
          if (quota) onQuotaUpdate?.(quota);
          else onRecordActivity?.();
          setPromptVariations((prev) => ({ ...prev, [entry.id]: 0 }));
          const updated = reEvaluate({
            ...entry,
            pixelQuality,
            dHash,
            aiScan: scan,
            aiScanning: false,
            aiScanError: null,
            aiVisionStatus: 'verified',
            checked: true,
          });
          setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
          onToast(
            forcePrompt
              ? `${entry.filename}: নতুন রেফারেন্স প্রম্পট তৈরি হয়েছে!`
              : `${entry.filename}: চেক সম্পন্ন (${updated.riskScore}% — ${getRiskTierLabel(updated.riskTier)})`,
            forcePrompt || updated.riskTier === 'safe' ? 'success' : updated.riskTier === 'high' ? 'error' : 'info'
          );
          return 'ok' as const;
        } catch (err) {
          if (err instanceof QuotaExceededError) {
            updateEntry(entry.id, { aiScanning: false, aiScanError: err.message });
            onQuotaExceeded?.(err.message);
            return 'quota' as const;
          }
          const msg = err instanceof Error ? err.message : 'AI স্ক্যান ব্যর্থ হয়েছে।';
          const updated = reEvaluate({
            ...entry,
            pixelQuality,
            dHash,
            aiScanning: false,
            aiScanError: msg,
            aiVisionStatus: 'failed',
            checked: true,
          });
          setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
          onToast(`${entry.filename}: আংশিক চেক (${msg})`, 'error');
          return 'error' as const;
        }
      }

      const updated = reEvaluate({
        ...entry,
        pixelQuality,
        dHash,
        aiScanning: false,
        aiVisionStatus: 'skipped',
        checked: true,
      });
      setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
      onRecordActivity?.();
      onToast(`${entry.filename}: টেকনিক্যাল চেক সম্পন্ন।`, 'info');
      return 'ok' as const;
    },
    [onBeforeRun, onQuotaExceeded, onQuotaUpdate, onRecordActivity, onToast, updateEntry, userApiKey]
  );

  const handleBatchCheckSide = async (side: 'eps' | 'media') => {
    const targets = entries.filter((e) =>
      side === 'eps' ? e.assetType === 'vector_pack' : e.assetType !== 'vector_pack'
    );
    const pendingFirst = targets.filter((e) => !e.checked && !e.aiScanning);
    const queue = pendingFirst.length > 0 ? pendingFirst : targets.filter((e) => !e.aiScanning);
    if (queue.length === 0) return;

    setBatchCheckingSide(side);
    for (const item of queue.slice(0, 12)) {
      const outcome = await handleCheckEntryNow(item, false);
      if (outcome === 'quota') break;
    }
    setBatchCheckingSide(null);
  };

  const handleApplyVectorChecklistToAll = (nextChecklist: VectorChecklistState) => {
    setGlobalVectorChecklist(nextChecklist);
    setEntries((prev) =>
      prev.map((item) =>
        item.assetType === 'vector_pack'
          ? reEvaluate({ ...item, vectorChecklist: { ...nextChecklist } })
          : item
      )
    );
  };

  const handleApplyDefaultsToAll = () => {
    setEntries((prev) =>
      prev.map((item) =>
        reEvaluate({
          ...item,
          platform: defaultPlatform,
          containsGenerativeAI: item.assetType === 'vector_pack' ? item.containsGenerativeAI : defaultContainsAI,
          aiDisclosedConfirmed: item.assetType === 'vector_pack' ? item.aiDisclosedConfirmed : defaultAiDisclosed,
        })
      )
    );
    onToast('ডিফল্ট সেটিংস সব ফাইলে অ্যাপ্লাই হয়েছে।', 'success');
  };

  const handleRemoveEntry = useCallback(
    (id: string) => {
      revokeEntryUrl(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
    },
    [revokeEntryUrl]
  );

  const handleClearAll = () => {
    ownedUrlsRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    });
    ownedUrlsRef.current.clear();
    videoFrameBlobsRef.current = {};
    setEntries([]);
    setCsvMatchNotice(null);
    setPromptVariations({});
    setExpandedMetaIds({});
  };

  const handleExportReportCsv = () => {
    if (entries.length === 0) return;
    const csv = '\uFEFF' + buildRejectionReportCsv(entries);
    downloadTextFile(
      csv,
      `rejection-audit-report-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    onToast(`${entries.length}টি ফাইলের CSV রিপোর্ট ডাউনলোড হয়েছে।`, 'success');
  };

  const handleCopyPrompt = useCallback(
    async (entryId: string, promptText: string) => {
      const ok = await copyTextToClipboard(promptText);
      if (ok) {
        setCopiedPromptId(entryId);
        onToast('প্রম্পট কপি হয়েছে!', 'success');
        window.setTimeout(() => {
          setCopiedPromptId((cur) => (cur === entryId ? null : cur));
        }, 1600);
      } else {
        onToast('কপি করা যায়নি।', 'error');
      }
    },
    [onToast]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let safe = 0;
    let review = 0;
    let high = 0;
    let epsCount = 0;
    let mediaCount = 0;
    let epsPending = 0;
    let mediaPending = 0;
    for (const e of entries) {
      if (e.assetType === 'vector_pack') {
        epsCount += 1;
        if (!e.checked) epsPending += 1;
      } else {
        mediaCount += 1;
        if (!e.checked) mediaPending += 1;
      }
      if (!e.checked) pending += 1;
      else if (isEntryVerifiedSafe(e)) safe += 1;
      else if (e.riskTier === 'high' || e.aiScan?.verdict === 'likely_reject') high += 1;
      else review += 1;
    }
    return { total: entries.length, pending, safe, review, high, epsCount, mediaCount, epsPending, mediaPending };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterTier === 'pending' && e.checked) return false;
      if (filterTier === 'safe' && !isEntryVerifiedSafe(e)) return false;
      if (filterTier === 'high' && (!e.checked || (e.riskTier !== 'high' && e.aiScan?.verdict !== 'likely_reject'))) return false;
      if (filterTier === 'review' && (!e.checked || isEntryVerifiedSafe(e) || e.riskTier === 'high' || e.aiScan?.verdict === 'likely_reject')) return false;
      if (!q) return true;
      return (
        e.filename.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.issues.some((i) => i.title.toLowerCase().includes(q))
      );
    });
  }, [entries, filterTier, searchQuery]);

  const epsEntries = useMemo(() => filteredEntries.filter((e) => e.assetType === 'vector_pack'), [filteredEntries]);
  const mediaEntries = useMemo(() => filteredEntries.filter((e) => e.assetType !== 'vector_pack'), [filteredEntries]);
  const batchDuplicateMap = useMemo(() => {
    const map: Record<string, BatchDuplicateMatch | null> = {};
    for (const e of entries) {
      map[e.id] = e.assetType === 'vector_pack' || !e.dHash ? null : findClosestBatchSimilar(e, entries);
    }
    return map;
  }, [entries]);
  const checkedVectorCount = Object.values(globalVectorChecklist).filter(Boolean).length;

  return (
    <div className="space-y-3.5">
      {/* Compact Header & Controls */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-ink">
              Rejection Checker
            </h1>
            <p className="text-[11.5px] text-ink-muted">
              ফাইল আপলোড করে <strong className="text-ink">“চেক নাও”</strong> চাপুন — EPS কোড অথবা ইমেজ + টাইটেল + ট্যাগ যাচাই করে ভুল থাকলে নতুন প্রম্পট দেবে।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Target Platform"
              value={defaultPlatform}
              onChange={(e) => setDefaultPlatform(e.target.value as PlatformId)}
              className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
            >
              {PLATFORM_ORDER.map((pid) => (
                <option key={pid} value={pid}>
                  {PLATFORM_CHECK_RULES[pid].label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={defaultContainsAI}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setDefaultContainsAI(checked);
                  if (!checked) setDefaultAiDisclosed(false);
                }}
                className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
              />
              <span>AI</span>
            </label>

            {defaultContainsAI && (
              <label className="inline-flex items-center gap-1 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={defaultAiDisclosed}
                  onChange={(e) => setDefaultAiDisclosed(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
                />
                <span>Disclosed</span>
              </label>
            )}

            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleApplyDefaultsToAll}
                className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink cursor-pointer"
              >
                Apply All
              </button>
            )}

            <button
              type="button"
              disabled={entries.length === 0}
              onClick={handleExportReportCsv}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11.5px] font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Lightweight Inline Metrics + Filter Row */}
        {entries.length > 0 && (
          <div className="pt-2.5 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg border border-line bg-surface-subtle w-fit">
              {(
                [
                  { id: 'all', label: `All ${counts.total}` },
                  { id: 'pending', label: `Pending ${counts.pending}` },
                  { id: 'high', label: `High ${counts.high}` },
                  { id: 'review', label: `Review ${counts.review}` },
                  { id: 'safe', label: `Safe ${counts.safe}` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTier(tab.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium tabular-nums cursor-pointer ${
                    filterTier === tab.id ? 'bg-surface text-ink font-semibold shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search..."
                  className="h-8 pl-7 pr-2.5 rounded-lg border border-line bg-surface text-xs text-ink w-full sm:w-44"
                />
              </div>
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] text-ink-muted hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2-SIDE SPLIT: EPS (LEFT) | JPG/JPEG/PNG/VIDEO (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* LEFT: EPS INSPECTOR */}
        <section className="space-y-3 min-w-0">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingEps(true);
            }}
            onDragLeave={() => setIsDraggingEps(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingEps(false);
              if (e.dataTransfer.files?.length) void parseUploadedFiles(e.dataTransfer.files, 'eps');
            }}
            className={`surface-card rounded-2xl p-4 space-y-2.5 transition-colors ${
              isDraggingEps ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-bold text-ink">EPS Inspector ({counts.epsCount})</h2>
              </div>
              {counts.epsCount > 0 && (
                <button
                  type="button"
                  disabled={batchCheckingSide !== null}
                  onClick={() => void handleBatchCheckSide('eps')}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {batchCheckingSide === 'eps' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{counts.epsPending > 0 ? `সব চেক (${counts.epsPending})` : 'Re-Check'}</span>
                </button>
              )}
            </div>

            <input
              ref={epsInputRef}
              type="file"
              accept=".eps,.csv"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void parseUploadedFiles(e.target.files, 'eps');
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => epsInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-ink text-surface text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload .EPS</span>
            </button>

            <button
              type="button"
              onClick={() => setChecklistOpen((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] text-ink-muted hover:text-ink pt-1 border-t border-line cursor-pointer"
            >
              <span className="inline-flex items-center gap-1">
                <ClipboardCheck className="w-3 h-3" aria-hidden="true" />
                Vector Checklist ({checkedVectorCount}/4)
              </span>
              {checklistOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {checklistOpen && (
              <div className="space-y-1">
                {VECTOR_CHECKLIST_ITEMS.map((item) => (
                  <label key={item.key} className="flex items-start gap-2 cursor-pointer text-[11px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={globalVectorChecklist[item.key]}
                      onChange={(e) =>
                        handleApplyVectorChecklistToAll({
                          ...globalVectorChecklist,
                          [item.key]: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-emerald-600 shrink-0"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {epsEntries.length > 0 ? (
            <div className="space-y-2.5">
              {epsEntries.map((entry) => (
                <CheckerEntryCard
                  key={entry.id}
                  entry={entry}
                  batchDuplicate={batchDuplicateMap[entry.id] ?? null}
                  variation={promptVariations[entry.id] || 0}
                  copied={copiedPromptId === entry.id}
                  metaExpanded={Boolean(expandedMetaIds[entry.id])}
                  onToggleMeta={toggleMeta}
                  onUpdate={updateEntry}
                  onRemove={handleRemoveEntry}
                  onCheckNow={(e, force) => void handleCheckEntryNow(e, force)}
                  onCycleVariation={cycleVariation}
                  onCopyPrompt={(id, p) => void handleCopyPrompt(id, p)}
                />
              ))}
            </div>
          ) : (
            <div className="surface-card rounded-2xl p-6 text-center text-[11.5px] text-ink-muted">
              EPS ফাইল ড্রপ করে <strong className="text-ink">“চেক নাও”</strong> চাপুন।
            </div>
          )}
        </section>

        {/* RIGHT: JPG / JPEG / PNG / VIDEO */}
        <section className="space-y-3 min-w-0">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingMedia(true);
            }}
            onDragLeave={() => setIsDraggingMedia(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingMedia(false);
              if (e.dataTransfer.files?.length) void parseUploadedFiles(e.dataTransfer.files, 'media');
            }}
            className={`surface-card rounded-2xl p-4 space-y-2.5 transition-colors ${
              isDraggingMedia ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-bold text-ink">
                  JPG / PNG / VIDEO ({counts.mediaCount})
                </h2>
              </div>
              {counts.mediaCount > 0 && (
                <button
                  type="button"
                  disabled={batchCheckingSide !== null}
                  onClick={() => void handleBatchCheckSide('media')}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {batchCheckingSide === 'media' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{counts.mediaPending > 0 ? `সব চেক (${counts.mediaPending})` : 'Re-Check'}</span>
                </button>
              )}
            </div>

            <input
              ref={mediaInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.mp4,.mov,.webm,image/jpeg,image/png,video/mp4,video/quicktime,video/webm,.csv"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void parseUploadedFiles(e.target.files, 'media');
                e.target.value = '';
              }}
            />
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void parseUploadedFiles(e.target.files, 'csv');
                e.target.value = '';
              }}
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-ink text-surface text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload Image / Video</span>
              </button>

              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>

              {sourceItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleImportFromWorkspace()}
                  className="inline-flex items-center h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink cursor-pointer"
                >
                  01. Tab ({sourceItems.length})
                </button>
              )}

              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manual</span>
              </button>
            </div>

            {csvMatchNotice && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">{csvMatchNotice}</p>
            )}
          </div>

          {manualOpen && (
            <div className="surface-card rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink">Manual Entry</h3>
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  aria-label="Close"
                  className="p-1 rounded hover:bg-surface-subtle text-ink-muted cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value as CheckerAssetType)}
                  className="sm:col-span-4 h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                >
                  <option value="photo_ai">JPG / PNG</option>
                  <option value="video">Video</option>
                  <option value="vector_pack">EPS</option>
                </select>
                <input
                  type="text"
                  value={manualFilename}
                  onChange={(e) => setManualFilename(e.target.value)}
                  placeholder="filename.jpg"
                  className="sm:col-span-4 h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                />
                <div className="sm:col-span-4 grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={manualWidth}
                    onChange={(e) => setManualWidth(e.target.value)}
                    placeholder="W"
                    className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                  />
                  <input
                    type="number"
                    value={manualHeight}
                    onChange={(e) => setManualHeight(e.target.value)}
                    placeholder="H"
                    className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                  />
                </div>
                {manualType === 'video' && (
                  <input
                    type="number"
                    value={manualDuration}
                    onChange={(e) => setManualDuration(e.target.value)}
                    placeholder="Duration (s)"
                    className="sm:col-span-4 h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                  />
                )}
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Title..."
                  className="sm:col-span-12 h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                />
                <textarea
                  rows={2}
                  value={manualKeywords}
                  onChange={(e) => setManualKeywords(e.target.value)}
                  placeholder="keywords..."
                  className="sm:col-span-12 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="px-3 py-1 rounded-lg border border-line text-xs text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddManualEntry}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          {mediaEntries.length > 0 ? (
            <div className="space-y-2.5">
              {mediaEntries.map((entry) => (
                <CheckerEntryCard
                  key={entry.id}
                  entry={entry}
                  batchDuplicate={batchDuplicateMap[entry.id] ?? null}
                  variation={promptVariations[entry.id] || 0}
                  copied={copiedPromptId === entry.id}
                  metaExpanded={Boolean(expandedMetaIds[entry.id])}
                  onToggleMeta={toggleMeta}
                  onUpdate={updateEntry}
                  onRemove={handleRemoveEntry}
                  onCheckNow={(e, force) => void handleCheckEntryNow(e, force)}
                  onCycleVariation={cycleVariation}
                  onCopyPrompt={(id, p) => void handleCopyPrompt(id, p)}
                />
              ))}
            </div>
          ) : (
            <div className="surface-card rounded-2xl p-6 text-center text-[11.5px] text-ink-muted space-y-1">
              <ShieldCheck className="w-5 h-5 text-ink-muted mx-auto" aria-hidden="true" />
              <p>ইমেজ বা ভিডিও ড্রপ করে <strong className="text-ink">“চেক নাও”</strong> চাপুন।</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
