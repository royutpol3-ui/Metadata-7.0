import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Heart,
  HelpCircle,
  ImageDown,
  KeyRound,
  LayoutGrid,
  Layers,
  List,
  Loader2,
  Search,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AdobeTrackerApiError,
  ApifyAccountStatus,
  checkApifyStatus,
  DEFAULT_APIFY_ACTOR_ID,
  downloadAdobeAssetImage,
  getSavedApifyActor,
  getSavedApifyToken,
  LiveAdobeSearchResponse,
  saveApifyActor,
  saveApifyToken,
  searchLiveAdobeAssets,
} from '../services/adobeTrackerApi';
import {
  formatUploadAge,
  LiveAdobeAsset,
  parseAdobeTrackerQuery,
  TrackerAiFilter,
  TrackerContentType,
  TrackerSearchMode,
  TrackerSortBy,
} from '../utils/adobeTrackerParser';
import { type QuotaUpdate } from '../services/aiService';
import { copyTextToClipboard, downloadTextFile, escapeCsvCell } from '../utils/csvExporter';

interface LiveAdobeTrackerProps {
  onBeforeRun?: () => boolean;
  onQuotaUpdate?: (q: QuotaUpdate) => void;
  onQuotaExceeded?: (msg: string) => void;
  onRecordActivity?: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface WatchlistItem {
  id: string;
  label: string;
  query: string;
  kind: 'creator' | 'asset';
  downloads?: number | null;
  thumbnailUrl?: string;
  savedAt: number;
}

const RECENT_STORAGE_KEY = 'roy-metadata-pro:adobe-recent:v1';
const WATCHLIST_STORAGE_KEY = 'roy-metadata-pro:adobe-watchlist:v1';

const ACTOR_PRESETS = [
  { id: 'apimy~adobe-stock-scraper', label: 'apimy/adobe-stock-scraper (Recommended)' },
  { id: 'clearpath~adobe-stock-scraper', label: 'clearpath/adobe-stock-scraper' },
  { id: 'hyperbach~adobe-stock-scraper', label: 'hyperbach/adobe-stock-scraper' },
];

function loadRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

function loadWatchlist(): WatchlistItem[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch {
    return [];
  }
}

export function LiveAdobeTracker({
  onBeforeRun,
  onQuotaUpdate,
  onQuotaExceeded,
  onRecordActivity,
  onToast,
}: LiveAdobeTrackerProps) {
  // Search controls
  const [mode, setMode] = useState<TrackerSearchMode>('auto');
  const [queryInput, setQueryInput] = useState('');
  const [sortBy, setSortBy] = useState<TrackerSortBy>('most_downloaded');
  const [contentType, setContentType] = useState<TrackerContentType>('all');
  const [aiFilter, setAiFilter] = useState<TrackerAiFilter>('all');
  const [filesToLoad, setFilesToLoad] = useState<number>(20);
  const [localFilter, setLocalFilter] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Recent searches & Watchlist
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecent);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(loadWatchlist);
  const [watchlistOpen, setWatchlistOpen] = useState(false);

  // Apify API modal & live balance
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [apifyTokenDraft, setApifyTokenDraft] = useState(() => getSavedApifyToken());
  const [apifyActorDraft, setApifyActorDraft] = useState(() => getSavedApifyActor());
  const [showToken, setShowToken] = useState(false);
  const [checkingApi, setCheckingApi] = useState(false);
  const [apifyStatus, setApifyStatus] = useState<ApifyAccountStatus | null>(null);

