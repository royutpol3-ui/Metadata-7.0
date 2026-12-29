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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  buildRejectionReportCsv,
  buildRiskFixPrompt,
  type CheckerAssetType,
  DEFAULT_VECTOR_CHECKLIST,
  evaluateRejectionEntry,
  getRiskTierLabel,
  normalizeBaseName,
  parseMetadataCsvForChecker,
  PLATFORM_CHECK_RULES,
  type RejectionCheckEntry,
  RISK_PROMPT_THRESHOLD,
  splitCheckerKeywords,
  VECTOR_CHECKLIST_ITEMS,
  type VectorChecklistState,
} from '../utils/rejectionChecker';

interface RejectionCheckerTabProps {
  sourceItems?: MediaItem[];
  userApiKey?: string;
  onOpenApiKeyModal?: () => void;
  onQuotaUpdate?: (q: QuotaUpdate) => void;
  onQuotaExceeded?: (msg: string) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'avi', 'mkv']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);

function getFileExt(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

function readImageDimensions(file: File): Promise<{ width: number; height: number; previewUrl: string }> {
  return new Promise((resolve) => {
    const previewUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 0,
        height: img.naturalHeight || 0,
        previewUrl,
      });
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0, previewUrl });
    };
    img.src = previewUrl;
  });
}

function formatBytesShort(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function riskBadgeStyles(tier: RejectionCheckEntry['riskTier']): {
  wrap: string;
  text: string;
  score: string;
  label: string;
} {
  if (tier === 'safe') {
    return {
      wrap: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800/60',
      text: 'text-emerald-700 dark:text-emerald-300',
      score: 'text-emerald-700 dark:text-emerald-300',
      label: getRiskTierLabel(tier),
    };
  }
  if (tier === 'review') {
    return {
      wrap: 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800/60',
      text: 'text-amber-800 dark:text-amber-300',
      score: 'text-amber-700 dark:text-amber-300',
      label: getRiskTierLabel(tier),
    };
  }
  return {
    wrap: 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800/60',
    text: 'text-rose-700 dark:text-rose-300',
    score: 'text-rose-700 dark:text-rose-300',
    label: getRiskTierLabel(tier),
  };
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
    checked: entry.checked,
    aiVisionStatus: entry.aiVisionStatus,
    metadataProvided: entry.metadataProvided,
    aiScan: entry.aiScan,
    aiScanning: entry.aiScanning,
    aiScanError: entry.aiScanError,
  });
}

function isEntryVerifiedSafe(entry: RejectionCheckEntry): boolean {
  if (!entry.checked) return false;
  if (entry.riskTier !== 'safe') return false;
  if (entry.assetType === 'vector_pack') return true;
  if (entry.aiVisionStatus !== 'verified') return false;
  if (entry.aiScan?.verdict && entry.aiScan.verdict !== 'pass') return false;
  return true;
}

