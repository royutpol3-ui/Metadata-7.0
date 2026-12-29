import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ScanEye,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PLATFORM_ORDER } from '../data/presets';
import { QuotaExceededError, runAiRejectionVisualScan, type QuotaUpdate } from '../services/aiService';
import type { MediaItem, PlatformId } from '../types/metadata';
import { copyTextToClipboard, downloadTextFile } from '../utils/csvExporter';
import {
  buildRejectionReportCsv,
  buildRiskFixPrompt,
  type CheckerAssetType,
  DEFAULT_VECTOR_CHECKLIST,
  evaluateRejectionEntry,
  getRiskTierLabel,
  isPanoramicIconPackSize,
  normalizeBaseName,
  parseMetadataCsvForChecker,
  PLATFORM_CHECK_RULES,
  type RejectionCheckEntry,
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

  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [isDraggingEps, setIsDraggingEps] = useState(false);
  const [filterTier, setFilterTier] = useState<'all' | 'high' | 'review' | 'safe'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualType, setManualType] = useState<CheckerAssetType>('photo_ai');
  const [batchScanning, setBatchScanning] = useState(false);
  const [csvMatchNotice, setCsvMatchNotice] = useState<string | null>(null);
  const [promptVariations, setPromptVariations] = useState<Record<string, number>>({});
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);

  // Manual entry fields
  const [manualFilename, setManualFilename] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualKeywords, setManualKeywords] = useState('');
  const [manualWidth, setManualWidth] = useState('4000');
  const [manualHeight, setManualHeight] = useState('2667');

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const epsInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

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

  const updateEntry = useCallback(
    (id: string, patch: Partial<RejectionCheckEntry>) => {
      setEntries((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const merged = { ...item, ...patch };
          return evaluateRejectionEntry({
            id: merged.id,
            filename: merged.filename,
            file: merged.file,
            previewUrl: merged.previewUrl,
            width: merged.width,
            height: merged.height,
            fileSizeBytes: merged.fileSizeBytes,
            format: merged.format,
            mimeType: merged.mimeType,
            title: merged.title,
            keywords: merged.keywords,
            platform: merged.platform,
            assetType: merged.assetType,
            containsGenerativeAI: merged.containsGenerativeAI,
            aiDisclosedConfirmed: merged.aiDisclosedConfirmed,
            vectorChecklist: merged.vectorChecklist,
            aiScan: merged.aiScan,
            aiScanning: merged.aiScanning,
            aiScanError: merged.aiScanError,
          });
        })
      );
    },
    []
  );

  const handleAddFiles = useCallback(
    async (fileList: FileList | File[], forcedAssetType?: CheckerAssetType) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const csvFiles = files.filter((f) => f.name.toLowerCase().endsWith('.csv'));
      const assetFiles = files.filter((f) => !f.name.toLowerCase().endsWith('.csv'));

      let parsedCsvRows = [] as ReturnType<typeof parseMetadataCsvForChecker>;
      if (csvFiles.length > 0) {
        for (const cf of csvFiles) {
          const text = await cf.text();
          parsedCsvRows = parsedCsvRows.concat(parseMetadataCsvForChecker(text));
        }
      }

      const newEntries: RejectionCheckEntry[] = [];
      for (const file of assetFiles) {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const isVectorFileExt = ['eps', 'ai', 'svg'].includes(ext);
        const isImg =
          file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext);
        let width = 0;
        let height = 0;
        let previewUrl: string | null = null;
        if (isImg) {
          const dims = await readImageDimensions(file);
          width = dims.width;
          height = dims.height;
          previewUrl = dims.previewUrl;
          if (previewUrl) createdUrlsRef.current.push(previewUrl);
        }

        const base = normalizeBaseName(file.name);
        const match = parsedCsvRows.find(
          (r) =>
            r.filename.toLowerCase() === file.name.toLowerCase() ||
            normalizeBaseName(r.filename) === base
        );
        const resolvedType: CheckerAssetType =
          forcedAssetType ||
          (isVectorFileExt || isPanoramicIconPackSize(width, height) ? 'vector_pack' : 'photo_ai');

        newEntries.push(
          evaluateRejectionEntry({
            id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            filename: file.name,
            file,
            previewUrl,
            width,
            height,
            fileSizeBytes: file.size,
            format: ext || file.type,
            mimeType: file.type,
            title: match?.title || '',
            keywords: match?.keywords || '',
            platform: match?.platform || defaultPlatform,
            assetType: resolvedType,
            containsGenerativeAI: resolvedType === 'vector_pack' ? false : defaultContainsAI,
            aiDisclosedConfirmed: resolvedType === 'vector_pack' ? false : defaultAiDisclosed,
            vectorChecklist: { ...globalVectorChecklist },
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
            return evaluateRejectionEntry({
              ...existing,
              title: match.title || existing.title,
              keywords: match.keywords || existing.keywords,
              platform: match.platform || existing.platform,
            });
          });
          return [...newEntries, ...updatedPrev];
        });
        setCsvMatchNotice(`${newEntries.length}টি ফাইল ও matching CSV মেটাডেটা যুক্ত হয়েছে।`);
        onToast(`${newEntries.length}টি ফাইল CSV মেটাডেটাসহ অডিট হয়েছে।`, 'success');
      } else if (newEntries.length > 0) {
        setEntries((prev) => [...newEntries, ...prev]);
        onToast(
          `${newEntries.length}টি ${forcedAssetType === 'vector_pack' ? 'EPS / Vector' : 'ইমেজ'} ফাইল অডিট হয়েছে।`,
          'success'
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
            return evaluateRejectionEntry({
              ...existing,
              title: match.title || existing.title,
              keywords: match.keywords || existing.keywords,
              platform: match.platform || existing.platform,
            });
          })
        );
        if (matched > 0) {
          setCsvMatchNotice(`বিদ্যমান ${matched}টি ফাইলের সাথে CSV মেটাডেটা ম্যাচ হয়েছে।`);
          onToast(`CSV থেকে ${matched}টি ফাইলের তথ্য ম্যাচ হয়েছে।`, 'success');
        } else {
          const orphanRows: RejectionCheckEntry[] = parsedCsvRows.map((row, idx) =>
            evaluateRejectionEntry({
              id: `rc-csv-${Date.now()}-${idx}`,
              filename: row.filename || `csv_row_${idx + 1}.jpg`,
              file: null,
              previewUrl: null,
              width: 0,
              height: 0,
              fileSizeBytes: 0,
              format: (row.filename.split('.').pop() || 'csv').toLowerCase(),
              mimeType: '',
              title: row.title,
              keywords: row.keywords,
              platform: row.platform || defaultPlatform,
              assetType: ['eps', 'ai', 'svg'].includes((row.filename.split('.').pop() || '').toLowerCase())
                ? 'vector_pack'
                : 'photo_ai',
              containsGenerativeAI: defaultContainsAI,
              aiDisclosedConfirmed: defaultAiDisclosed,
              vectorChecklist: { ...globalVectorChecklist },
            })
          );
          setEntries((prev) => [...orphanRows, ...prev]);
          setCsvMatchNotice(`${orphanRows.length}টি CSV রো যুক্ত হয়েছে। রেজোলিউশন চেকের জন্য matching ছবি দিন।`);
          onToast(`${orphanRows.length}টি CSV রো অডিটে যুক্ত হয়েছে।`, 'info');
        }
      }
    },
    [defaultAiDisclosed, defaultContainsAI, defaultPlatform, globalVectorChecklist, onToast]
  );

  const handleImportFromWorkspace = () => {
    const imgItems = sourceItems.filter(
      (i) =>
        i.format === 'JPG' ||
        i.format === 'PNG' ||
        i.isVector ||
        i.sourceFile?.type?.startsWith('image/')
    );
    if (imgItems.length === 0) {
      onToast('01. Metadata & Prompt ট্যাবে এখনো কোনো JPG/PNG/EPS ফাইল নেই।', 'info');
      return;
    }
    const existingNames = new Set(entries.map((e) => e.filename.toLowerCase()));
    const imported = imgItems
      .filter((i) => !existingNames.has(i.filename.toLowerCase()))
      .map((i) =>
        evaluateRejectionEntry({
          id: `rc-ws-${i.id}`,
          filename: i.filename,
          file: i.sourceFile instanceof File ? i.sourceFile : null,
          previewUrl: i.previewUrl || null,
          width: i.width || 0,
          height: i.height || 0,
          fileSizeBytes: i.fileSize || 0,
          format: i.format.toLowerCase(),
          mimeType: i.sourceFile?.type || (i.format === 'PNG' ? 'image/png' : 'image/jpeg'),
          title: i.title || '',
          keywords: i.keywords || '',
          platform: defaultPlatform,
          assetType:
            i.isVector || isPanoramicIconPackSize(i.width || 0, i.height || 0)
              ? 'vector_pack'
              : 'photo_ai',
          containsGenerativeAI: i.generativeAi || defaultContainsAI,
          aiDisclosedConfirmed: defaultAiDisclosed,
          vectorChecklist: { ...globalVectorChecklist },
        })
      );

    if (imported.length === 0) {
      onToast('সব ফাইল আগেই চেকারে লোড করা আছে।', 'info');
      return;
    }
    setEntries((prev) => [...imported, ...prev]);
    onToast(`Metadata ট্যাব থেকে ${imported.length}টি ফাইল আনা হয়েছে (EPS ও Image আলাদা করা হয়েছে)।`, 'success');
  };

  const handleAddManualEntry = () => {
    const cleanName =
      manualFilename.trim() ||
      (manualType === 'vector_pack'
        ? `vector_pack_${entries.length + 1}.eps`
        : `photo_entry_${entries.length + 1}.jpg`);
    const w = Number(manualWidth) || 0;
    const h = Number(manualHeight) || 0;
    const newItem = evaluateRejectionEntry({
      id: `rc-manual-${Date.now()}`,
      filename: cleanName,
      file: null,
      previewUrl: null,
      width: w,
      height: h,
      fileSizeBytes: 0,
      format: (cleanName.split('.').pop() || 'jpg').toLowerCase(),
      mimeType: '',
      title: manualTitle,
      keywords: manualKeywords,
      platform: defaultPlatform,
      assetType: manualType,
      containsGenerativeAI: manualType === 'vector_pack' ? false : defaultContainsAI,
      aiDisclosedConfirmed: manualType === 'vector_pack' ? false : defaultAiDisclosed,
      vectorChecklist: { ...globalVectorChecklist },
    });
    setEntries((prev) => [newItem, ...prev]);
    setManualFilename('');
    setManualTitle('');
    setManualKeywords('');
    setManualOpen(false);
    onToast('ম্যানুয়াল এন্ট্রি অডিটে যুক্ত হয়েছে।', 'success');
  };

  const handleApplyVectorChecklistToAll = (nextChecklist: VectorChecklistState) => {
    setGlobalVectorChecklist(nextChecklist);
    setEntries((prev) =>
      prev.map((item) => {
        if (item.assetType !== 'vector_pack') return item;
        return evaluateRejectionEntry({
          ...item,
          vectorChecklist: { ...nextChecklist },
        });
      })
    );
  };

  const handleApplyDefaultsToAll = () => {
    setEntries((prev) =>
      prev.map((item) =>
        evaluateRejectionEntry({
          ...item,
          platform: defaultPlatform,
          containsGenerativeAI: item.assetType === 'vector_pack' ? item.containsGenerativeAI : defaultContainsAI,
          aiDisclosedConfirmed: item.assetType === 'vector_pack' ? item.aiDisclosedConfirmed : defaultAiDisclosed,
        })
      )
    );
    onToast('সব লোড করা ফাইলে ডিফল্ট সেটিংস অ্যাপ্লাই হয়েছে।', 'success');
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setEntries([]);
    setCsvMatchNotice(null);
    setPromptVariations({});
  };

  const handleRunAiScan = async (entry: RejectionCheckEntry) => {
    if (!entry.file && !entry.previewUrl) {
      onToast('AI ভিজ্যুয়াল স্ক্যানের জন্য আগে JPG/PNG প্রিভিউ ছবি আপলোড করুন।', 'info');
      return;
    }

    updateEntry(entry.id, { aiScanning: true, aiScanError: null });
    try {
      let blob: Blob | null = entry.file ?? null;
      if (!blob && entry.previewUrl) {
        const res = await fetch(entry.previewUrl);
        blob = await res.blob();
      }
      if (!blob) throw new Error('প্রিভিউ ইমেজ পড়া যায়নি।');

      const { scan, quota } = await runAiRejectionVisualScan({
        imageBlob: blob,
        title: entry.title,
        keywords: entry.keywords,
        platform: entry.platform,
        assetType: entry.assetType,
        containsGenerativeAI: entry.containsGenerativeAI,
        userApiKey,
      });

      if (quota) onQuotaUpdate?.(quota);
      setPromptVariations((prev) => ({ ...prev, [entry.id]: 0 }));
      updateEntry(entry.id, { aiScan: scan, aiScanning: false, aiScanError: null });
      onToast(`${entry.filename} এর AI ভিজ্যুয়াল স্ক্যান সম্পন্ন।`, 'success');
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        onQuotaExceeded?.(err.message);
      }
      const msg = err instanceof Error ? err.message : 'AI ভিজ্যুয়াল স্ক্যান ব্যর্থ হয়েছে।';
      updateEntry(entry.id, { aiScanning: false, aiScanError: msg });
      onToast(msg, 'error');
    }
  };

  const handleBatchAiScan = async () => {
    const targets = entries.filter(
      (e) => (e.file || e.previewUrl) && !e.aiScan && !e.aiScanning && e.riskTier !== 'safe'
    );
    const fallbackTargets =
      targets.length > 0
        ? targets
        : entries.filter((e) => (e.file || e.previewUrl) && !e.aiScan && !e.aiScanning);

    if (fallbackTargets.length === 0) {
      onToast('AI স্ক্যানের জন্য কোনো আন-স্ক্যানড প্রিভিউ ছবি পাওয়া যায়নি।', 'info');
      return;
    }

    setBatchScanning(true);
    for (const target of fallbackTargets.slice(0, 10)) {
      await handleRunAiScan(target);
    }
    setBatchScanning(false);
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
      onToast('ফিক্স প্রম্পট কপি হয়েছে! নতুন ইমেজ বানাতে পেস্ট করুন।', 'success');
      window.setTimeout(() => {
        setCopiedPromptId((cur) => (cur === entryId ? null : cur));
      }, 1800);
    } else {
      onToast('কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি সিলেক্ট করে কপি করুন।', 'error');
    }
  };

  const counts = useMemo(() => {
    let safe = 0;
    let review = 0;
    let high = 0;
    let vectorCount = 0;
    let photoCount = 0;
    for (const e of entries) {
      if (e.riskTier === 'safe') safe += 1;
      else if (e.riskTier === 'review') review += 1;
      else high += 1;
      if (e.assetType === 'vector_pack') vectorCount += 1;
      else photoCount += 1;
    }
    return { total: entries.length, safe, review, high, vectorCount, photoCount };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterTier !== 'all' && e.riskTier !== filterTier) return false;
      if (!q) return true;
      return (
        e.filename.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.keywords.toLowerCase().includes(q) ||
        e.issues.some((i) => i.title.toLowerCase().includes(q) || i.detail.toLowerCase().includes(q))
      );
    });
  }, [entries, filterTier, searchQuery]);

  const photoEntries = useMemo(
    () => filteredEntries.filter((e) => e.assetType !== 'vector_pack'),
    [filteredEntries]
  );
  const vectorEntries = useMemo(
    () => filteredEntries.filter((e) => e.assetType === 'vector_pack'),
    [filteredEntries]
  );

  const checkedVectorCount = Object.values(globalVectorChecklist).filter(Boolean).length;

  const renderEntryCard = (entry: RejectionCheckEntry) => {
    const badge = riskBadgeStyles(entry.riskTier);
    const kwCount = splitCheckerKeywords(entry.keywords).length;
    const rule = PLATFORM_CHECK_RULES[entry.platform];
    const TierIcon =
      entry.riskTier === 'safe'
        ? CheckCircle2
        : entry.riskTier === 'review'
          ? AlertTriangle
          : ShieldAlert;

    const variation = promptVariations[entry.id] || 0;
    const fixPrompt = buildRiskFixPrompt(entry, variation);

    return (
      <article key={entry.id} className="surface-card rounded-2xl p-4 space-y-3.5">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-16 h-14 rounded-lg overflow-hidden border border-line bg-surface-subtle shrink-0 flex items-center justify-center">
              {entry.previewUrl ? (
                <img
                  src={entry.previewUrl}
                  alt={entry.filename}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[10px] font-semibold text-ink-muted uppercase">
                  {entry.assetType === 'vector_pack' ? 'EPS' : 'IMG'}
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="text-xs sm:text-[13px] font-semibold text-ink truncate" title={entry.filename}>
                {entry.filename}
              </h3>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted tabular-nums">
                <span>
                  {entry.width > 0 && entry.height > 0
                    ? `${entry.width}×${entry.height}`
                    : 'No dims'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{entry.megapixels > 0 ? `${entry.megapixels.toFixed(1)} MP` : '0 MP'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytesShort(entry.fileSizeBytes)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.wrap} ${badge.text}`}
                >
                  <TierIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{badge.label}</span>
                </span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  Risk: <strong className={badge.score}>{entry.riskScore}/100</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={entry.aiScanning || (!entry.file && !entry.previewUrl)}
              onClick={() => void handleRunAiScan(entry)}
              title="Run AI Visual Scan"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle disabled:opacity-50 text-[11px] font-medium text-ink transition-colors whitespace-nowrap cursor-pointer"
            >
              {entry.aiScanning ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <ScanEye className="w-3 h-3" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{entry.aiScanning ? 'Scanning' : 'AI Scan'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleRemoveEntry(entry.id)}
              aria-label={`Remove ${entry.filename}`}
              className="p-1.5 rounded-lg border border-line hover:bg-rose-50 dark:hover:bg-rose-950/40 text-ink-muted hover:text-rose-600 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Inline Edit Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2.5 border-t border-line">
          <label className="sm:col-span-5 space-y-1">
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

          <label className="sm:col-span-7 space-y-1">
            <span className="text-[10.5px] text-ink-muted">Move Side / Asset Type</span>
            <select
              value={entry.assetType}
              onChange={(e) =>
                updateEntry(entry.id, { assetType: e.target.value as CheckerAssetType })
              }
              className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-[11.5px] text-ink"
            >
              <option value="photo_ai">Photo / AI Image (Left Side)</option>
              <option value="vector_pack">EPS / Vector Pack (Right Side)</option>
            </select>
          </label>

          <div className="sm:col-span-12 flex flex-wrap items-center gap-x-4 gap-y-1.5">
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
              <span>Contains Generative AI</span>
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
                <span>AI Disclosure Confirmed</span>
              </label>
            )}
          </div>

          <label className="sm:col-span-12 space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
              <span>Title</span>
              <span className="tabular-nums">
                {entry.title.trim().length}/{rule.titleMaxChars} chars
              </span>
            </div>
            <input
              type="text"
              value={entry.title}
              onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
              placeholder="Enter title..."
              className="w-full h-8 rounded-lg border border-line bg-surface px-2.5 text-[11.5px] text-ink"
            />
          </label>

          <label className="sm:col-span-12 space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
              <span>Keywords</span>
              <span className="tabular-nums">
                {kwCount}/{rule.maxKeywords}
              </span>
            </div>
            <textarea
              rows={2}
              value={entry.keywords}
              onChange={(e) => updateEntry(entry.id, { keywords: e.target.value })}
              placeholder="comma, separated, keywords..."
              className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-ink"
            />
          </label>
        </div>

        {/* Flagged Issues */}
        {entry.issues.length > 0 ? (
          <ul className="space-y-1.5 pt-2 border-t border-line">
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
                  <p className="text-ink-muted leading-snug">{issue.fix}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-2 border-t border-line flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Safe to submit — no rejection triggers found.</span>
          </p>
        )}

        {entry.aiScanError && (
          <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-lg px-2.5 py-1.5">
            AI Scan: {entry.aiScanError}
          </p>
        )}

        {entry.aiScan && (
          <div className="rounded-lg border border-line bg-surface-subtle/50 px-2.5 py-2 text-[11px] space-y-1">
            <div className="flex items-center justify-between gap-2 font-semibold text-ink">
              <span className="inline-flex items-center gap-1">
                <ScanEye className="w-3 h-3" aria-hidden="true" />
                AI Visual Note
              </span>
              <span className="text-[10px] text-ink-muted tabular-nums">
                {entry.aiScan.artifactRisk} · +{entry.aiScan.scoreAdjustment}
              </span>
            </div>
            <p className="text-ink-muted leading-snug">{entry.aiScan.summary}</p>
          </div>
        )}

        {/* ONLY shown for at-risk entries (review / high) */}
        {fixPrompt && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                নতুন ইমেজ বানানোর ফিক্স প্রম্পট
                <span className="font-normal text-amber-800/80 dark:text-amber-300/80 ml-1.5">
                  ({fixPrompt.source === 'ai' ? 'AI Vision' : 'Auto Fix'})
                </span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPromptVariations((prev) => ({
                      ...prev,
                      [entry.id]: ((prev[entry.id] || 0) + 1) % 4,
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300/80 dark:border-amber-700/70 bg-surface hover:bg-surface-subtle text-[10.5px] font-medium text-ink transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>ভিন্ন প্রম্পট</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(entry.id, fixPrompt.prompt)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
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

            <textarea
              readOnly
              rows={3}
              value={fixPrompt.prompt}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-amber-200 dark:border-amber-800/60 bg-surface px-2.5 py-1.5 text-[11px] text-ink leading-relaxed resize-none"
            />
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start animate-fade-in">
      {/* LEFT STICKY SIDEBAR: Controls + Dedicated EPS / Vector Pack Side (matching Tab 01 rhythm) */}
      <aside className="w-full lg:w-[325px] shrink-0 lg:sticky lg:top-20 space-y-4">
        {/* Audit Settings Card */}
        <section className="surface-card rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">Rejection Checker Controls</h2>
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-ink-muted">Target Platform</span>
            <select
              value={defaultPlatform}
              onChange={(e) => setDefaultPlatform(e.target.value as PlatformId)}
              className="w-full h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
            >
              {PLATFORM_ORDER.map((pid) => (
                <option key={pid} value={pid}>
                  {PLATFORM_CHECK_RULES[pid].label}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2 pt-0.5">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-ink">
              <input
                type="checkbox"
                checked={defaultContainsAI}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setDefaultContainsAI(checked);
                  if (!checked) setDefaultAiDisclosed(false);
                }}
                className="mt-0.5 h-4 w-4 rounded border-line accent-emerald-600"
              />
              <span>
                Contains Generative AI
                <span className="block text-[11px] text-ink-muted">
                  AI ইমেজে ডিসক্লোজার রুল চালু রাখে।
                </span>
              </span>
            </label>

            {defaultContainsAI && (
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-ink pl-6">
                <input
                  type="checkbox"
                  checked={defaultAiDisclosed}
                  onChange={(e) => setDefaultAiDisclosed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-line accent-emerald-600"
                />
                <span>পোর্টালে AI Disclosure দেওয়া হবে</span>
              </label>
            )}
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleApplyDefaultsToAll}
              className="w-full py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink transition-colors cursor-pointer"
            >
              Apply Defaults to All Files
            </button>
          )}
        </section>

        {/* Dedicated EPS / Vector Pack Side Panel */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingEps(true);
          }}
          onDragLeave={() => setIsDraggingEps(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingEps(false);
            if (e.dataTransfer.files?.length) void handleAddFiles(e.dataTransfer.files, 'vector_pack');
          }}
          className={`surface-card rounded-2xl p-4 space-y-3.5 transition-colors ${
            isDraggingEps ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
              <h2 className="text-sm font-bold text-ink">EPS / Vector Pack</h2>
            </div>
            <span className="text-[11px] text-ink-muted tabular-nums">
              {counts.vectorCount} file{counts.vectorCount === 1 ? '' : 's'}
            </span>
          </div>

          <p className="text-[11.5px] text-ink-muted leading-snug">
            EPS / SVG / AI বা 10×3 (7500×2500 px) ও 10×4 (5000×3000 px) ভেক্টর প্রিভিউ এখানে আলাদাভাবে দিন।
          </p>

          <input
            ref={epsInputRef}
            type="file"
            accept=".eps,.svg,.ai,image/jpeg,image/png,.jpg,.jpeg,.png,.csv"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleAddFiles(e.target.files, 'vector_pack');
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => epsInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-ink text-surface text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload EPS / Vector Pack</span>
          </button>

          {/* Inline Vector Checklist */}
          <div className="pt-2.5 border-t border-line space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Pre-Upload Checklist
              </span>
              <span className="text-[11px] text-ink-muted tabular-nums">{checkedVectorCount}/4</span>
            </div>

            <div className="space-y-1.5">
              {VECTOR_CHECKLIST_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-2 cursor-pointer text-[11px] text-ink-secondary hover:text-ink"
                >
                  <input
                    type="checkbox"
                    checked={globalVectorChecklist[item.key]}
                    onChange={(e) => {
                      const next = { ...globalVectorChecklist, [item.key]: e.target.checked };
                      handleApplyVectorChecklistToAll(next);
                    }}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-emerald-600 shrink-0"
                  />
                  <span className="leading-snug">{item.label}</span>
                </label>
              ))}
            </div>

            {checkedVectorCount < 4 && (
              <button
                type="button"
                onClick={() => {
                  handleApplyVectorChecklistToAll({
                    pathsExpanded: true,
                    noRasterElements: true,
                    cleanCopySpace: true,
                    eps10Compatible: true,
                  });
                  onToast('Vector checklist 4/4 ভেরিফাইড হিসেবে মার্ক হয়েছে।', 'success');
                }}
                className="w-full py-1.5 rounded-lg border border-line hover:bg-surface-subtle text-[11px] font-medium text-ink transition-colors cursor-pointer"
              >
                Mark All 4 Checked
              </button>
            )}
          </div>
        </section>
      </aside>

      {/* RIGHT WORKSPACE: Other Images Upload + Split Results (Images Left | EPS Right) */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Top Action + Summary Card */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
                Pre-Submission File Rejection Checker
              </h1>
              <p className="text-xs text-ink-muted mt-0.5">
                EPS / Vector এবং অন্যান্য ইমেজ আলাদা পাশে চেক করুন। যেসব ফাইল রিস্কে থাকবে, শুধু সেগুলোর নিচে নতুন ইমেজ বানানোর ফিক্স প্রম্পট পাবেন।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={batchScanning || entries.length === 0}
                onClick={() => void handleBatchAiScan()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle disabled:opacity-50 text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                {batchScanning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ScanEye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{batchScanning ? 'Scanning...' : 'AI Visual Scan'}</span>
              </button>

              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handleExportReportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV Report</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <p className="text-[11px] text-ink-muted">Total Audited</p>
              <p className="text-xl font-bold text-ink tabular-nums">{counts.total}</p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Safe (0–25)</p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {counts.safe}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">Review (26–60)</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {counts.review}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-rose-700 dark:text-rose-400">High Risk (61–100)</p>
              <p className="text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {counts.high}
              </p>
            </div>
          </div>
        </section>

        {/* Dedicated Other Images Upload Zone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(true);
          }}
          onDragLeave={() => setIsDraggingPhoto(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(false);
            if (e.dataTransfer.files?.length) void handleAddFiles(e.dataTransfer.files, 'photo_ai');
          }}
          className={`surface-card rounded-2xl p-4 sm:p-5 space-y-3 transition-colors ${
            isDraggingPhoto ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg border border-line bg-surface-subtle flex items-center justify-center shrink-0 text-ink-secondary">
                <ImagePlus className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Photo / AI Images Upload ({counts.photoCount})
                </h2>
                <p className="text-xs text-ink-muted">
                  সাধারণ JPG/PNG ছবি ও matching CSV এখানে ড্রপ করুন (EPS/Vector বাম পাশের প্যানেল থেকে দিন)।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png,.csv"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleAddFiles(e.target.files, 'photo_ai');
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
                  if (e.target.files?.length) void handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload JPG / PNG</span>
              </button>

              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Match CSV</span>
              </button>

              {sourceItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportFromWorkspace}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
                >
                  <span>Import 01. Tab ({sourceItems.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-medium text-ink whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manual</span>
              </button>
            </div>
          </div>

          {csvMatchNotice && (
            <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg px-3 py-2">
              {csvMatchNotice}
            </p>
          )}
        </section>

        {/* Manual Entry Panel */}
        {manualOpen && (
          <section className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Manual Metadata Entry</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close manual entry"
                className="p-1 rounded-lg hover:bg-surface-subtle text-ink-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <label className="sm:col-span-4 space-y-1">
                <span className="text-xs text-ink-muted">Type</span>
                <select
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value as CheckerAssetType)}
                  className="w-full h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="photo_ai">Photo / AI Image</option>
                  <option value="vector_pack">EPS / Vector Pack</option>
                </select>
              </label>
              <label className="sm:col-span-4 space-y-1">
                <span className="text-xs text-ink-muted">Filename</span>
                <input
                  type="text"
                  value={manualFilename}
                  onChange={(e) => setManualFilename(e.target.value)}
                  placeholder={manualType === 'vector_pack' ? 'icons_pack.eps' : 'desk_scene.jpg'}
                  className="w-full h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                />
              </label>
              <div className="sm:col-span-4 grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-xs text-ink-muted">Width</span>
                  <input
                    type="number"
                    value={manualWidth}
                    onChange={(e) => setManualWidth(e.target.value)}
                    className="w-full h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-ink-muted">Height</span>
                  <input
                    type="number"
                    value={manualHeight}
                    onChange={(e) => setManualHeight(e.target.value)}
                    className="w-full h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink tabular-nums"
                  />
                </label>
              </div>
              <label className="sm:col-span-12 space-y-1">
                <span className="text-xs text-ink-muted">Title</span>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Enter title..."
                  className="w-full h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
                />
              </label>
              <label className="sm:col-span-12 space-y-1">
                <span className="text-xs text-ink-muted">Keywords</span>
                <textarea
                  rows={2}
                  value={manualKeywords}
                  onChange={(e) => setManualKeywords(e.target.value)}
                  placeholder="comma, separated, keywords..."
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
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
                Add &amp; Check
              </button>
            </div>
          </section>
        )}

        {/* Filter Bar */}
        {entries.length > 0 && (
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-lg border border-line bg-surface-subtle w-fit">
              {(
                [
                  { id: 'all', label: `All (${counts.total})` },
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
                  placeholder="Search file or issue..."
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

        {/* Results: EPS / Vector Packs on one side, Other Images on the other side */}
        {entries.length === 0 ? (
          <section className="surface-card rounded-2xl p-10 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-ink-muted mx-auto" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">কোনো ফাইল এখনো যোগ করা হয়নি</h3>
            <p className="text-xs text-ink-muted max-w-md mx-auto">
              বাম পাশের প্যানেলে EPS / Vector Pack এবং উপরে সাধারণ JPG/PNG ইমেজ আপলোড করুন। রিস্কে থাকা ফাইলের নিচেই নতুন ইমেজ বানানোর ফিক্স প্রম্পট চলে আসবে।
            </p>
          </section>
        ) : filteredEntries.length === 0 ? (
          <section className="surface-card rounded-2xl p-8 text-center text-xs text-ink-muted">
            বর্তমান ফিল্টারে কোনো ফাইল পাওয়া যায়নি।
          </section>
        ) : (
          <div
            className={`grid gap-4 items-start ${
              photoEntries.length > 0 && vectorEntries.length > 0
                ? 'grid-cols-1 xl:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {photoEntries.length > 0 && (
              <section className="space-y-3 min-w-0">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Photo &amp; AI Images ({photoEntries.length})
                  </h2>
                </div>
                <div className="space-y-3">{photoEntries.map(renderEntryCard)}</div>
              </section>
            )}

            {vectorEntries.length > 0 && (
              <section className="space-y-3 min-w-0">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    EPS / Vector Packs ({vectorEntries.length})
                  </h2>
                </div>
                <div className="space-y-3">{vectorEntries.map(renderEntryCard)}</div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
