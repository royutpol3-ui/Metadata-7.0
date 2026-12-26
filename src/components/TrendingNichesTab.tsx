import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchTrendingStockNiches,
  generateNichePrompts,
  QuotaExceededError,
  type QuotaUpdate,
  type TrendingNichesResponse,
} from '../services/aiService';
import type {
  NicheAssetType,
  NichePromptItem,
  TrendAssetFilter,
  TrendWindowDays,
  TrendingNicheItem,
} from '../utils/trendingNiches';

interface TrendingNichesTabProps {
  userId?: string;
  userApiKey: string;
  onOpenApiKeyModal?: () => void;
  onQuotaUpdate: (quota: QuotaUpdate) => void;
  onQuotaExceeded: (message: string) => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const WINDOW_OPTIONS: Array<{ value: TrendWindowDays; label: string; sub: string }> = [
  { value: 30, label: '৩০ দিন', sub: 'Last 30d' },
  { value: 60, label: '৬০ দিন', sub: 'Last 60d' },
  { value: 180, label: '১৮০ দিন', sub: 'Last 180d' },
];

const ASSET_FILTER_OPTIONS: Array<{ value: TrendAssetFilter; label: string }> = [
  { value: 'all', label: 'সব ফরম্যাট' },
  { value: 'photo', label: 'Photo' },
  { value: 'vector', label: 'Vector' },
  { value: 'video', label: 'Video' },
];

const PROMPT_MEDIUM_OPTIONS: Array<{ value: NicheAssetType; label: string }> = [
  { value: 'photo', label: 'Photo' },
  { value: 'vector', label: 'Vector' },
  { value: 'video', label: 'Video' },
];

const DEMAND_BADGE: Record<
  TrendingNicheItem['demandLevel'],
  { label: string; className: string }
> = {
  high: {
    label: 'উচ্চ চাহিদা',
    className:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  rising: {
    label: 'দ্রুত বাড়ছে',
    className: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/35',
  },
  steady: {
    label: 'স্থিতিশীল',
    className: 'bg-slate-500/10 text-ink-secondary border-line',
  },
};

const COMP_BADGE: Record<
  TrendingNicheItem['competitionLevel'],
  { label: string; className: string }
> = {
  low: {
    label: 'কম প্রতিযোগিতা',
    className:
      'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/35',
  },
  medium: {
    label: 'মাঝারি প্রতিযোগিতা',
    className: 'bg-amber-500/12 text-amber-800 dark:text-amber-200 border-amber-500/35',
  },
  high: {
    label: 'বেশি প্রতিযোগিতা',
    className: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
};

const TREND_CLIENT_CACHE_KEY = 'roy-metadata-pro:trending-niches-cache:v2';
const PROMPT_CLIENT_CACHE_KEY = 'roy-metadata-pro:niche-prompts-cache:v2';
const CLIENT_CACHE_TTL_MS = 2 * 60 * 60 * 1000;

interface CachedTrendEntry {
  savedAt: number;
  data: TrendingNichesResponse;
}

interface CachedPromptEntry {
  savedAt: number;
  prompts: NichePromptItem[];
}

function getLocalTodayKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function makeTrendCacheKey(windowDays: TrendWindowDays, assetFilter: TrendAssetFilter, focusTopic: string): string {
  return `${getLocalTodayKey()}|${windowDays}|${assetFilter}|${focusTopic.trim().toLowerCase()}`;
}

function makeUniqueNonce(): number {
  try {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return (arr[0] ^ Date.now()) >>> 0;
  } catch {
    return (Date.now() + Math.floor(Math.random() * 1_000_000)) >>> 0;
  }
}

function readJsonCache<T>(storageKey: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeJsonCache<T>(storageKey: string, map: Record<string, T>): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function TrendingNichesTab({
  userId,
  userApiKey,
  onOpenApiKeyModal,
  onQuotaUpdate,
  onQuotaExceeded,
  onToast,
}: TrendingNichesTabProps) {
  const userScope = (userId || 'anon').slice(0, 32);
  const [windowDays, setWindowDays] = useState<TrendWindowDays>(30);
  const [assetFilter, setAssetFilter] = useState<TrendAssetFilter>('all');
  const [focusTopic, setFocusTopic] = useState('');

  const [analysis, setAnalysis] = useState<TrendingNichesResponse | null>(() => {
    const all = readJsonCache<CachedTrendEntry>(TREND_CLIENT_CACHE_KEY);
    const hit = all[makeTrendCacheKey(30, 'all', '')];
    return hit && Date.now() - hit.savedAt < CLIENT_CACHE_TTL_MS ? hit.data : null;
  });
  const [loadingTrends, setLoadingTrends] = useState(false);
  const [trendError, setTrendError] = useState('');

  const [selectedNiche, setSelectedNiche] = useState<TrendingNicheItem | null>(null);
  const [promptMedium, setPromptMedium] = useState<NicheAssetType>('photo');
  const [prompts, setPrompts] = useState<NichePromptItem[]>([]);
  const [loadingPrompts, setLoadingPrompts] = useState(false);
  const [promptError, setPromptError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Persist 5 unique prompts per user+niche+medium in memory + localStorage for instant switching without cross-user leakage
  const promptCacheRef = useRef<Map<string, NichePromptItem[]>>(new Map());
  const seenTitlesByNicheRef = useRef<Map<string, string[]>>(new Map());
  const trendCacheRef = useRef<Map<string, TrendingNichesResponse>>(new Map());
  const trendAbortRef = useRef<AbortController | null>(null);
  const promptAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const savedTrends = readJsonCache<CachedTrendEntry>(TREND_CLIENT_CACHE_KEY);
    const now = Date.now();
    for (const [k, v] of Object.entries(savedTrends)) {
      if (v && now - v.savedAt < CLIENT_CACHE_TTL_MS && v.data?.niches?.length) {
        trendCacheRef.current.set(k, v.data);
      }
    }
    const savedPrompts = readJsonCache<CachedPromptEntry>(PROMPT_CLIENT_CACHE_KEY);
    for (const [k, v] of Object.entries(savedPrompts)) {
      if (k.startsWith(`${userScope}|`) && v && now - v.savedAt < CLIENT_CACHE_TTL_MS && Array.isArray(v.prompts)) {
        promptCacheRef.current.set(k, v.prompts);
      }
    }
    return () => {
      trendAbortRef.current?.abort();
      promptAbortRef.current?.abort();
    };
  }, [userScope]);

  const loadPromptsForNiche = useCallback(
    async (
      niche: TrendingNicheItem,
      medium: NicheAssetType,
      options?: { forceNew?: boolean; previousTitles?: string[] }
    ) => {
      const cacheKey = `${userScope}|${niche.id}|${medium}`;
      const historyKey = `${userScope}|${niche.name.toLowerCase()}|${medium}`;
      if (!options?.forceNew) {
        const hit = promptCacheRef.current.get(cacheKey);
        if (hit && hit.length > 0) {
          setPromptError('');
          setPrompts(hit);
          setLoadingPrompts(false);
          return;
        }
      }

      if (userApiKey.trim().length < 20) {
        onToast('প্রম্পট তৈরি করতে প্রথমে আপনার ফ্রি Google API Key বসান!', 'info');
        onOpenApiKeyModal?.();
        return;
      }

      promptAbortRef.current?.abort();
      const controller = new AbortController();
      promptAbortRef.current = controller;

      setLoadingPrompts(true);
      setPromptError('');
      if (options?.forceNew) {
        setPrompts([]);
      }

      const historyPrev = seenTitlesByNicheRef.current.get(historyKey) ?? [];
      const mergedPrev = Array.from(
        new Set([...(options?.previousTitles ?? []), ...historyPrev])
      ).slice(-20);

      try {
        const result = await generateNichePrompts({
          nicheName: niche.name,
          nicheCategory: niche.category,
          marketSignal: niche.marketSignal,
          keywords: niche.keywords,
          windowDays: analysis?.windowDays ?? windowDays,
          assetType: medium,
          previousTitles: mergedPrev,
          variationNonce: makeUniqueNonce(),
          userSeed: userScope,
          userApiKey,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const nextHistory = Array.from(
          new Set([...mergedPrev, ...result.prompts.map((p) => p.title)])
        ).slice(-25);
        seenTitlesByNicheRef.current.set(historyKey, nextHistory);
        promptCacheRef.current.set(cacheKey, result.prompts);
        const promptStore = readJsonCache<CachedPromptEntry>(PROMPT_CLIENT_CACHE_KEY);
        promptStore[cacheKey] = { savedAt: Date.now(), prompts: result.prompts };
        const pKeys = Object.keys(promptStore);
        if (pKeys.length > 40) delete promptStore[pKeys[0]];
        writeJsonCache(PROMPT_CLIENT_CACHE_KEY, promptStore);
        setPrompts(result.prompts);
        if (result.quota) onQuotaUpdate(result.quota);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof QuotaExceededError) {
          onQuotaExceeded(err.message);
          setPromptError(err.message);
          return;
        }
        setPromptError(
          err instanceof Error ? err.message : '৫টি প্রম্পট তৈরি করা যায়নি। আবার চেষ্টা করুন।'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPrompts(false);
        }
      }
    },
    [analysis?.windowDays, onOpenApiKeyModal, onQuotaExceeded, onQuotaUpdate, onToast, userApiKey, userScope, windowDays]
  );

  const handleAnalyze = useCallback(
    async (opts?: { overrideWindow?: TrendWindowDays; overrideFilter?: TrendAssetFilter; forceRefresh?: boolean }) => {
      const targetWindow = opts?.overrideWindow ?? windowDays;
      const targetFilter = opts?.overrideFilter ?? assetFilter;
      const cacheKey = makeTrendCacheKey(targetWindow, targetFilter, focusTopic);

      if (!opts?.forceRefresh) {
        const memHit = trendCacheRef.current.get(cacheKey);
        if (memHit && memHit.niches.length > 0) {
          setTrendError('');
          setAnalysis({ ...memHit, cached: true });
          setSelectedNiche(null);
          setPrompts([]);
          setPromptError('');
          return;
        }
      }

      if (userApiKey.trim().length < 20) {
        onToast('ট্রেন্ডিং নিস আনতে প্রথমে আপনার ফ্রি Google API Key বসান!', 'info');
        onOpenApiKeyModal?.();
        return;
      }

      trendAbortRef.current?.abort();
      const controller = new AbortController();
      trendAbortRef.current = controller;

      setLoadingTrends(true);
      setTrendError('');

      try {
        const res = await fetchTrendingStockNiches({
          windowDays: targetWindow,
          assetFilter: targetFilter,
          focusTopic: focusTopic.trim(),
          forceRefresh: Boolean(opts?.forceRefresh),
          userApiKey,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        trendCacheRef.current.set(cacheKey, res);
        const trendStore = readJsonCache<CachedTrendEntry>(TREND_CLIENT_CACHE_KEY);
        trendStore[cacheKey] = { savedAt: Date.now(), data: res };
        const tKeys = Object.keys(trendStore);
        if (tKeys.length > 20) delete trendStore[tKeys[0]];
        writeJsonCache(TREND_CLIENT_CACHE_KEY, trendStore);
        setAnalysis(res);
        setSelectedNiche(null);
        setPrompts([]);
        setPromptError('');
        if (res.quota) onQuotaUpdate(res.quota);
        onToast(
          `${targetWindow} দিনের ${res.niches.length}টি ট্রেন্ডিং নিস পাওয়া গেছে — যেকোনো নিসে ক্লিক করুন।`,
          'success'
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof QuotaExceededError) {
          onQuotaExceeded(err.message);
          setTrendError(err.message);
          return;
        }
        setTrendError(
          err instanceof Error ? err.message : 'মার্কেট এনালাইসিস করা যায়নি। আবার চেষ্টা করুন।'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingTrends(false);
        }
      }
    },
    [assetFilter, focusTopic, onQuotaExceeded, onQuotaUpdate, onToast, userApiKey, windowDays]
  );

  const handleSelectNiche = (niche: TrendingNicheItem) => {
    setSelectedNiche(niche);
    const defaultMedium: NicheAssetType =
      assetFilter !== 'all'
        ? assetFilter
        : niche.bestAssetTypes[0] ?? 'photo';
    setPromptMedium(defaultMedium);
    void loadPromptsForNiche(niche, defaultMedium);
  };

  const handleSwitchPromptMedium = (medium: NicheAssetType) => {
    setPromptMedium(medium);
    if (selectedNiche) {
      void loadPromptsForNiche(selectedNiche, medium);
    }
  };

  const handleRegeneratePrompts = () => {
    if (!selectedNiche) return;
    const prev = prompts.map((p) => p.title);
    void loadPromptsForNiche(selectedNiche, promptMedium, {
      forceNew: true,
      previousTitles: prev,
    });
  };

  const handleCopyPrompt = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onToast('প্রম্পট কপি হয়েছে!', 'success');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1800);
    } catch {
      onToast('কপি করা যায়নি, ম্যানুয়ালি সিলেক্ট করে কপি করুন।', 'info');
    }
  };

  const handleCopyAllPrompts = async () => {
    if (prompts.length === 0) return;
    const joined = prompts
      .map((p, idx) => `${idx + 1}. ${p.title} (${p.aspectRatio})\n${p.prompt}`)
      .join('\n\n');
    await handleCopyPrompt('__all__', joined);
  };

  const handleClearPrompts = () => {
    promptAbortRef.current?.abort();
    setLoadingPrompts(false);
    setPrompts([]);
    setPromptError('');
    setSelectedNiche(null);
  };

  const handleClearAll = () => {
    trendAbortRef.current?.abort();
    promptAbortRef.current?.abort();
    promptCacheRef.current.clear();
    trendCacheRef.current.clear();
    try {
      window.localStorage.removeItem(TREND_CLIENT_CACHE_KEY);
      window.localStorage.removeItem(PROMPT_CLIENT_CACHE_KEY);
    } catch {
      // Ignore
    }
    setLoadingTrends(false);
    setLoadingPrompts(false);
    setAnalysis(null);
    setFocusTopic('');
    setTrendError('');
    setSelectedNiche(null);
    setPrompts([]);
    setPromptError('');
    setCopiedId(null);
    onToast('ট্রেন্ডিং নিস ও প্রম্পট ক্লিয়ার হয়েছে।', 'success');
  };

  const hasContent = Boolean(analysis || focusTopic.trim() || selectedNiche || prompts.length > 0);

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Controls Card */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="cosmic-icon-glow w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-ink leading-tight">
                স্টক মার্কেট ট্রেন্ডিং নিস ও অটো প্রম্পট
              </h2>
              <p className="text-[12.5px] text-ink-muted mt-0.5">
                গত ৩০ / ৬০ / ১৮০ দিনের Adobe Stock, Shutterstock ও Freepik ট্রেন্ড বিশ্লেষণ করুন — যেকোনো নিসে ক্লিক করলেই ৫টি ইউনিক প্রম্পট রেডি।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => onOpenApiKeyModal?.()}
              className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                userApiKey.trim().length >= 20
                  ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-400/70 bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_2px_12px_rgba(251,191,36,0.3)]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              {userApiKey.trim().length >= 20 ? 'API Ready ✓' : 'Set API'}
            </button>
            {hasContent && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-line bg-surface-subtle hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:border-rose-300 dark:hover:border-rose-500/40 text-xs font-semibold text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                সব ক্লিয়ার
              </button>
            )}
          </div>
        </div>