export function RejectionCheckerTab({
  sourceItems = [],
  userApiKey,
  onQuotaUpdate,
  onQuotaExceeded,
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
  const [expandedEpsMeta, setExpandedEpsMeta] = useState<Record<string, boolean>>({});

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
  const createdUrlsRef = useRef<string[]>([]);
  const videoFrameBlobsRef = useRef<Record<string, Blob>>({});

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const updateEntry = useCallback((id: string, patch: Partial<RejectionCheckEntry>) => {
    setEntries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return reEvaluate({ ...item, ...patch });
      })
    );
  }, []);

  /**
   * Upload ONLY queues files in "Pending Check (চেক বাকি)" state — NO premature fake "Safe 0%" verdict!
   */
  const parseUploadedFiles = useCallback(
    async (fileList: FileList | File[], side: 'eps' | 'media' | 'csv') => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const csvFiles = files.filter((f) => getFileExt(f.name) === 'csv');
      const assetFiles = files.filter((f) => getFileExt(f.name) !== 'csv');

      let parsedCsvRows: ReturnType<typeof parseMetadataCsvForChecker> = [];
      for (const cf of csvFiles) {
        const text = await cf.text();
        parsedCsvRows = parsedCsvRows.concat(parseMetadataCsvForChecker(text));
      }

      const newEntries: RejectionCheckEntry[] = [];
      for (const file of assetFiles) {
        const ext = getFileExt(file.name);
        const isEps = ext === 'eps';
        const isVideo = VIDEO_EXTS.has(ext) || file.type.startsWith('video/');
        const isImg = IMAGE_EXTS.has(ext) || file.type.startsWith('image/');
        const id = `rc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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
          if (previewUrl) createdUrlsRef.current.push(previewUrl);
          if (videoMeta.frameBlob) {
            videoFrameBlobsRef.current[id] = videoMeta.frameBlob;
          }
        } else if (isImg) {
          assetType = side === 'eps' ? 'vector_pack' : 'photo_ai';
          const dims = await readImageDimensions(file);
          width = dims.width;
          height = dims.height;
          previewUrl = dims.previewUrl;
          if (previewUrl) createdUrlsRef.current.push(previewUrl);
        } else {
          assetType = side === 'eps' ? 'vector_pack' : 'photo_ai';
        }

        const base = normalizeBaseName(file.name);
        const match = parsedCsvRows.find(
          (r) =>
            r.filename.toLowerCase() === file.name.toLowerCase() ||
            normalizeBaseName(r.filename) === base
        );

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
        setCsvMatchNotice(`${newEntries.length}টি ফাইল ও CSV যুক্ত হয়েছে। এখন "চেক নাও" বাটনে ক্লিক করুন।`);
        onToast(`${newEntries.length}টি ফাইল যুক্ত হয়েছে — চেক করতে "চেক নাও" চাপুন।`, 'info');
      } else if (newEntries.length > 0) {
        setEntries((prev) => [...newEntries, ...prev]);
        onToast(
          `${newEntries.length}টি ফাইল আপলোড হয়েছে। টাইটেল/ট্যাগ দিয়ে "চেক নাও" বাটনে ক্লিক করুন।`,
          'info'
        );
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
          setCsvMatchNotice(`${matched}টি ফাইলের সাথে CSV ম্যাচ হয়েছে। এখন "চেক নাও" বাটনে ক্লিক করুন।`);
          onToast(`CSV থেকে ${matched}টি ফাইলের টাইটেল ও ট্যাগ বসানো হয়েছে।`, 'success');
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
          onToast(`${orphanRows.length}টি CSV রো যুক্ত হয়েছে — "চেক নাও" চাপুন।`, 'info');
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
      onToast('01. Tab-এ এখনো কোনো JPG/PNG/EPS/VIDEO ফাইল নেই।', 'info');
      return;
    }

    const existingNames = new Set(entries.map((e) => e.filename.toLowerCase()));
    const toImport = candidates.filter((i) => !existingNames.has(i.filename.toLowerCase()));
    if (toImport.length === 0) {
      onToast('সব ফাইল আগেই চেকারে লোড করা আছে।', 'info');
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
          createdUrlsRef.current.push(previewUrl);
        }
        if (videoMeta.frameBlob) {
          videoFrameBlobsRef.current[id] = videoMeta.frameBlob;
        }
      }

      const assetType: CheckerAssetType = isEps
        ? 'vector_pack'
        : isVideo
          ? 'video'
          : 'photo_ai';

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
    onToast(`01. Tab থেকে ${imported.length}টি ফাইল আনা হয়েছে — এখন "চেক নাও" চাপুন।`, 'info');
  };

  const handleAddManualEntry = () => {
    const cleanName =
      manualFilename.trim() ||
      (manualType === 'vector_pack'
        ? `vector_pack_${entries.length + 1}.eps`
        : manualType === 'video'
          ? `stock_clip_${entries.length + 1}.mp4`
          : `photo_entry_${entries.length + 1}.jpg`);
    const w = Number(manualWidth) || 0;
    const h = Number(manualHeight) || 0;
    const dur = manualType === 'video' ? Number(manualDuration) || 0 : undefined;

    const newItem = evaluateRejectionEntry({
      id: `rc-manual-${Date.now()}`,
      filename: cleanName,
      file: null,
      previewUrl: null,
      width: w,
      height: h,
      durationSec: dur && dur > 0 ? dur : undefined,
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
    onToast('ম্যানুয়াল এন্ট্রি যুক্ত হয়েছে — চেক করতে "চেক নাও" চাপুন।', 'info');
  };

  const getVisualBlobForEntry = async (entry: RejectionCheckEntry): Promise<Blob | null> => {
    if (entry.assetType === 'video') {
      const cached = videoFrameBlobsRef.current[entry.id];
      if (cached) return cached;
      if (entry.previewUrl) {
        const res = await fetch(entry.previewUrl);
        return await res.blob();
      }
      return null;
    }
    if (entry.file) return entry.file;
    if (entry.previewUrl) {
      const res = await fetch(entry.previewUrl);
      return await res.blob();
    }
    return null;
  };

  /**
   * CORE ACTION: Runs the full honest check ONLY when user clicks "চেক নাও (Check Now)"!
   * - EPS: Deep byte-level EPS inspection + Title/Keywords/Trademark audit
   * - Image/Video: Technical check + Real pixel blur/exposure analysis + REAL Gemini Vision review of Image + Title + Keywords!
   */
  const handleCheckEntryNow = async (entry: RejectionCheckEntry, forcePrompt = false) => {
    const isEpsFile = getFileExt(entry.filename) === 'eps' || entry.assetType === 'vector_pack';

    if (isEpsFile && getFileExt(entry.filename) === 'eps') {
      updateEntry(entry.id, { aiScanning: true, aiScanError: null });
      let epsInspection: EpsInspectionResult | null = entry.epsInspection ?? null;
      let width = entry.width;
      let height = entry.height;
      if (entry.file) {
        try {
          const buf = await entry.file.arrayBuffer();
          epsInspection = inspectEpsBytes(new Uint8Array(buf), entry.file.size);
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
      if (updated.issues.length > 0) {
        onToast(`${entry.filename}: EPS এ ${updated.issues.length}টি সমস্যা পাওয়া গেছে।`, 'info');
      } else {
        onToast(`${entry.filename}: EPS স্ট্রাকচার পরিষ্কার পাওয়া গেছে!`, 'success');
      }
      return;
    }

    // Image / Video / Vector Preview Banner
    updateEntry(entry.id, { aiScanning: true, aiScanError: null });

    let blob: Blob | null = null;
    try {
      blob = await getVisualBlobForEntry(entry);
    } catch {
      blob = null;
    }

    // Step 1: Real local pixel quality analysis (blur/sharpness, exposure clipping, contrast)
    const pixelQuality = blob ? await analyzeImageBlobQuality(blob) : entry.pixelQuality ?? null;

    // Step 2: Real Gemini Vision review of ACTUAL Image + Title + Keywords
    if (blob) {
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
        setPromptVariations((prev) => ({ ...prev, [entry.id]: 0 }));
        const updated = reEvaluate({
          ...entry,
          pixelQuality,
          aiScan: scan,
          aiScanning: false,
          aiScanError: null,
          aiVisionStatus: 'verified',
          checked: true,
        });
        setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
        if (forcePrompt) {
          onToast(`${entry.filename} এর রেফারেন্সে নতুন পাশ-যোগ্য প্রম্পট তৈরি হয়েছে!`, 'success');
        } else if (updated.riskScore >= 50 || scan.verdict === 'likely_reject') {
          onToast(`${entry.filename}: রিস্ক ${updated.riskScore}% — নিচে নতুন প্রম্পট দেওয়া হয়েছে।`, 'error');
        } else if (updated.riskScore > 25 || scan.verdict === 'borderline') {
          onToast(`${entry.filename}: সতর্কতা পাওয়া গেছে (${updated.riskScore}%)।`, 'info');
        } else {
          onToast(`${entry.filename}: AI ভিজ্যুয়াল ও মেটাডেটা চেক সম্পন্ন — Safe!`, 'success');
        }
        return;
      } catch (err) {
        if (err instanceof QuotaExceededError) {
          onQuotaExceeded?.(err.message);
        }
        const msg = err instanceof Error ? err.message : 'AI ভিজ্যুয়াল স্ক্যান ব্যর্থ হয়েছে।';
        const updated = reEvaluate({
          ...entry,
          pixelQuality,
          aiScanning: false,
          aiScanError: msg,
          aiVisionStatus: 'failed',
          checked: true,
        });
        setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
        onToast(`${entry.filename}: AI ভিজ্যুয়াল স্ক্যান হয়নি (${msg})`, 'error');
        return;
      }
    }

    // No image preview available (e.g. manual or CSV-only row)
    const updated = reEvaluate({
      ...entry,
      pixelQuality,
      aiScanning: false,
      aiVisionStatus: 'skipped',
      checked: true,
    });
    setEntries((prev) => prev.map((it) => (it.id === entry.id ? updated : it)));
    onToast(`${entry.filename}: টেকনিক্যাল ও মেটাডেটা চেক সম্পন্ন।`, 'info');
  };

  const handleBatchCheckSide = async (side: 'eps' | 'media') => {
    const targets = entries.filter((e) =>
      side === 'eps' ? e.assetType === 'vector_pack' : e.assetType !== 'vector_pack'
    );
    const pendingFirst = targets.filter((e) => !e.checked && !e.aiScanning);
    const queue = pendingFirst.length > 0 ? pendingFirst : targets.filter((e) => !e.aiScanning);
    if (queue.length === 0) {
      onToast('চেক করার মতো কোনো ফাইল নেই।', 'info');
      return;
    }

    setBatchCheckingSide(side);
    for (const item of queue.slice(0, 12)) {
      await handleCheckEntryNow(item, false);
    }
    setBatchCheckingSide(null);
  };

  const handleApplyVectorChecklistToAll = (nextChecklist: VectorChecklistState) => {
    setGlobalVectorChecklist(nextChecklist);
    setEntries((prev) =>
      prev.map((item) => {
        if (item.assetType !== 'vector_pack') return item;
        return reEvaluate({ ...item, vectorChecklist: { ...nextChecklist } });
      })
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
    onToast('সব ফাইলে ডিফল্ট প্ল্যাটফর্ম ও AI সেটিংস অ্যাপ্লাই হয়েছে।', 'success');
  };

  const handleRemoveEntry = (id: string) => {
    delete videoFrameBlobsRef.current[id];
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    videoFrameBlobsRef.current = {};
    setEntries([]);
    setCsvMatchNotice(null);
    setPromptVariations({});
  };

  const handleExportReportCsv = () => {
    if (entries.length === 0) {
      onToast('রিপোর্ট এক্সপোর্ট করার আগে অন্তত ১টি ফাইল যোগ করুন।', 'info');
      return;
    }
    const csv = '\uFEFF' + buildRejectionReportCsv(entries);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `rejection-audit-report-${dateTag}.csv`, 'text/csv;charset=utf-8');
    onToast(`${entries.length}টি ফাইলের অডিট রিপোর্ট (CSV) ডাউনলোড হয়েছে।`, 'success');
  };

  const handleCopyPrompt = async (entryId: string, promptText: string) => {
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      setCopiedPromptId(entryId);
      onToast('নতুন প্রম্পট কপি হয়েছে! ইমেজ জেনারেটরে পেস্ট করুন।', 'success');
      window.setTimeout(() => {
        setCopiedPromptId((cur) => (cur === entryId ? null : cur));
      }, 1800);
    } else {
      onToast('কপি করা যায়নি, সিলেক্ট করে কপি করুন।', 'error');
    }
  };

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

      if (!e.checked) {
        pending += 1;
      } else if (isEntryVerifiedSafe(e)) {
        safe += 1;
      } else if (e.riskTier === 'high' || e.aiScan?.verdict === 'likely_reject') {
        high += 1;
      } else {
        review += 1;
      }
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
        e.keywords.toLowerCase().includes(q) ||
        e.issues.some((i) => i.title.toLowerCase().includes(q) || i.detail.toLowerCase().includes(q))
      );
    });
  }, [entries, filterTier, searchQuery]);

  const epsEntries = useMemo(
    () => filteredEntries.filter((e) => e.assetType === 'vector_pack'),
    [filteredEntries]
  );
  const mediaEntries = useMemo(
    () => filteredEntries.filter((e) => e.assetType !== 'vector_pack'),
    [filteredEntries]
  );

  const checkedVectorCount = Object.values(globalVectorChecklist).filter(Boolean).length;

  const renderEpsSpecs = (eps: EpsInspectionResult) => {
    const verLabel =
      eps.illustratorVersion !== null
        ? `AI v${eps.illustratorVersion}${eps.illustratorVersion <= 10.9 ? ' (EPS 10)' : ' (New!)'}`
        : eps.isValidEps
          ? 'Valid EPS'
          : 'Invalid';
    const bboxLabel = eps.boundingBox
      ? `${Math.round(eps.boundingBox.width)}×${Math.round(eps.boundingBox.height)} pt`
      : 'Missing';

    const stats: Array<{ label: string; value: string; warn?: boolean }> = [
      {
        label: 'Header / Ver',
        value: verLabel,
        warn: !eps.isValidEps || (eps.illustratorVersion !== null && eps.illustratorVersion > 10.9),
      },
      {
        label: 'Artboard',
        value: bboxLabel,
        warn: !eps.boundingBox || eps.boundingBox.width <= 0 || eps.boundingBox.height <= 0,
      },
      { label: 'Color Mode', value: eps.colorSpace, warn: eps.colorSpace === 'CMYK' },
      { label: 'Rasters', value: String(eps.embeddedRasterCount), warn: eps.embeddedRasterCount > 0 },
      {
        label: 'Live Fonts',
        value: String(eps.liveFontNames.length || eps.liveTextOperatorCount),
        warn: eps.liveFontNames.length > 0 || eps.liveTextOperatorCount > 0,
      },
      { label: 'Effects', value: String(eps.transparencyEffectHits.length), warn: eps.transparencyEffectHits.length > 0 },
    ];

    return (
      <div className="rounded-xl border border-line bg-surface-subtle/50 p-2.5 space-y-1.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <p className="text-[10px] text-ink-muted">{s.label}</p>
              <p
                className={`text-[11.5px] font-semibold truncate tabular-nums ${
                  s.warn ? 'text-rose-700 dark:text-rose-300' : 'text-ink'
                }`}
              >
                {s.value}
              </p>
            </div>
          ))}
        </div>
        {eps.isDosBinaryEps && (
          <p className="text-[10.5px] text-ink-muted">
            DOS Binary EPS প্রিভিউ হেডার বাদ দিয়ে শুধু আসল ভেক্টর PostScript অংশ স্ক্যান করা হয়েছে।
          </p>
        )}
      </div>
    );
  };

  const renderEntryCard = (entry: RejectionCheckEntry) => {
    const isChecked = Boolean(entry.checked);
    const isEpsSide = entry.assetType === 'vector_pack';
    const isVideo = entry.assetType === 'video';
    const isEpsParsed = Boolean(entry.epsInspection);
    const verifiedSafe = isEntryVerifiedSafe(entry);
    const partialNoAi =
      isChecked && !isEpsSide && entry.aiVisionStatus !== 'verified' && entry.riskScore < 50;
    const badge = riskBadgeStyles(entry.riskTier);
    const kwCount = splitCheckerKeywords(entry.keywords).length;
    const rule = PLATFORM_CHECK_RULES[entry.platform];
    const TierIcon = !isChecked
      ? Clock
      : verifiedSafe
        ? CheckCircle2
        : entry.riskTier === 'high' || entry.aiScan?.verdict === 'likely_reject'
          ? ShieldAlert
          : AlertTriangle;

    const variation = promptVariations[entry.id] || 0;
    const showFixPrompt =
      isChecked &&
      (entry.riskScore >= RISK_PROMPT_THRESHOLD || entry.aiScan?.verdict === 'likely_reject');
    const fixPrompt = showFixPrompt ? buildRiskFixPrompt(entry, variation) : null;
    const showEpsMetaFields = Boolean(expandedEpsMeta[entry.id]) || Boolean(entry.metadataProvided);

    return (
      <article key={entry.id} className="surface-card rounded-2xl p-4 space-y-3">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="relative w-16 h-14 rounded-lg overflow-hidden border border-line bg-surface-subtle shrink-0 flex items-center justify-center">
              {entry.previewUrl ? (
                <img
                  src={entry.previewUrl}
                  alt={entry.filename}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : isEpsSide ? (
                <FileCode2 className="w-6 h-6 text-ink-secondary" aria-hidden="true" />
              ) : isVideo ? (
                <Film className="w-6 h-6 text-ink-secondary" aria-hidden="true" />
              ) : (
                <span className="text-[10px] font-semibold text-ink-muted uppercase">
                  {entry.format || 'FILE'}
                </span>
              )}
              {isVideo && entry.previewUrl && (
                <span className="absolute bottom-0.5 right-0.5 rounded bg-ink/80 text-surface px-1 py-0.5 text-[9px] font-semibold leading-none tabular-nums">
                  {entry.durationSec ? `${entry.durationSec.toFixed(0)}s` : 'VID'}
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <h3
                className="text-xs sm:text-[13px] font-semibold text-ink truncate"
                title={entry.filename}
              >
                {entry.filename}
              </h3>

              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted tabular-nums">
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
                  <span>{isEpsSide ? 'EPS File' : 'No dims'}</span>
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

              {/* Status Badge — Honest Pending vs Partial vs Verified */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {!isChecked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-line bg-surface-subtle text-[11px] font-medium text-ink-secondary">
                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>চেক বাকি (Pending)</span>
                  </span>
                ) : partialNoAi ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>আংশিক চেক (AI স্ক্যান বাকি)</span>
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      Tech Risk: <strong>{entry.riskScore}%</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        verifiedSafe
                          ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                          : entry.riskTier === 'high' || entry.aiScan?.verdict === 'likely_reject'
                            ? 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <TierIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        {verifiedSafe
                          ? 'Safe to Submit'
                          : entry.riskTier === 'high' || entry.aiScan?.verdict === 'likely_reject'
                            ? 'High Rejection Risk'
                            : 'Review Needed'}
                      </span>
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      Risk: <strong className={badge.score}>{entry.riskScore}%</strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleRemoveEntry(entry.id)}
            aria-label={`Remove ${entry.filename}`}
            className="p-1.5 rounded-lg border border-line hover:bg-rose-50 dark:hover:bg-rose-950/40 text-ink-muted hover:text-rose-600 transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Title & Keywords Inputs (Directly visible for Media so user can enter BEFORE clicking Check Now!) */}
        {!isEpsSide || showEpsMetaFields ? (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-line">
            <label className="sm:col-span-6 space-y-1">
              <span className="text-[10.5px] text-ink-muted">Platform</span>
              <select
                value={entry.platform}
                onChange={(e) => updateEntry(entry.id, { platform: e.target.value as PlatformId })}
                className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-[11.5px] text-ink"
              >
                {PLATFORM_ORDER.map((pid) => (
                  <option key={pid} value={pid}>
                    {PLATFORM_CHECK_RULES[pid].label}
                  </option>
                ))}
              </select>
            </label>

            <div className="sm:col-span-6 flex flex-wrap items-end gap-x-3 gap-y-1.5 pb-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={entry.containsGenerativeAI}
                  onChange={(e) =>
                    updateEntry(entry.id, {
                      containsGenerativeAI: e.target.checked,
                      aiDisclosedConfirmed: e.target.checked ? entry.aiDisclosedConfirmed : false,
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
                />
                <span>Generative AI</span>
              </label>
              {entry.containsGenerativeAI && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={entry.aiDisclosedConfirmed}
                    onChange={(e) =>
                      updateEntry(entry.id, { aiDisclosedConfirmed: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-line accent-emerald-600"
                  />
                  <span>Disclosed</span>
                </label>
              )}
            </div>

            <label className="sm:col-span-12 space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
                <span>Title (চেক করার আগে দিন)</span>
                <span className="tabular-nums">
                  {entry.title.trim().length}/{rule.titleMaxChars} chars
                </span>
              </div>
              <input
                type="text"
                value={entry.title}
                onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
                placeholder="Write or paste your stock Title..."
                className="w-full h-8 rounded-lg border border-line bg-surface px-2.5 text-[11.5px] text-ink"
              />
            </label>

            <label className="sm:col-span-12 space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
                <span>Keywords / Tags (কমা দিয়ে দিন)</span>
                <span className="tabular-nums">
                  {kwCount}/{rule.maxKeywords}
                </span>
              </div>
              <textarea
                rows={2}
                value={entry.keywords}
                onChange={(e) => updateEntry(entry.id, { keywords: e.target.value })}
                placeholder="keyword1, keyword2, keyword3..."
                className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-ink"
              />
            </label>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>EPS টাইটেল ও কিওয়ার্ডও চেক করতে চান?</span>
            <button
              type="button"
              onClick={() =>
                setExpandedEpsMeta((prev) => ({ ...prev, [entry.id]: true }))
              }
              className="text-ink font-medium underline underline-offset-2 cursor-pointer"
            >
              টাইটেল/ট্যাগ যোগ করুন
            </button>
          </div>
        )}

        {/* Prominent "চেক নাও (Check Now)" Button */}
        <button
          type="button"
          disabled={entry.aiScanning}
          onClick={() => void handleCheckEntryNow(entry, false)}
          className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
            !isChecked
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'border border-line bg-surface hover:bg-surface-subtle text-ink'
          }`}
        >
          {entry.aiScanning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>
                {isEpsSide ? 'EPS ফাইল গভীরভাবে চেক হচ্ছে...' : 'ইমেজ, টাইটেল ও ট্যাগ চেক হচ্ছে...'}
              </span>
            </>
          ) : !isChecked ? (
            <>
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>চেক নাও (Check Now)</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>পুনরায় চেক নাও (Re-Check)</span>
            </>
          )}
        </button>

        {/* Results Section (ONLY shown AFTER user clicks Check Now!) */}
        {isChecked && (
          <div className="space-y-2.5 pt-2 border-t border-line">
            {/* Real EPS Specs */}
            {entry.epsInspection && renderEpsSpecs(entry.epsInspection)}

            {/* Local Pixel Quality Readout (for images/video frames) */}
            {entry.pixelQuality && !isEpsParsed && (
              <div className="rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-2 grid grid-cols-3 gap-2 text-[10.5px] tabular-nums">
                <div>
                  <span className="text-ink-muted block">Sharpness</span>
                  <strong
                    className={
                      entry.pixelQuality.sharpnessScore < 42
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-ink'
                    }
                  >
                    {Math.round(entry.pixelQuality.sharpnessScore)}
                  </strong>
                </div>
                <div>
                  <span className="text-ink-muted block">Contrast</span>
                  <strong className="text-ink">{entry.pixelQuality.contrastStd.toFixed(1)}</strong>
                </div>
                <div>
                  <span className="text-ink-muted block">Clipped W/B</span>
                  <strong
                    className={
                      entry.pixelQuality.blownHighlightsPct > 28 ||
                      entry.pixelQuality.crushedShadowsPct > 35
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-ink'
                    }
                  >
                    {entry.pixelQuality.blownHighlightsPct}% / {entry.pixelQuality.crushedShadowsPct}%
                  </strong>
                </div>
              </div>
            )}

            {/* Honest AI Vision Summary */}
            {entry.aiScan && (
              <div
                className={`rounded-lg border px-2.5 py-2 text-[11.5px] space-y-1 ${
                  entry.aiScan.verdict === 'likely_reject'
                    ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30'
                    : entry.aiScan.verdict === 'borderline'
                      ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                  <span className="inline-flex items-center gap-1">
                    <ScanEye className="w-3.5 h-3.5" aria-hidden="true" />
                    AI Moderator Review
                  </span>
                  <span className="text-[10px] uppercase tracking-wide tabular-nums">
                    {entry.aiScan.verdict || entry.aiScan.artifactRisk} · AI {entry.aiScan.scoreAdjustment}%
                  </span>
                </div>
                <p className="text-ink-secondary leading-relaxed">{entry.aiScan.summary}</p>
              </div>
            )}

            {/* Honest warning if AI visual scan failed (never claim Safe silently!) */}
            {entry.aiScanError && (
              <div className="rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/30 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">AI ভিজ্যুয়াল স্ক্যান সম্পন্ন হয়নি — এটি শুধুমাত্র আংশিক টেকনিক্যাল চেক:</p>
                <p className="text-amber-800/90 dark:text-amber-300/90">{entry.aiScanError}</p>
              </div>
            )}

            {/* Flagged Issues List */}
            {entry.issues.length > 0 ? (
              <ul className="space-y-1.5">
                {entry.issues.map((issue) => {
                  const sevClass =
                    issue.severity === 'high'
                      ? 'text-rose-700 dark:text-rose-300'
                      : issue.severity === 'medium'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-ink-muted';
                  return (
                    <li
                      key={issue.id}
                      className="rounded-lg border border-line bg-surface-subtle/60 px-2.5 py-2 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-semibold ${sevClass}`}>{issue.title}</span>
                        <span className="text-[10px] text-ink-muted uppercase tabular-nums shrink-0">
                          {issue.severity}
                        </span>
                      </div>
                      <p className="text-ink-secondary leading-snug">{issue.detail}</p>
                      <p className="text-ink-muted leading-snug">
                        <strong className="text-ink-secondary font-medium">Fix:</strong> {issue.fix}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : verifiedSafe ? (
              <p className="text-[11.5px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isEpsParsed
                    ? 'Safe to submit — এই EPS ফাইলের ভেতরে কোনো টেকনিক্যাল ভুল পাওয়া যায়নি।'
                    : 'AI ভিজ্যুয়াল, পিক্সেল ও মেটাডেটা চেক সম্পন্ন — আপাতত বড় কোনো রিজেকশন রিস্ক পাওয়া যায়নি।'}
                </span>
              </p>
            ) : null}

            {/* Unique Reference-Based Rejection-Passing Prompt (when risk >= 50% or likely_reject) */}
            {fixPrompt && (
              <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/75 dark:bg-amber-950/30 p-3 space-y-2.5">
                <div className="space-y-0.5">
                  <p className="text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                    রিস্ক {entry.riskScore}% — এই ইমেজের রেফারেন্সে নতুন পাশ-যোগ্য প্রম্পট
                  </p>
                  <p className="text-[10.5px] text-amber-800/80 dark:text-amber-300/80">
                    {fixPrompt.source === 'ai'
                      ? 'AI ইমেজ, টাইটেল ও ট্যাগ দেখে এই ইউনিক প্রম্পট তৈরি করেছে।'
                      : 'তাৎক্ষণিক সেফ প্রম্পট। আরও নির্ভুল রেফারেন্স প্রম্পটের জন্য নিচের বাটনে ক্লিক করুন।'}
                  </p>
                </div>

                <textarea
                  readOnly
                  rows={3}
                  value={fixPrompt.prompt}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-lg border border-amber-200 dark:border-amber-800/60 bg-surface px-2.5 py-2 text-[11.5px] text-ink leading-relaxed resize-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {!isEpsParsed && (entry.file || entry.previewUrl) && (
                    <button
                      type="button"
                      disabled={entry.aiScanning}
                      onClick={() => void handleCheckEntryNow(entry, true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-ink text-surface hover:opacity-90 disabled:opacity-50 text-[11px] font-semibold transition-opacity whitespace-nowrap cursor-pointer"
                    >
                      {entry.aiScanning ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>
                        {entry.aiScanning ? 'তৈরি হচ্ছে...' : 'নতুন রেফারেন্স প্রম্পট বানান'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setPromptVariations((prev) => ({
                        ...prev,
                        [entry.id]: ((prev[entry.id] || 0) + 1) % 4,
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-surface hover:bg-surface-subtle text-[11px] font-medium text-ink transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>ভিন্ন প্রম্পট</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(entry.id, fixPrompt.prompt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ml-auto"
                  >
                    {copiedPromptId === entry.id ? (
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
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Compact Top Summary & Controls Header */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
              Pre-Submission File Rejection Checker
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              ফাইল আপলোড করে টাইটেল/ট্যাগ দিন, তারপর <strong className="text-ink">“চেক নাও”</strong> বাটনে ক্লিক করুন — ইমেজ, পিক্সেল, টাইটেল ও ট্যাগ একসাথে যাচাই করে ভুল থাকলে নতুন প্রম্পট দেবে।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={handleExportReportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Summary Metrics (Pending separated cleanly from Safe!) + Global Settings */}
        <div className="pt-3 border-t border-line flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-5">
            <div>
              <p className="text-[11px] text-ink-muted">Total</p>
              <p className="text-xl font-bold text-ink tabular-nums">{counts.total}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-secondary">Pending</p>
              <p className="text-xl font-bold text-ink-secondary tabular-nums">{counts.pending}</p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Safe (Verified)</p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {counts.safe}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">Review</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {counts.review}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-rose-700 dark:text-rose-400">High Risk</p>
              <p className="text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {counts.high}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Target Platform"
              value={defaultPlatform}
              onChange={(e) => setDefaultPlatform(e.target.value as PlatformId)}
              className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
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
                className="h-4 w-4 rounded border-line accent-emerald-600"
              />
              <span>Generative AI</span>
            </label>

            {defaultContainsAI && (
              <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={defaultAiDisclosed}
                  onChange={(e) => setDefaultAiDisclosed(e.target.checked)}
                  className="h-4 w-4 rounded border-line accent-emerald-600"
                />
                <span>Disclosed</span>
              </label>
            )}

            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleApplyDefaultsToAll}
                className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                Apply All
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      {entries.length > 0 && (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-line bg-surface-subtle w-fit">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'pending', label: `Pending (${counts.pending})` },
                { id: 'high', label: `High (${counts.high})` },
                { id: 'review', label: `Review (${counts.review})` },
                { id: 'safe', label: `Safe (${counts.safe})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTier(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  filterTier === tab.id
                    ? 'bg-surface text-ink font-semibold shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <Search
                className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search file or error..."
                className="h-9 pl-8 pr-3 rounded-lg border border-line bg-surface text-xs text-ink w-full sm:w-52"
              />
            </div>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink-muted hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </section>
      )}

      {/* STRICT 2-SIDE SPLIT: LEFT = EPS INSPECTOR | RIGHT = JPG/JPEG/PNG/VIDEO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* ═══ LEFT SIDE: DEDICATED EPS FILE INSPECTOR ═══ */}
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
              if (e.dataTransfer.files?.length) {
                void parseUploadedFiles(e.dataTransfer.files, 'eps');
              }
            }}
            className={`surface-card rounded-2xl p-4 sm:p-5 space-y-3.5 transition-colors ${
              isDraggingEps ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg border border-line bg-surface-subtle flex items-center justify-center shrink-0 text-ink-secondary">
                  <FileCode2 className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    EPS File Inspector ({counts.epsCount})
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5 leading-snug">
                    <code className="font-semibold text-ink">.eps</code> ফাইল আপলোড করে <strong className="text-ink">“চেক নাও”</strong> চাপুন — ভেতরের Illustrator ভার্সন, BoundingBox, Raster, Live Font, Effects ও Color Mode চেক হবে।
                  </p>
                </div>
              </div>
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => epsInputRef.current?.click()}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-ink text-surface text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload .EPS File</span>
              </button>

              {counts.epsCount > 0 && (
                <button
                  type="button"
                  disabled={batchCheckingSide !== null}
                  onClick={() => void handleBatchCheckSide('eps')}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {batchCheckingSide === 'eps' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>
                    {counts.epsPending > 0 ? `সব চেক (${counts.epsPending})` : 'Re-Check All'}
                  </span>
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setChecklistOpen((v) => !v)}
                className="w-full flex items-center justify-between text-[11.5px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Vector Preview Checklist (ঐচ্ছিক: 10×3 / 10×4 প্যাক)
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums text-ink-muted">
                  {checkedVectorCount}/4
                  {checklistOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>

              {checklistOpen && (
                <div className="mt-2.5 space-y-1.5 pl-0.5">
                  {VECTOR_CHECKLIST_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start gap-2 cursor-pointer text-[11px] text-ink-secondary hover:text-ink"
                    >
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
                      <span className="leading-snug">{item.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          {epsEntries.length > 0 ? (
            <div className="space-y-3">{epsEntries.map(renderEntryCard)}</div>
          ) : (
            <div className="surface-card rounded-2xl p-8 text-center space-y-1.5">
              <FileCode2 className="w-6 h-6 text-ink-muted mx-auto" aria-hidden="true" />
              <p className="text-xs font-medium text-ink">কোনো EPS ফাইল এখনো দেওয়া হয়নি</p>
              <p className="text-[11px] text-ink-muted">
                আপলোড করে “চেক নাও” চাপলেই ফাইলের ভেতরের প্রতিটি আসল ভুল ও সমাধান দেখাবে।
              </p>
            </div>
          )}
        </section>

        {/* ═══ RIGHT SIDE: JPG / JPEG / PNG / VIDEO SUBMIT & CHECK ═══ */}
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
              if (e.dataTransfer.files?.length) {
                void parseUploadedFiles(e.dataTransfer.files, 'media');
              }
            }}
            className={`surface-card rounded-2xl p-4 sm:p-5 space-y-3.5 transition-colors ${
              isDraggingMedia ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg border border-line bg-surface-subtle flex items-center justify-center shrink-0 text-ink-secondary">
                  <ImagePlus className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    JPG / JPEG / PNG / VIDEO ({counts.mediaCount})
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5 leading-snug">
                    আপলোডের পর টাইটেল ও ট্যাগ দিয়ে <strong className="text-ink">“চেক নাও”</strong> চাপুন — AI আসল ইমেজ, পিক্সেল কোয়ালিটি, টাইটেল ও ট্যাগ মিলিয়ে রিপোর্ট দেবে।
                  </p>
                </div>
              </div>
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-ink text-surface text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload Image / Video</span>
              </button>

              {counts.mediaCount > 0 && (
                <button
                  type="button"
                  disabled={batchCheckingSide !== null}
                  onClick={() => void handleBatchCheckSide('media')}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {batchCheckingSide === 'media' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>
                    {counts.mediaPending > 0 ? `সব চেক (${counts.mediaPending})` : 'Re-Check All'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>

              {sourceItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleImportFromWorkspace()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
                >
                  <span>01. Tab ({sourceItems.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manual</span>
              </button>
            </div>

            {csvMatchNotice && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg px-2.5 py-1.5">
                {csvMatchNotice}
              </p>
            )}
          </div>

          {manualOpen && (
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink">Manual Metadata Entry</h3>
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  aria-label="Close manual entry"
                  className="p-1 rounded-lg hover:bg-surface-subtle text-ink-muted cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <label className="sm:col-span-4 space-y-1">
                  <span className="text-[11px] text-ink-muted">Type</span>
                  <select
                    value={manualType}
                    onChange={(e) => setManualType(e.target.value as CheckerAssetType)}
                    className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                  >
                    <option value="photo_ai">JPG / PNG Image</option>
                    <option value="video">Video (MP4/MOV)</option>
                    <option value="vector_pack">EPS / Vector</option>
                  </select>
                </label>
                <label className="sm:col-span-4 space-y-1">
                  <span className="text-[11px] text-ink-muted">Filename</span>
                  <input
                    type="text"
                    value={manualFilename}
                    onChange={(e) => setManualFilename(e.target.value)}
                    placeholder={
                      manualType === 'vector_pack'
                        ? 'icons.eps'
                        : manualType === 'video'
                          ? 'clip.mp4'
                          : 'photo.jpg'
                    }
                    className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                  />
                </label>
                <div className="sm:col-span-4 grid grid-cols-2 gap-1.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-ink-muted">Width</span>
                    <input
                      type="number"
                      value={manualWidth}
                      onChange={(e) => setManualWidth(e.target.value)}
                      className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-ink-muted">Height</span>
                    <input
                      type="number"
                      value={manualHeight}
                      onChange={(e) => setManualHeight(e.target.value)}
                      className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                    />
                  </label>
                </div>
                {manualType === 'video' && (
                  <label className="sm:col-span-4 space-y-1">
                    <span className="text-[11px] text-ink-muted">Duration (sec)</span>
                    <input
                      type="number"
                      value={manualDuration}
                      onChange={(e) => setManualDuration(e.target.value)}
                      className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink tabular-nums"
                    />
                  </label>
                )}
                <label className="sm:col-span-12 space-y-1">
                  <span className="text-[11px] text-ink-muted">Title</span>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Enter title..."
                    className="w-full h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                  />
                </label>
                <label className="sm:col-span-12 space-y-1">
                  <span className="text-[11px] text-ink-muted">Keywords</span>
                  <textarea
                    rows={2}
                    value={manualKeywords}
                    onChange={(e) => setManualKeywords(e.target.value)}
                    placeholder="comma, separated, keywords..."
                    className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-line text-xs font-medium text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddManualEntry}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Add to Queue
                </button>
              </div>
            </div>
          )}

          {mediaEntries.length > 0 ? (
            <div className="space-y-3">{mediaEntries.map(renderEntryCard)}</div>
          ) : (
            <div className="surface-card rounded-2xl p-8 text-center space-y-1.5">
              <ShieldCheck className="w-6 h-6 text-ink-muted mx-auto" aria-hidden="true" />
              <p className="text-xs font-medium text-ink">কোনো ইমেজ বা ভিডিও এখনো দেওয়া হয়নি</p>
              <p className="text-[11px] text-ink-muted">
                আপলোড → টাইটেল ও ট্যাগ → “চেক নাও” বাটন চাপলে আসল AI + পিক্সেল চেক করে রিপোর্ট ও নতুন প্রম্পট দেবে।
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