  // Results state
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [response, setResponse] = useState<LiveAdobeSearchResponse | null>(null);
  const [lightboxAsset, setLightboxAsset] = useState<LiveAdobeAsset | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentSearches));
    } catch {
      // Ignore
    }
  }, [recentSearches]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore
    }
  }, [watchlist]);

  // Refresh Apify credit status on mount (silent if unconfigured)
  useEffect(() => {
    void checkApifyStatus()
      .then((s) => setApifyStatus(s))
      .catch(() => {
        // Silent initial check
      });
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const pushRecent = useCallback((label: string) => {
    setRecentSearches((prev) => [label, ...prev.filter((x) => x !== label)].slice(0, 10));
  }, []);

  const handleSaveAndVerifyApi = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedToken = apifyTokenDraft.trim();
    const cleanedActor = apifyActorDraft.trim().replace('/', '~') || DEFAULT_APIFY_ACTOR_ID;
    saveApifyToken(cleanedToken);
    saveApifyActor(cleanedActor);
    setApifyActorDraft(cleanedActor);

    if (!cleanedToken) {
      setApifyStatus({ ok: true, configured: false });
      onToast('Apify API Token মুছে ফেলা হয়েছে।', 'info');
      setApiModalOpen(false);
      return;
    }

    setCheckingApi(true);
    try {
      const status = await checkApifyStatus(cleanedToken);
      setApifyStatus(status);
      if (status.ok && status.configured) {
        onToast(
          status.remainingUsd !== null && status.remainingUsd !== undefined
            ? `Apify সংযুক্ত হয়েছে! বাকি ক্রেডিট: $${status.remainingUsd.toFixed(2)}`
            : 'Apify API Token সফলভাবে সেভ ও যাচাই হয়েছে!',
          'success'
        );
        setApiModalOpen(false);
      } else {
        onToast(status.message || 'Apify API Token সঠিক নয়।', 'error');
      }
    } catch {
      onToast('Apify সার্ভারের সাথে সংযোগ করা যায়নি।', 'error');
    } finally {
      setCheckingApi(false);
    }
  };

  const handleSearch = useCallback(
    async (explicitQuery?: string, explicitMode?: TrackerSearchMode) => {
      const raw = (explicitQuery ?? queryInput).trim();
      const activeMode = explicitMode ?? mode;
      const safeLimit = Math.max(1, Math.min(100, filesToLoad || 20));
      const parsed = parseAdobeTrackerQuery(raw, activeMode, { preferCreator: safeLimit > 1 });
      if (!parsed) {
        setSearchError(
          'সঠিক Contributor ID (যেমন 213371976 বা creator:213371976), Asset ID (যেমন 2259125823), Adobe URL বা Keyword দিন।'
        );
        return;
      }

      if (explicitQuery !== undefined) setQueryInput(raw);
      if (explicitMode !== undefined) setMode(explicitMode);

      if (onBeforeRun && !onBeforeRun()) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setSearching(true);
      setSearchError(null);
      setLocalFilter('');

      try {
        const res = await searchLiveAdobeAssets({
          query: raw,
          mode: activeMode,
          sortBy,
          contentType,
          aiFilter,
          limit: Math.max(1, Math.min(100, filesToLoad || 20)),
          actorId: apifyActorDraft,
          signal: controller.signal,
        });
        setResponse(res);
        if (res.quota && onQuotaUpdate) onQuotaUpdate(res.quota);
        else onRecordActivity?.();
        pushRecent(res.query.displayLabel);
        // Refresh credit balance silently after a live run
        void checkApifyStatus().then((s) => setApifyStatus(s));
        if (res.assets.length === 0) {
          onToast('এই ID বা ফিল্টারে কোনো ফাইল পাওয়া যায়নি। ফিল্টার পরিবর্তন করে আবার দেখুন।', 'info');
        } else {
          onToast(
            `${res.assets.length}টি ফাইল লোড হয়েছে • মোট ডাউনলোড: ${res.summary.totalDownloads.toLocaleString()}`,
            'success'
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          onToast('সার্চ বাতিল করা হয়েছে।', 'info');
          return;
        }
        const msg = err instanceof Error ? err.message : 'ডাটা লোড করা যায়নি।';
        setSearchError(msg);
        if (err instanceof AdobeTrackerApiError && err.code === 'APIFY_TOKEN_REQUIRED') {
          setApiModalOpen(true);
        } else if (err instanceof AdobeTrackerApiError && err.code === 'QUOTA_EXCEEDED' && onQuotaExceeded) {
          onQuotaExceeded(msg);
        } else {
          onToast(msg, 'error');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setSearching(false);
      }
    },
    [queryInput, mode, sortBy, contentType, aiFilter, filesToLoad, apifyActorDraft, pushRecent, onBeforeRun, onQuotaExceeded, onQuotaUpdate, onRecordActivity, onToast]
  );

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) {
        setQueryInput(text.trim());
        onToast('ক্লিপবোর্ড থেকে পেস্ট হয়েছে।', 'info');
      }
    } catch {
      onToast('ব্রাউজার ক্লিপবোর্ড পারমিশন দেয়নি; Ctrl+V দিয়ে পেস্ট করুন।', 'info');
    }
  };

  const handleClearTracker = () => {
    abortRef.current?.abort();
    setQueryInput('');
    setLocalFilter('');
    setSearchError(null);
    setResponse(null);
    setSortBy('most_downloaded');
    setContentType('all');
    setAiFilter('all');
    onToast('সার্চ ও রেজাল্ট ক্লিয়ার হয়েছে! নতুন ID বা Keyword লিখুন।', 'info');
  };

  const hasClearableTracker = Boolean(
    queryInput.trim() ||
      localFilter.trim() ||
      searchError ||
      response ||
      sortBy !== 'most_downloaded' ||
      contentType !== 'all' ||
      aiFilter !== 'all'
  );

  const toggleWatchlist = (item: Omit<WatchlistItem, 'savedAt'>) => {
    setWatchlist((prev) => {
      const exists = prev.some((x) => x.id === item.id);
      if (exists) {
        onToast('Watchlist থেকে সরানো হয়েছে।', 'info');
        return prev.filter((x) => x.id !== item.id);
      }
      onToast('Watchlist-এ সেভ হয়েছে!', 'success');
      return [{ ...item, savedAt: Date.now() }, ...prev];
    });
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 1500);
      onToast(`${label} কপি হয়েছে!`, 'success');
    }
  };

  const handleDownloadImage = async (asset: LiveAdobeAsset) => {
    if (!asset.thumbnailUrl) {
      onToast('এই ফাইলের কোনো ইমেজ প্রিভিউ নেই।', 'info');
      return;
    }
    const key = asset.id || asset.thumbnailUrl;
    setDownloadingId(key);
    try {
      const filename = await downloadAdobeAssetImage(asset.thumbnailUrl, asset);
      onToast(`${filename} ডাউনলোড হয়েছে!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ইমেজ ডাউনলোড করা যায়নি।', 'error');
    } finally {
      setDownloadingId((curr) => (curr === key ? null : curr));
    }
  };

  const visibleAssets = useMemo(() => {
    const list = response?.assets ?? [];
    const q = localFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.creatorName.toLowerCase().includes(q) ||
        a.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [response, localFilter]);

  const handleExportCsv = () => {
    if (visibleAssets.length === 0) return;
    const rows = [
      [
        'Asset ID',
        'Title',
        'Downloads',
        'Views',
        'Content Type',
        'AI / Human',
        'Upload Date',
        'Upload Age',
        'Creator ID',
        'Creator Name',
        'Keywords',
        'Adobe Stock URL',
      ],
      ...visibleAssets.map((a) => [
        a.id,
        a.title,
        a.downloads === null ? '' : String(a.downloads),
        a.views === null ? '' : String(a.views),
        a.contentType,
        a.isAi === true ? 'AI Generated' : a.isAi === false ? 'Human' : 'Unknown',
        a.creationDate,
        formatUploadAge(a.creationDate),
        a.creatorId,
        a.creatorName,
        a.keywords.join(', '),
        a.detailsUrl,
      ]),
    ];
    const body = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const tag = response?.query.displayLabel.replace(/[^a-zA-Z0-9_-]/g, '_') || 'assets';
    downloadTextFile(
      body,
      `adobe-live-tracker-${tag}-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
    onToast(`${visibleAssets.length}টি ইমেজের রিপোর্ট CSV আকারে ডাউনলোড হয়েছে!`, 'success');
  };

  const remainingUsd = apifyStatus?.remainingUsd;
  const isLowBalance = typeof remainingUsd === 'number' && remainingUsd < 5;
  const isCreatorWatched = Boolean(
    response?.query.kind === 'creator' &&
      response.query.creatorId &&
      watchlist.some((w) => w.id === `creator:${response.query.creatorId}`)
  );

  return (
    <div className="space-y-5">
      {/* Hero Title + Right Controls (Watchlist & Apify API) */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              LIVE PORTFOLIO INSPECTOR · REAL DOWNLOAD COUNTS
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
              Adobe Stock Asset &amp;{' '}
              <span className="bg-gradient-to-r from-cyan-500 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
                Live Download Tracker
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              যেকোনো অন্য Contributor ID, Asset ID, URL বা Keyword দিয়ে প্রতিটি ইমেজের আসল ডাউনলোড সংখ্যা আলাদাভাবে দেখুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWatchlistOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line bg-surface-subtle hover:border-accent text-xs font-semibold text-ink cursor-pointer"
            >
              <Heart className={`w-3.5 h-3.5 ${watchlist.length > 0 ? 'text-rose-400 fill-rose-400' : 'text-ink-muted'}`} />
              Watchlist ({watchlist.length})
            </button>
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                apifyStatus?.configured
                  ? isLowBalance
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25'
                    : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-accent/60 bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {apifyStatus?.configured
                ? typeof remainingUsd === 'number'
                  ? `Apify API · $${remainingUsd.toFixed(2)}${isLowBalance ? ' (Low)' : ''}`
                  : 'Apify API Connected'
                : 'Apify API সেট করুন'}
            </button>
          </div>
        </div>

        {/* Search Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearch();
          }}
          className="rounded-xl border border-line bg-canvas-deep/45 dark:bg-[#0d1226]/70 p-3 space-y-3"
        >
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
            <select
              aria-label="Search mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as TrackerSearchMode)}
              className="cosmic-input rounded-xl px-3 py-2.5 text-xs font-semibold text-ink md:w-40 shrink-0"
            >
              <option value="auto">Auto (ID / Keyword / URL)</option>
              <option value="creator">Creator ID</option>
              <option value="asset">Asset ID</option>
              <option value="url">Adobe URL</option>
            </select>

            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="যেমন: 213371976 (Creator ID), creator:213371976, Asset ID বা URL..."
                className="cosmic-input w-full rounded-xl pl-9 pr-28 py-2.5 text-xs sm:text-sm text-ink placeholder:text-ink-muted/65"
              />
              <div className="absolute right-2 flex items-center gap-1">
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => setQueryInput('')}
                    aria-label="Clear search query"
                    className="p-1 rounded-md text-ink-muted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-subtle border border-line hover:border-cyan-400/50 text-[11px] text-ink-muted hover:text-ink cursor-pointer transition-colors"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  Paste
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {searching ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  className="cosmic-cta flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer transition-all"
                >
                  <Search className="w-3.5 h-3.5" />
                  Search
                </button>
              )}
              {hasClearableTracker && !searching && (
                <button
                  type="button"
                  onClick={handleClearTracker}
                  title="সার্চ, ফিল্টার ও রেজাল্ট ক্লিয়ার করুন"
                  className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ক্লিয়ার
                </button>
              )}
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-teal-400/45 bg-teal-500/12 hover:bg-teal-500/22 text-teal-700 dark:text-teal-300 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                How to Work
              </button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line text-xs">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Sort By</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as TrackerSortBy)}
                className="cosmic-input rounded-lg px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="most_downloaded">Most Downloaded</option>
                <option value="most_recent">Newest First</option>
                <option value="popularity">Most Popular</option>
                <option value="relevance">Relevance</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-pink-300">Content Type</span>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as TrackerContentType)}
                className="cosmic-input rounded-lg px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="all">All Types</option>
                <option value="photo">Photos</option>
                <option value="vector">Vectors</option>
                <option value="illustration">Illustrations</option>
                <option value="video">Videos</option>
                <option value="template">Templates</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">AI / Human</span>
              <select
                value={aiFilter}
                onChange={(e) => setAiFilter(e.target.value as TrackerAiFilter)}
                className="cosmic-input rounded-lg px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="all">All (AI &amp; Human)</option>
                <option value="exclude">Human Only</option>
                <option value="only">AI Generated Only</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-ink-muted">Files to load</span>
              <input
                type="number"
                min={1}
                max={100}
                value={filesToLoad}
                onChange={(e) =>
                  setFilesToLoad(Math.max(1, Math.min(100, Number(e.target.value) || 20)))
                }
                className="cosmic-input w-16 rounded-lg px-2 py-1.5 text-xs font-mono text-ink"
              />
            </label>
          </div>

          {/* Recent Searches */}
          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-ink-muted mr-1">Recent Searches:</span>
                {recentSearches.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-mono text-ink"
                  >
                    <button
                      type="button"
                      onClick={() => void handleSearch(item, 'auto')}
                      className="hover:text-accent-text cursor-pointer"
                    >
                      {item}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecentSearches((prev) => prev.filter((x) => x !== item))}
                      aria-label={`Remove ${item}`}
                      className="text-ink-muted hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setRecentSearches([])}
                className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </div>
          )}
        </form>

        {searchError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
            <span>{searchError}</span>
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className="px-3 py-1 rounded-md bg-rose-500/20 border border-rose-400/50 text-rose-900 dark:text-rose-100 hover:bg-rose-500/30 text-[11px] font-semibold cursor-pointer"
            >
              Apify API সেটিংস খুলুন
            </button>
          </div>
        )}
      </section>

      {/* Watchlist Drawer */}
      {watchlistOpen && (
        <section className="rounded-xl border border-line bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-ink flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
              Saved Watchlist ({watchlist.length})
            </h3>
            <div className="flex items-center gap-2">
              {watchlist.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setWatchlist([]);
                    onToast('Watchlist ক্লিয়ার করা হয়েছে।', 'info');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  সব মুছুন
                </button>
              )}
              <button
                type="button"
                onClick={() => setWatchlistOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {watchlist.length === 0 ? (
            <p className="text-xs text-ink-muted">
              কোনো Contributor ID বা Asset এখনো Watchlist-এ যোগ করা হয়নি।
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {watchlist.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-subtle p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setWatchlistOpen(false);
                      void handleSearch(w.query, w.kind);
                    }}
                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    {w.thumbnailUrl ? (
                      <img
                        src={w.thumbnailUrl}
                        alt={w.label}
                        className="w-9 h-9 rounded object-cover border border-line shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-accent-soft flex items-center justify-center shrink-0">
                        <UserCheck className="w-4 h-4 text-accent-text" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">{w.label}</p>
                      <p className="text-[10px] font-mono text-ink-muted truncate">
                        {w.kind === 'creator' ? 'Portfolio' : `Downloads: ${w.downloads ?? '—'}`}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWatchlist((prev) => prev.filter((x) => x.id !== w.id))}
                    className="text-ink-muted hover:text-rose-400 cursor-pointer shrink-0"
                    aria-label="Remove from watchlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Loading Indicator */}
      {searching && (
        <div className="rounded-xl border border-accent/40 bg-surface py-12 px-4 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-accent-text animate-spin mx-auto" />
          <p className="text-sm font-semibold text-ink">
            Adobe Stock থেকে লাইভ ডাউনলোড ডাটা আনা হচ্ছে...
          </p>
          <p className="text-xs text-ink-muted">
            Apify Actor রান হতে সাধারণত ১০–৩৫ সেকেন্ড সময় লাগে। অনুগ্রহ করে অপেক্ষা করুন।
          </p>
        </div>
      )}

      {/* Results View */}
      {!searching && response && (
        <>
          {/* Summary KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl border border-line bg-surface p-4">
              <p className="text-[11px] text-ink-muted">মোট ইমেজ পাওয়া গেছে</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
                {response.summary.totalAssets}
                {response.meta && response.meta.requestedLimit > 1 && response.meta.requestedLimit !== response.summary.totalAssets && (
                  <span className="text-sm font-normal text-ink-muted"> / {response.meta.requestedLimit}</span>
                )}
              </p>
              <p className="text-[10px] font-mono text-accent-text truncate mt-0.5">
                {response.query.displayLabel}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/40 bg-surface p-4">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">মোট ডাউনলোড</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {response.summary.totalDownloads.toLocaleString()}
              </p>
              <p className="text-[10px] text-ink-muted mt-0.5">
                ভেরিফাইড ({response.summary.downloadsAvailableCount} টি ফাইল)
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <p className="text-[11px] text-ink-muted">গড় ডাউনলোড / ফাইল</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-accent-text mt-1">
                {response.summary.avgDownloads}
              </p>
              <p className="text-[10px] text-ink-muted mt-0.5">
                মোট ভিউ: {response.summary.totalViews.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/40 bg-surface p-4">
              <p className="text-[11px] text-amber-700 dark:text-amber-300">সর্বোচ্চ ডাউনলোড</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-1">
                {response.summary.topDownloads.toLocaleString()}
              </p>
              <p className="text-[10px] text-ink-muted mt-0.5">Top Performing Asset</p>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-xl border border-line bg-surface p-4">
              <p className="text-[11px] text-ink-muted">AI বনাম Human</p>
              <p className="text-lg font-bold font-mono tabular-nums text-ink mt-1.5">
                <span className="text-violet-700 dark:text-violet-300">{response.summary.aiCount} AI</span> ·{' '}
                <span className="text-emerald-700 dark:text-emerald-300">{response.summary.humanCount} Human</span>
              </p>
              <p className="text-[10px] font-mono text-ink-muted truncate mt-0.5">
                {response.actorId}
              </p>
            </div>
          </section>

          {response.meta &&
            (response.meta.creatorMismatchCount > 0 ||
              (response.summary.totalAssets > 0 &&
                response.meta.downloadsMissingCount === response.summary.totalAssets)) && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                {response.meta.creatorMismatchCount > 0 && (
                  <p>
                    সঠিক রিপোর্টের জন্য অন্য Creator-এর {response.meta.creatorMismatchCount}টি ভুল ফাইল বাদ দেওয়া হয়েছে।
                  </p>
                )}
                {response.summary.totalAssets > 0 &&
                  response.meta.downloadsMissingCount === response.summary.totalAssets && (
                    <p>
                      এই Apify Actor ({response.actorId}) ডাউনলোড সংখ্যা পাঠায়নি—তাই `N/A` দেখাচ্ছে। আসল ডাউনলোড সংখ্যার জন্য Apify API সেটিংস থেকে অন্য Actor (যেমন clearpath~adobe-stock-scraper) বাছুন।
                    </p>
                  )}
              </div>
            )}

          {/* Results Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={localFilter}
                  onChange={(e) => setLocalFilter(e.target.value)}
                  placeholder="ফলাফলের মধ্যে খুঁজুন (title / keyword / ID)..."
                  className="w-full rounded-lg border border-line bg-surface pl-8 pr-3 py-1.5 text-xs text-ink"
                />
              </div>
              {response.query.kind === 'creator' && response.query.creatorId && (
                <button
                  type="button"
                  onClick={() =>
                    toggleWatchlist({
                      id: `creator:${response.query.creatorId}`,
                      label: `Creator ${response.query.creatorId}`,
                      query: `creator:${response.query.creatorId}`,
                      kind: 'creator',
                      downloads: response.summary.totalDownloads,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isCreatorWatched
                      ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : 'border-line bg-surface text-ink hover:border-accent'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isCreatorWatched ? 'fill-rose-400' : ''}`} />
                  {isCreatorWatched ? 'Saved' : 'Save Creator'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'grid' ? 'bg-accent text-accent-ink' : 'text-ink-muted'
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'table' ? 'bg-accent text-accent-ink' : 'text-ink-muted'
                  }`}
                  aria-label="Table view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={visibleAssets.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent-soft hover:bg-accent-soft-hover disabled:opacity-40 text-xs font-semibold text-ink cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-accent-text" />
                CSV Export ({visibleAssets.length})
              </button>

              <button
                type="button"
                onClick={handleClearTracker}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                রেজাল্ট ক্লিয়ার
              </button>
            </div>
          </div>

          {/* Individual Assets Grid */}
          {visibleAssets.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface py-10 text-center text-xs text-ink-muted">
              কোনো ইমেজ মেলেনি। সার্চ ফিল্টার পরিবর্তন করে আবার দেখুন।
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visibleAssets.map((asset, idx) => {
                const watched = watchlist.some((w) => w.id === `asset:${asset.id}`);
                const uploadAge = formatUploadAge(asset.creationDate);
                const dlKey = asset.id || asset.thumbnailUrl;
                const isDownloading = downloadingId === dlKey;
                return (
                  <article
                    key={`${asset.id}-${idx}`}
                    className="rounded-xl border border-line bg-surface overflow-hidden flex flex-col hover:border-accent/70 transition-colors"
                  >
                    <div
                      onClick={() => setLightboxAsset(asset)}
                      className="relative aspect-[4/3] bg-surface-subtle cursor-pointer overflow-hidden"
                    >
                      {asset.thumbnailUrl ? (
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-ink-muted">
                          No Preview
                        </div>
                      )}
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 backdrop-blur-xs border border-emerald-400/50 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-300">
                        <Download className="w-3 h-3" />
                        {asset.downloads !== null ? asset.downloads.toLocaleString() : 'N/A'}
                      </span>
                      {asset.isAi !== null && (
                        <span
                          className={`absolute top-2 right-2 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            asset.isAi
                              ? 'bg-purple-600/90 text-white'
                              : 'bg-sky-600/90 text-white'
                          }`}
                        >
                          {asset.isAi ? 'AI' : 'Human'}
                        </span>
                      )}
                      <span className="absolute bottom-2 left-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-mono text-white">
                        {asset.contentType}
                      </span>
                      {asset.views !== null && (
                        <span className="absolute bottom-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-mono text-white/90">
                          👁 {asset.views.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void handleCopyText(`id-${asset.id}`, asset.id, 'Asset ID')}
                          className="inline-flex items-center gap-1 font-mono text-accent-text hover:opacity-80 cursor-pointer shrink-0"
                        >
                          {copiedId === `id-${asset.id}` ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          #{asset.id || '—'}
                        </button>
                        <span className="font-mono text-ink-muted truncate">
                          {asset.creationDate || '—'}
                        </span>
                      </div>

                      {uploadAge && (
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-0.5 w-fit">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>আপলোড: {uploadAge}</span>
                        </div>
                      )}

                      <h3 className="text-xs font-semibold text-ink line-clamp-2 leading-snug">
                        {asset.title}
                      </h3>

                      {asset.creatorId && (
                        <button
                          type="button"
                          onClick={() => void handleSearch(`creator:${asset.creatorId}`, 'creator')}
                          className="text-left text-[11px] font-mono text-ink-muted hover:text-accent-text truncate cursor-pointer"
                        >
                          Creator: {asset.creatorName ? `${asset.creatorName} ` : ''}({asset.creatorId})
                        </button>
                      )}

                      {asset.keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {asset.keywords.slice(0, 5).map((kw) => (
                            <span
                              key={kw}
                              className="rounded bg-surface-subtle border border-line px-1.5 py-0.5 text-[10px] text-ink-muted"
                            >
                              {kw}
                            </span>
                          ))}
                          {asset.keywords.length > 5 && (
                            <span className="text-[10px] text-ink-muted px-1 py-0.5">
                              +{asset.keywords.length - 5}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-2 border-t border-line space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={!asset.title}
                            onClick={() =>
                              void handleCopyText(`title-${asset.id}`, asset.title, 'Title')
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-surface-subtle border border-line hover:border-accent disabled:opacity-40 text-[11px] font-medium text-ink cursor-pointer"
                          >
                            {copiedId === `title-${asset.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Title
                          </button>
                          <button
                            type="button"
                            disabled={asset.keywords.length === 0}
                            onClick={() =>
                              void handleCopyText(
                                `kw-${asset.id}`,
                                asset.keywords.join(', '),
                                'Keywords'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-surface-subtle border border-line hover:border-accent disabled:opacity-40 text-[11px] font-medium text-ink cursor-pointer"
                          >
                            {copiedId === `kw-${asset.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Keywords
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            disabled={!asset.thumbnailUrl || isDownloading}
                            onClick={() => void handleDownloadImage(asset)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-accent-soft border border-accent/45 hover:bg-accent hover:text-accent-ink disabled:opacity-40 text-[11px] font-semibold text-accent-text transition-colors cursor-pointer"
                          >
                            {isDownloading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ImageDown className="w-3.5 h-3.5" />
                            )}
                            {isDownloading ? 'নামছে...' : 'Download Image'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toggleWatchlist({
                                id: `asset:${asset.id}`,
                                label: asset.title.slice(0, 48),
                                query: asset.id,
                                kind: 'asset',
                                downloads: asset.downloads,
                                thumbnailUrl: asset.thumbnailUrl,
                              })
                            }
                            title="Save to Watchlist"
                            className={`p-1.5 rounded-md border cursor-pointer ${
                              watched
                                ? 'border-rose-500/50 bg-rose-500/15 text-rose-400'
                                : 'border-line bg-surface-subtle text-ink-muted hover:text-rose-400'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${watched ? 'fill-rose-400' : ''}`} />
                          </button>
                          <a
                            href={asset.detailsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open on Adobe Stock"
                            className="p-1.5 rounded-md border border-line bg-surface-subtle text-ink-muted hover:text-accent-text"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th className="py-2.5 px-3">Image</th>
                    <th className="py-2.5 px-3">Asset ID</th>
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3 text-right">Downloads</th>
                    <th className="py-2.5 px-3 text-right">Views</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">AI</th>
                    <th className="py-2.5 px-3">Uploaded</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {visibleAssets.map((asset, idx) => {
                    const uploadAge = formatUploadAge(asset.creationDate);
                    const dlKey = asset.id || asset.thumbnailUrl;
                    const isDownloading = downloadingId === dlKey;
                    return (
                    <tr key={`${asset.id}-${idx}`} className="hover:bg-surface-subtle/70">
                      <td className="py-2 px-3">
                        {asset.thumbnailUrl ? (
                          <img
                            src={asset.thumbnailUrl}
                            alt={asset.title}
                            onClick={() => setLightboxAsset(asset)}
                            className="w-12 h-9 rounded object-cover border border-line cursor-pointer"
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-accent-text whitespace-nowrap">
                        #{asset.id}
                      </td>
                      <td className="py-2 px-3 max-w-xs truncate text-ink" title={asset.title}>
                        {asset.title}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {asset.downloads !== null ? asset.downloads.toLocaleString() : 'N/A'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-ink-muted tabular-nums">
                        {asset.views !== null ? asset.views.toLocaleString() : '—'}
                      </td>
                      <td className="py-2 px-3 text-ink-muted whitespace-nowrap">
                        {asset.contentType}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {asset.isAi === true ? (
                          <span className="text-purple-600 dark:text-purple-300 font-semibold">AI</span>
                        ) : asset.isAi === false ? (
                          <span className="text-teal-700 dark:text-teal-300">Human</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {uploadAge ? (
                          <div className="leading-tight">
                            <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              {uploadAge}
                            </span>
                            <span className="block text-[10px] font-mono text-ink-muted">
                              {asset.creationDate}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-ink-muted">{asset.creationDate || '—'}</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!asset.title}
                            onClick={() =>
                              void handleCopyText(`tbl-title-${asset.id}`, asset.title, 'Title')
                            }
                            title="Copy Title"
                            className="px-1.5 py-1 rounded border border-line bg-surface-subtle hover:border-accent disabled:opacity-40 text-[10px] text-ink cursor-pointer"
                          >
                            {copiedId === `tbl-title-${asset.id}` ? '✓ Title' : 'Title'}
                          </button>
                          <button
                            type="button"
                            disabled={asset.keywords.length === 0}
                            onClick={() =>
                              void handleCopyText(
                                `tbl-kw-${asset.id}`,
                                asset.keywords.join(', '),
                                'Keywords'
                              )
                            }
                            title="Copy Keywords"
                            className="px-1.5 py-1 rounded border border-line bg-surface-subtle hover:border-accent disabled:opacity-40 text-[10px] text-ink cursor-pointer"
                          >
                            {copiedId === `tbl-kw-${asset.id}` ? '✓ KW' : 'KW'}
                          </button>
                          <button
                            type="button"
                            disabled={!asset.thumbnailUrl || isDownloading}
                            onClick={() => void handleDownloadImage(asset)}
                            title="Download Preview Image"
                            className="p-1 rounded border border-accent/45 bg-accent-soft text-accent-text hover:bg-accent hover:text-accent-ink disabled:opacity-40 cursor-pointer"
                          >
                            {isDownloading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ImageDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={asset.detailsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open on Adobe Stock"
                            className="p-1 rounded border border-line bg-surface-subtle text-ink-muted hover:text-accent-text"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Empty Feature Cards (matching screenshot) */}
      {!searching && !response && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-accent-soft flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-accent-text" />
            </div>
            <h3 className="text-sm font-bold text-ink">Real Download Velocity</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              যেকোনো অন্য Contributor ID বা Asset ID বসিয়ে প্রতিটি ইমেজের আসল ডাউনলোড সংখ্যা ও ভিউ আলাদা আলাদাভাবে দেখুন।
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-accent-soft flex items-center justify-center">
              <Layers className="w-4 h-4 text-accent-text" />
            </div>
            <h3 className="text-sm font-bold text-ink">Side Filter Controls</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              Photo, Vector, Illustration, Video, AI বনাম Human এবং Most Downloaded / Newest ফিল্টার দিয়ে সেরা ফাইলগুলো বের করুন।
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-accent-soft flex items-center justify-center">
              <Database className="w-4 h-4 text-accent-text" />
            </div>
            <h3 className="text-sm font-bold text-ink">Batch CSV Export</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              এক ক্লিকেই প্রতিটি ফাইলের Title, Keywords, Downloads, Views ও URL সরাসরি Excel / CSV ফাইলে ডাউনলোড করুন।
            </p>
          </div>
        </section>
      )}

      {/* Apify API Token Setup Modal */}
      {apiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setApiModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveAndVerifyApi}
            className="w-full max-w-lg rounded-2xl border border-line bg-surface p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-ink flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-accent-text" />
                  Apify API Token সেটিংস
                </h3>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  আপনার টোকেনটি শুধু আপনার ব্রাউজারে সেভ থাকে এবং Adobe Stock থেকে লাইভ ডাউনলোড সংখ্যা আনতে ব্যবহৃত হয়।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApiModalOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {apifyStatus?.configured && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                <span>
                  সংযুক্ত: <strong>{apifyStatus.username || 'Apify Account'}</strong> ({apifyStatus.planName})
                </span>
                {typeof remainingUsd === 'number' && (
                  <span className="font-mono font-bold">
                    বাকি: ${remainingUsd.toFixed(2)}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                  Apify Personal API Token
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={apifyTokenDraft}
                    onChange={(e) => setApifyTokenDraft(e.target.value)}
                    placeholder="apify_api_xxxxxxxxxxxxxxxxxxxx"
                    className="w-full rounded-lg border border-line bg-surface-subtle pl-3 pr-10 py-2 text-xs font-mono text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    aria-label="Toggle token visibility"
                  >
                    {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[10.5px] text-ink-muted mt-1">
                  টোকেন পেতে:{' '}
                  <a
                    href="https://console.apify.com/settings/integrations"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-text hover:underline"
                  >
                    console.apify.com → Settings → API &amp; Integrations
                  </a>
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                  Adobe Stock Apify Actor
                </label>
                <select
                  value={
                    ACTOR_PRESETS.some((p) => p.id === apifyActorDraft) ? apifyActorDraft : 'custom'
                  }
                  onChange={(e) => {
                    if (e.target.value !== 'custom') setApifyActorDraft(e.target.value);
                  }}
                  className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs text-ink mb-2"
                >
                  {ACTOR_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                  <option value="custom">Custom Actor ID</option>
                </select>
                <input
                  type="text"
                  value={apifyActorDraft}
                  onChange={(e) => setApifyActorDraft(e.target.value)}
                  placeholder="apimy~adobe-stock-scraper"
                  className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 text-xs font-mono text-ink"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setApiModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-line text-xs text-ink-muted hover:text-ink cursor-pointer"
              >
                বন্ধ করুন
              </button>
              <button
                type="submit"
                disabled={checkingApi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-ink text-xs font-bold cursor-pointer"
              >
                {checkingApi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Save &amp; Check Balance
              </button>
            </div>
          </form>
        </div>
      )}

      {/* How to Work Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-5 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">কীভাবে ব্যবহার করবেন?</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-ink-secondary list-decimal list-inside leading-relaxed">
              <li>
                উপরে <strong className="text-accent-text">Apify API</strong> বাটনে ক্লিক করে আপনার Apify অ্যাকাউন্টের API Token বসান ও ক্রেডিট চেক করুন।
              </li>
              <li>
                অন্য কারো পোর্টফোলিও দেখতে সার্চ বক্সে লিখুন{' '}
                <code className="font-mono text-amber-700 dark:text-amber-300">creator:213371976</code> অথবা তার Adobe Stock contributor লিংক পেস্ট করুন।
              </li>
              <li>
                নির্দিষ্ট একটি ইমেজ দেখতে শুধু Asset ID (যেমন{' '}
                <code className="font-mono text-amber-700 dark:text-amber-300">2259125823</code>) দিন, অথবা নিশ খুঁজতে যেকোনো Keyword লিখুন।
              </li>
              <li>
                <strong>Files to load</strong>-এ কম সংখ্যা (যেমন ১০ বা ২০) দিলে Apify ক্রেডিট কম খরচ হবে এবং রেজাল্ট দ্রুত আসবে।
              </li>
              <li>
                রেজাল্ট আসার পর প্রতিটি ইমেজের ডাউনলোড সংখ্যা আলাদা দেখতে পাবেন এবং <strong>CSV Export</strong> দিয়ে সব Excel-এ নিতে পারবেন।
              </li>
            </ol>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 rounded-lg bg-accent text-accent-ink text-xs font-bold cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Asset Lightbox Modal */}
      {lightboxAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxAsset(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-surface p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-mono text-accent-text">
                  Asset #{lightboxAsset.id} · {lightboxAsset.contentType}
                </p>
                <div className="flex items-start gap-2">
                  <h3 className="text-sm font-bold text-ink">{lightboxAsset.title}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        `lb-title-${lightboxAsset.id}`,
                        lightboxAsset.title,
                        'Title'
                      )
                    }
                    className="shrink-0 inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle hover:border-accent px-2 py-0.5 text-[10.5px] font-semibold text-ink cursor-pointer"
                  >
                    {copiedId === `lb-title-${lightboxAsset.id}` ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy Title
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxAsset(null)}
                className="text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {lightboxAsset.thumbnailUrl && (
              <img
                src={lightboxAsset.thumbnailUrl}
                alt={lightboxAsset.title}
                className="w-full max-h-[380px] object-contain rounded-xl bg-surface-subtle border border-line"
              />
            )}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5">
                <p className="text-[10px] text-emerald-700 dark:text-emerald-300">Downloads</p>
                <p className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300">
                  {lightboxAsset.downloads !== null ? lightboxAsset.downloads.toLocaleString() : 'N/A'}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-surface-subtle p-2.5">
                <p className="text-[10px] text-ink-muted">Views</p>
                <p className="text-lg font-bold font-mono text-ink">
                  {lightboxAsset.views !== null ? lightboxAsset.views.toLocaleString() : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5">
                <p className="text-[10px] text-amber-700 dark:text-amber-300">Upload Date</p>
                <p className="text-xs font-bold font-mono text-ink mt-1">
                  {lightboxAsset.creationDate || '—'}
                </p>
                {formatUploadAge(lightboxAsset.creationDate) && (
                  <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
                    {formatUploadAge(lightboxAsset.creationDate)}
                  </p>
                )}
              </div>
            </div>
            {lightboxAsset.keywords.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-ink-muted">
                    Keywords ({lightboxAsset.keywords.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        `lb-kw-${lightboxAsset.id}`,
                        lightboxAsset.keywords.join(', '),
                        'Keywords'
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text hover:underline cursor-pointer"
                  >
                    {copiedId === `lb-kw-${lightboxAsset.id}` ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    সব কপি করুন
                  </button>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed bg-surface-subtle border border-line rounded-lg p-3">
                  {lightboxAsset.keywords.join(', ')}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
              {lightboxAsset.creatorId ? (
                <button
                  type="button"
                  onClick={() => {
                    const cid = lightboxAsset.creatorId;
                    setLightboxAsset(null);
                    void handleSearch(`creator:${cid}`, 'creator');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-line hover:border-accent text-xs font-semibold text-ink cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-accent-text" />
                  এই Creator-এর সব ফাইল
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                {lightboxAsset.thumbnailUrl && (
                  <button
                    type="button"
                    disabled={downloadingId === (lightboxAsset.id || lightboxAsset.thumbnailUrl)}
                    onClick={() => void handleDownloadImage(lightboxAsset)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent-soft border border-accent/45 hover:bg-accent hover:text-accent-ink disabled:opacity-50 text-accent-text text-xs font-bold transition-colors cursor-pointer"
                  >
                    {downloadingId === (lightboxAsset.id || lightboxAsset.thumbnailUrl) ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageDown className="w-3.5 h-3.5" />
                    )}
                    ইমেজ ডাউনলোড
                  </button>
                )}
                <a
                  href={lightboxAsset.detailsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-accent-ink text-xs font-bold"
                >
                  Adobe Stock-এ খুলুন
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