        {/* Time Window + Asset Filter + Focus Topic */}
        <div className="grid grid-cols-1 lg:grid-cols-[auto_auto_minmax(0,1fr)_auto] gap-3 items-end">
          {/* 30 / 60 / 180 day toggle */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-ink-secondary">
              সময়কাল (Days)
            </span>
            <div className="inline-flex rounded-xl border border-line bg-canvas-deep/55 dark:bg-[#0d1226]/75 p-1 gap-1">
              {WINDOW_OPTIONS.map((opt) => {
                const active = windowDays === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setWindowDays(opt.value);
                      const hit = trendCacheRef.current.get(
                        makeTrendCacheKey(opt.value, assetFilter, focusTopic)
                      );
                      if (hit) {
                        setAnalysis({ ...hit, cached: true });
                        setSelectedNiche(null);
                        setPrompts([]);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'cosmic-pill-cyan'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Asset Filter */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-ink-secondary">
              ফরম্যাট ফিল্টার
            </span>
            <div className="inline-flex rounded-xl border border-line bg-canvas-deep/55 dark:bg-[#0d1226]/75 p-1 gap-1 flex-wrap">
              {ASSET_FILTER_OPTIONS.map((opt) => {
                const active = assetFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setAssetFilter(opt.value);
                      const hit = trendCacheRef.current.get(
                        makeTrendCacheKey(windowDays, opt.value, focusTopic)
                      );
                      if (hit) {
                        setAnalysis({ ...hit, cached: true });
                        setSelectedNiche(null);
                        setPrompts([]);
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'cosmic-pill-violet border border-cyan-300/35'
                        : 'text-ink-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Focus Topic */}
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="trend-focus-topic" className="block text-[11px] font-semibold text-ink-secondary">
              নির্দিষ্ট টপিক (ঐচ্ছিক)
            </label>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="trend-focus-topic"
                type="text"
                value={focusTopic}
                onChange={(e) => setFocusTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loadingTrends) {
                    void handleAnalyze();
                  }
                }}
                placeholder="যেমন: Fintech, Ramadan, Minimal Icons, Sustainability..."
                className="cosmic-input w-full h-10 rounded-xl pl-8 pr-8 text-[12.5px] text-ink placeholder:text-ink-muted/65"
              />
              {focusTopic && (
                <button
                  type="button"
                  onClick={() => setFocusTopic('')}
                  aria-label="Clear topic"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Analyze CTA */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingTrends}
              onClick={() => void handleAnalyze()}
              className="cosmic-cta h-10 px-5 rounded-xl disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
            >
              {loadingTrends ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  এনালাইসিস হচ্ছে...
                </>
              ) : (
                <>
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  {windowDays} দিনের ট্রেন্ড দেখুন
                </>
              )}
            </button>
            {analysis && !loadingTrends && (
              <button
                type="button"
                onClick={() => void handleAnalyze({ forceRefresh: true })}
                title="নতুন করে লাইভ মার্কেট রিফ্রেশ করুন"
                aria-label="Refresh trends"
                className="h-10 w-10 rounded-xl border border-line bg-surface-subtle hover:border-cyan-400/50 text-ink-muted hover:text-cyan-600 dark:hover:text-cyan-300 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Error banner */}
        {trendError && (
          <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[12.5px] text-rose-700 dark:text-rose-300">
            {trendError}
          </div>
        )}

        {/* Grounded Market Summary + Source Links */}
        {analysis && (analysis.marketSummary || analysis.sources.length > 0) && (
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                গত {analysis.windowDays} দিনের মার্কেট সারসংক্ষেপ
                {analysis.cached
                  ? ' · Cached'
                  : analysis.sources.length > 0
                    ? ' · Live Web Research'
                    : ' · AI Market Analysis'}
              </span>
              <span className="text-[11px] text-ink-muted font-mono tabular-nums">
                {analysis.niches.length}টি ট্রেন্ডিং নিস
              </span>
            </div>
            {analysis.marketSummary && (
              <p className="text-[12.5px] text-ink leading-relaxed">
                {analysis.marketSummary}
              </p>
            )}
            {analysis.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-ink-muted font-medium">সোর্স:</span>
                {analysis.sources.map((src) => {
                  let host = src.title || src.url;
                  if (!src.title) {
                    try {
                      host = new URL(src.url).hostname.replace(/^www\./, '');
                    } catch {
                      host = src.url.slice(0, 32);
                    }
                  }
                  return (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-0.5 text-[11px] text-ink-secondary hover:text-emerald-700 dark:hover:text-emerald-300 hover:border-emerald-500/40 transition-colors max-w-[200px]"
                    >
                      <span className="truncate">{host}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Two-Column Workspace */}
      {!analysis && !loadingTrends ? (
        <section className="surface-card rounded-2xl p-10 sm:p-14 text-center space-y-4">
          <div className="cosmic-icon-glow w-14 h-14 rounded-2xl flex items-center justify-center mx-auto">
            <TrendingUp className="w-6 h-6 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
          </div>
          <h3 className="text-[16px] font-bold text-ink">
            রিসেন্ট ৩০, ৬০ বা ১৮০ দিনের ট্রেন্ডিং নিস বের করুন
          </h3>
          <p className="text-[13px] text-ink-muted max-w-xl mx-auto leading-relaxed">
            উপর থেকে সময়কাল (৩০ / ৬০ / ১৮০ দিন) ও ফরম্যাট সিলেক্ট করে <strong className="text-ink">“ট্রেন্ড দেখুন”</strong> বাটনে ক্লিক করুন। পুরো স্টক মার্কেট রিসার্চ করে সেরা নিস লিস্ট চলে আসবে এবং যেকোনো নিসে ক্লিক করলেই সাথে সাথে ৫টি ইউনিক প্রম্পট তৈরি হয়ে যাবে।
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-5 items-start">
          {/* Left Column: Niche List */}
          <div className="space-y-3">
            {loadingTrends && !analysis ? (
              <div className="space-y-3" aria-busy="true" aria-label="Analyzing trending niches">
                <div className="surface-card rounded-xl px-4 py-3 flex items-center gap-2.5 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>গত {windowDays} দিনের স্টক মার্কেট দ্রুত এনালাইসিস হচ্ছে...</span>
                </div>
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="rounded-xl border border-line bg-surface p-4 space-y-2.5 animate-pulse"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-md bg-surface-subtle" />
                      <div className="h-4 w-2/3 rounded bg-surface-subtle" />
                    </div>
                    <div className="flex gap-2 pl-8">
                      <div className="h-4 w-16 rounded bg-surface-subtle" />
                      <div className="h-4 w-20 rounded bg-surface-subtle" />
                      <div className="h-4 w-14 rounded bg-surface-subtle" />
                    </div>
                    <div className="h-3 w-5/6 rounded bg-surface-subtle ml-8" />
                  </div>
                ))}
              </div>
            ) : (
              analysis?.niches.map((niche, index) => {
                const isSelected = selectedNiche?.id === niche.id;
                const demand = DEMAND_BADGE[niche.demandLevel];
                const comp = COMP_BADGE[niche.competitionLevel];
                return (
                  <button
                    key={niche.id}
                    type="button"
                    onClick={() => handleSelectNiche(niche)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer space-y-2.5 ${
                      isSelected
                        ? 'bg-gradient-to-br from-cyan-500/10 via-indigo-500/10 to-violet-500/12 border-cyan-400/55 ring-1 ring-cyan-400/35 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
                        : 'surface-card hover:border-cyan-400/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`mt-0.5 w-6 h-6 rounded-md font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'cosmic-pill-cyan'
                              : 'bg-surface-subtle border border-line text-ink-muted'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[14px] font-bold text-ink leading-snug">
                            {niche.name}
                          </h3>
                          {niche.nameBn && (
                            <p className="text-[12px] text-ink-secondary mt-0.5">
                              {niche.nameBn}
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 rounded border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-violet-700 dark:text-violet-300 whitespace-nowrap shrink-0">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        ৫টি প্রম্পট
                      </span>
                    </div>

                    {/* Badges row */}
                    <div className="flex flex-wrap items-center gap-1.5 pl-8">
                      <span className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 text-[10.5px] font-medium text-ink-secondary">
                        {niche.category}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${demand.className}`}
                      >
                        {demand.label}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${comp.className}`}
                      >
                        {comp.label}
                      </span>
                      {niche.bestAssetTypes.map((t) => (
                        <span
                          key={t}
                          className="rounded border border-indigo-400/35 bg-indigo-500/8 px-1.5 py-0.5 text-[10px] font-mono uppercase text-indigo-700 dark:text-indigo-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>

                    {niche.marketSignal && (
                      <p className="text-[12px] text-ink-muted leading-relaxed pl-8">
                        {niche.marketSignal}
                      </p>
                    )}

                    {niche.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1 pl-8">
                        {niche.keywords.map((kw) => (
                          <span
                            key={kw}
                            className="rounded bg-surface-subtle border border-line/80 px-1.5 py-0.5 text-[10.5px] font-mono text-ink-muted"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right Column: Auto 5 Unique Prompts Panel */}
          <aside className="surface-card rounded-xl p-4 sm:p-5 lg:sticky lg:top-20 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[14.5px] font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                  <span>অটো ৫টি ইউনিক প্রম্পট</span>
                </h3>
                <p className="text-[12px] text-ink-muted mt-0.5 truncate">
                  {selectedNiche
                    ? `${selectedNiche.name} · প্রতিটি ইউজারের জন্য আলাদা`
                    : 'বাম পাশ থেকে যেকোনো একটি নিস সিলেক্ট করুন'}
                </p>
              </div>
              {selectedNiche && (
                <button
                  type="button"
                  onClick={handleClearPrompts}
                  title="প্রম্পট প্যানেল ক্লিয়ার করুন"
                  className="h-7 px-2 rounded-md border border-line bg-surface-subtle hover:border-rose-400 text-[11px] font-medium text-ink-muted hover:text-rose-600 dark:hover:text-rose-300 transition-colors shrink-0 cursor-pointer"
                >
                  ক্লিয়ার
                </button>
              )}
            </div>

            {selectedNiche ? (
              <>
                {/* Medium Switcher & Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-1 gap-1">
                    {PROMPT_MEDIUM_OPTIONS.map((opt) => {
                      const active = promptMedium === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={loadingPrompts}
                          onClick={() => handleSwitchPromptMedium(opt.value)}
                          className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                            active
                              ? 'bg-violet-600 text-white'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loadingPrompts}
                      onClick={handleRegeneratePrompts}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-line bg-surface-subtle hover:border-violet-500 text-[11.5px] font-semibold text-ink transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${loadingPrompts ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      নতুন ৫টি
                    </button>
                    {prompts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyAllPrompts()}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                      >
                        {copiedId === '__all__' ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            কপি হয়েছে
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            সব কপি
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {promptError && (
                  <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
                    {promptError}
                  </div>
                )}

                {loadingPrompts ? (
                  <div className="space-y-3" aria-busy="true" aria-label="Generating 5 unique prompts">
                    <div className="flex items-center gap-2 text-[12px] font-medium text-violet-700 dark:text-violet-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      <span>&ldquo;{selectedNiche.name}&rdquo; এর ৫টি ইউনিক প্রম্পট তৈরি হচ্ছে...</span>
                    </div>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className="rounded-lg border border-line bg-surface-subtle/65 p-3.5 space-y-2 animate-pulse"
                      >
                        <div className="h-3.5 w-1/2 rounded bg-surface" />
                        <div className="h-3 w-full rounded bg-surface" />
                        <div className="h-3 w-5/6 rounded bg-surface" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {prompts.map((p, idx) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-line bg-surface-subtle/65 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-[10.5px] font-bold text-violet-700 dark:text-violet-300">
                                #{idx + 1}
                              </span>
                              <span className="text-[12.5px] font-semibold text-ink">
                                {p.title}
                              </span>
                              <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-mono text-ink-muted">
                                {p.aspectRatio}
                              </span>
                            </div>
                            {p.styleNote && (
                              <p className="text-[11px] text-ink-muted mt-0.5">{p.styleNote}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyPrompt(p.id, p.prompt)}
                            className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-line bg-surface hover:border-violet-500 text-[11px] font-semibold text-ink transition-colors shrink-0 cursor-pointer"
                          >
                            {copiedId === p.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                কপি
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                কপি
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[12px] text-ink-secondary leading-relaxed select-text">
                          {p.prompt}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-lg border border-dashed border-line bg-surface-subtle/40 p-8 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-violet-500/70 mx-auto" aria-hidden="true" />
                <p className="text-[12.5px] font-medium text-ink">
                  যেকোনো একটি ট্রেন্ডিং নিস সিলেক্ট করুন
                </p>
                <p className="text-[11.5px] text-ink-muted leading-relaxed">
                  ক্লিক করার সাথে সাথে সেই নিস রিলেটেড ৫টি আলাদা অ্যাঙ্গেল ও স্টাইলের কমার্শিয়াল প্রম্পট এখানে তৈরি হয়ে যাবে — Photo, Vector অথবা Video ফরম্যাটে!
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
