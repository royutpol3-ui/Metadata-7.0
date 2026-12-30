import {
  Bookmark,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AUDIENCE_OPTIONS,
  CATEGORY_OPTIONS,
  MONTH_LABELS,
  REGION_OPTIONS,
  SUPPORTED_YEARS,
  downloadEventCalendarCsv,
  downloadEventCalendarDoc,
  getStatusLabel,
  getTopKeywordsForEvents,
  resolveCalendarEvents,
  type CalendarYear,
  type EventAudience,
  type EventCategory,
  type EventLiveStatus,
  type EventRegion,
  type ResolvedCalendarEvent,
} from '../data/eventCalendar';

interface EventCalendarTabProps {
  onRecordActivity?: () => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

type MonthFilter = 'all' | number;
type StatusFilter = 'all' | 'actionable' | 'plan_ahead' | 'passed' | 'saved';
type SortMode = 'date' | 'score' | 'actionable';

const SAVED_STORAGE_KEY = 'roy-event-calendar-saved-v1';

function getInitialYear(): CalendarYear {
  const y = new Date().getFullYear();
  if (y === 2026 || y === 2027 || y === 2028) return y;
  return 2026;
}

function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function getStatusBadgeClasses(status: EventLiveStatus): string {
  switch (status) {
    case 'live_now':
      return 'border-cyan-400/60 bg-cyan-500/18 text-cyan-700 dark:text-cyan-200';
    case 'upload_now':
      return 'border-rose-400/55 bg-rose-500/16 text-rose-700 dark:text-rose-200';
    case 'shoot_now':
      return 'border-emerald-400/55 bg-emerald-500/16 text-emerald-700 dark:text-emerald-200';
    case 'plan_ahead':
      return 'border-indigo-400/45 bg-indigo-500/14 text-indigo-700 dark:text-indigo-200';
    case 'passed':
      return 'border-line bg-surface-subtle/60 text-ink-muted';
  }
}

function getPriorityBadgeClasses(priority: ResolvedCalendarEvent['priority']): string {
  switch (priority) {
    case 'Hero event':
      return 'border-fuchsia-400/55 bg-fuchsia-500/16 text-fuchsia-700 dark:text-fuchsia-200';
    case 'High demand':
      return 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:text-violet-200';
    case 'Steady demand':
      return 'border-line bg-surface-subtle/65 text-ink-secondary';
  }
}

function getDaysLabel(ev: ResolvedCalendarEvent): string {
  if (ev.daysUntil === 0) return 'Today';
  if (ev.daysUntil > 0) return `In ${ev.daysUntil}d`;
  return `${Math.abs(ev.daysUntil)}d ago`;
}

export function EventCalendarTab({ onRecordActivity, onToast }: EventCalendarTabProps) {
  const [selectedYear, setSelectedYear] = useState<CalendarYear>(getInitialYear);
  const [selectedMonth, setSelectedMonth] = useState<MonthFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | EventRegion>('All');
  const [audienceFilter, setAudienceFilter] = useState<'All' | EventAudience>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EventCategory>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [minScore, setMinScore] = useState<number>(0);
  const [sortMode, setSortMode] = useState<SortMode>('date');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedBriefId, setCopiedBriefId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>(readSavedIds);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIds]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const today = useMemo(() => new Date(), []);
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(today),
    [today]
  );

  // All verified events for the selected year
  const yearEvents = useMemo(
    () => resolveCalendarEvents(selectedYear, today),
    [selectedYear, today]
  );

  // Counts per month (ignoring monthFilter so users can see distribution)
  const monthCounts = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    for (const ev of yearEvents) {
      counts[ev.monthIndex] += 1;
    }
    return counts;
  }, [yearEvents]);

  // Trending keywords for the selected year
  const trendingKeywords = useMemo(
    () => getTopKeywordsForEvents(yearEvents, 12),
    [yearEvents]
  );

  // Filtered + sorted list
  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = yearEvents.filter((ev) => {
      if (selectedMonth !== 'all' && ev.monthIndex !== selectedMonth) return false;
      if (regionFilter !== 'All' && ev.region !== regionFilter) return false;
      if (audienceFilter !== 'All' && ev.audience !== audienceFilter) return false;
      if (categoryFilter !== 'All' && ev.category !== categoryFilter) return false;
      if (ev.score < minScore) return false;

      if (statusFilter === 'actionable') {
        if (ev.status !== 'shoot_now' && ev.status !== 'upload_now' && ev.status !== 'live_now') {
          return false;
        }
      } else if (statusFilter === 'plan_ahead' && ev.status !== 'plan_ahead') {
        return false;
      } else if (statusFilter === 'passed' && ev.status !== 'passed') {
        return false;
      } else if (statusFilter === 'saved' && !savedSet.has(ev.id)) {
        return false;
      }

      if (q) {
        const hay = [
          ev.name,
          ev.region,
          ev.category,
          ev.audience,
          ev.direction,
          ev.markets.join(' '),
          ev.keywords.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortMode === 'score') {
      return [...filtered].sort((a, b) => b.score - a.score || a.dateObj.getTime() - b.dateObj.getTime());
    }

    if (sortMode === 'actionable') {
      const rank = (s: EventLiveStatus) => {
        switch (s) {
          case 'live_now':
            return 0;
          case 'upload_now':
            return 1;
          case 'shoot_now':
            return 2;
          case 'plan_ahead':
            return 3;
          case 'passed':
            return 4;
        }
      };
      return [...filtered].sort(
        (a, b) =>
          rank(a.status) - rank(b.status) ||
          b.score - a.score ||
          a.dateObj.getTime() - b.dateObj.getTime()
      );
    }

    return filtered;
  }, [
    yearEvents,
    selectedMonth,
    regionFilter,
    audienceFilter,
    categoryFilter,
    statusFilter,
    minScore,
    searchQuery,
    sortMode,
    savedSet,
  ]);

  // KPI metrics computed over visibleEvents (live against today)
  const kpis = useMemo(() => {
    const actionableNow = visibleEvents.filter(
      (ev) => ev.status === 'shoot_now' || ev.status === 'upload_now' || ev.status === 'live_now'
    ).length;
    const heroEvents = visibleEvents.filter((ev) => ev.priority === 'Hero event').length;
    const avgScore =
      visibleEvents.length > 0
        ? Math.round(
            visibleEvents.reduce((sum, ev) => sum + ev.score, 0) / visibleEvents.length
          )
        : 0;
    return {
      total: visibleEvents.length,
      actionableNow,
      heroEvents,
      avgScore,
    };
  }, [visibleEvents]);

  const savedInYearCount = useMemo(
    () => yearEvents.filter((ev) => savedSet.has(ev.id)).length,
    [yearEvents, savedSet]
  );

  const hasActiveFilters =
    selectedMonth !== 'all' ||
    searchQuery.trim() !== '' ||
    regionFilter !== 'All' ||
    audienceFilter !== 'All' ||
    categoryFilter !== 'All' ||
    statusFilter !== 'all' ||
    minScore > 0;

  const handleResetFilters = () => {
    setSelectedMonth('all');
    setSearchQuery('');
    setRegionFilter('All');
    setAudienceFilter('All');
    setCategoryFilter('All');
    setStatusFilter('all');
    setMinScore(0);
    setSortMode('date');
  };

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyKeywords = async (ev: ResolvedCalendarEvent) => {
    const text = ev.keywords.join(', ');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(ev.id);
      onRecordActivity?.();
      onToast(`Copied ${ev.keywords.length} keywords for ${ev.name}`, 'success');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === ev.id ? null : cur));
      }, 1800);
    } catch {
      onToast('Could not copy keywords to clipboard', 'error');
    }
  };

  const handleCopyBrief = async (ev: ResolvedCalendarEvent) => {
    const brief = [
      `Event: ${ev.name} (${ev.formattedDate}, ${ev.dayOfWeek})`,
      `Region: ${ev.region} | Category: ${ev.category} | Priority: ${ev.priority} (${ev.score}%)`,
      `Lead Time: Shoot by ${ev.shootByLabel} | Upload by ${ev.uploadByLabel}`,
      `Direction: ${ev.direction}`,
      `Markets: ${ev.markets.join(', ')}`,
      `Keywords: ${ev.keywords.join(', ')}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedBriefId(ev.id);
      onRecordActivity?.();
      onToast(`Copied creative brief for ${ev.name}`, 'success');
      window.setTimeout(() => {
        setCopiedBriefId((cur) => (cur === ev.id ? null : cur));
      }, 1800);
    } catch {
      onToast('Could not copy brief', 'error');
    }
  };

  const handleDownloadCsv = () => {
    if (visibleEvents.length === 0) {
      onToast('No events match current filters to export', 'info');
      return;
    }
    downloadEventCalendarCsv(visibleEvents, selectedYear);
    onRecordActivity?.();
    onToast(`Downloaded ${visibleEvents.length} events as CSV`, 'success');
  };

  const handleDownloadDoc = () => {
    if (visibleEvents.length === 0) {
      onToast('No events match current filters to export', 'info');
      return;
    }
    downloadEventCalendarDoc(visibleEvents, selectedYear);
    onRecordActivity?.();
    onToast(`Downloaded ${visibleEvents.length} events as Word file (.doc)`, 'success');
  };

  const headingTitle =
    selectedMonth === 'all'
      ? `All Events in ${selectedYear}`
      : `Events in ${MONTH_LABELS[selectedMonth]} ${selectedYear}`;

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      {/* Left Filter Rail */}
      <aside
        aria-label="Event calendar filters"
        className="w-full lg:w-[292px] xl:w-[310px] shrink-0 lg:sticky lg:top-[84px]"
      >
        <div className="surface-card rounded-2xl divide-y divide-line">
          {/* Luminous top hairline */}
          <div
            aria-hidden="true"
            className="h-[2px] w-full rounded-t-2xl bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
          />

          {/* Header */}
          <div className="px-4 py-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl cosmic-icon-glow flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-tight text-ink leading-tight">
                Event Calendar
              </h2>
              <p className="text-[11px] text-ink-muted leading-snug mt-0.5">
                Contributor timing &amp; verified dates
              </p>
            </div>
          </div>

          {/* Year Selector */}
          <div className="px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Select Year
              </span>
              <span className="text-[10.5px] font-mono text-accent-text">
                Live: {todayLabel}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SUPPORTED_YEARS.map((yr) => {
                const active = yr === selectedYear;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`h-9 rounded-xl text-[12.5px] font-bold font-mono tabular-nums transition-all cursor-pointer ${
                      active
                        ? 'cosmic-pill-cyan'
                        : 'border border-line bg-surface-subtle/60 text-ink-secondary hover:text-ink hover:border-line-strong'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Month Selector */}
          <div className="px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Select Month
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className={`text-[11px] font-semibold transition-colors cursor-pointer ${
                  selectedMonth === 'all'
                    ? 'text-cyan-600 dark:text-cyan-300'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                All ({yearEvents.length})
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_LABELS.map((label, idx) => {
                const active = selectedMonth === idx;
                const count = monthCounts[idx];
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSelectedMonth(active ? 'all' : idx)}
                    className={`h-8 rounded-lg px-2 flex items-center justify-between gap-1 text-[11.5px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'cosmic-pill-violet'
                        : 'border border-line bg-surface-subtle/55 text-ink-secondary hover:text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        active ? 'text-white/85' : 'text-ink-muted'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search & Dropdown Filters */}
          <div className="px-4 py-3 space-y-2.5">
            <label className="block space-y-1">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Keyword Search
              </span>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ramadan, black friday, diwali..."
                  className="cosmic-input w-full h-9 rounded-xl pl-8 pr-3 text-[12px] text-ink placeholder:text-ink-muted"
                />
              </div>
            </label>

            {/* Quick Status Filter */}
            <div className="space-y-1">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Live Window
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Events' },
                    { id: 'actionable', label: 'Actionable Now' },
                    { id: 'plan_ahead', label: 'Plan Ahead' },
                    { id: 'saved', label: `Saved (${savedInYearCount})` },
                  ] as const
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      className={`h-7 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'border-cyan-400/60 bg-indigo-500/20 text-ink'
                          : 'border-line bg-surface-subtle/45 text-ink-muted hover:text-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                  Region
                </span>
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value as 'All' | EventRegion)}
                  className="cosmic-input w-full h-8 rounded-lg px-2 text-[11.5px] text-ink cursor-pointer"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r === 'All' ? 'All regions' : r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                  Category
                </span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'All' | EventCategory)}
                  className="cosmic-input w-full h-8 rounded-lg px-2 text-[11.5px] text-ink cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All categories' : c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                Audience
              </span>
              <select
                value={audienceFilter}
                onChange={(e) => setAudienceFilter(e.target.value as 'All' | EventAudience)}
                className="cosmic-input w-full h-8 rounded-lg px-2 text-[11.5px] text-ink cursor-pointer"
              >
                {AUDIENCE_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a === 'All' ? 'All audiences' : a}
                  </option>
                ))}
              </select>
            </label>

            {/* Min Commercial Score Slider */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-ink-muted text-[10.5px]">
                  Min Score
                </span>
                <span className="font-mono font-bold tabular-nums text-cyan-600 dark:text-cyan-300">
                  {minScore === 0 ? 'All scores' : `${minScore}%+`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="cosmic-slider w-full cursor-pointer"
                aria-label="Minimum commercial score"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="w-full h-8 rounded-lg border border-line bg-surface-subtle/60 hover:bg-surface-hover text-[11.5px] font-semibold text-ink-secondary hover:text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 w-full space-y-5">
        {/* Hero Master Event Map + Trending Keywords */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Left: Master Map Heading + Actions + 4 KPI Cards */}
            <div className="xl:col-span-7 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-300">
                    Microstock Planner
                  </span>
                  <span className="text-ink-muted">·</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    Verified {selectedYear} dates
                  </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink leading-tight">
                  {selectedYear} Master Event Map
                </h1>
                <p className="text-[13px] text-ink-secondary max-w-xl leading-relaxed">
                  সঠিক তারিখে আগে থেকে শুট ও আপলোড প্ল্যান করুন। প্রতিটি ইভেন্টে লাইভ শুট/আপলোড লিড টাইম,
                  বায়ার-ইনটেন্ট ডিরেকশন এবং কপি-রেডি কিওয়ার্ড স্ট্যাক দেওয়া আছে।
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={visibleEvents.length === 0}
                    onClick={handleDownloadCsv}
                    className="cosmic-cta h-9 px-4 rounded-xl inline-flex items-center gap-1.5 text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download CSV
                  </button>
                  <button
                    type="button"
                    disabled={visibleEvents.length === 0}
                    onClick={handleDownloadDoc}
                    className="h-9 px-4 rounded-xl border border-violet-400/50 bg-violet-500/14 hover:bg-violet-500/25 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                    Download Word File
                  </button>
                </div>
              </div>

              {/* 4 Clean Non-Overlapping KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Visible Events',
                    value: String(kpis.total),
                    sub: 'Filtered results',
                    accent: 'text-ink',
                    bar: 'from-cyan-400 to-indigo-500',
                  },
                  {
                    label: 'Actionable Now',
                    value: String(kpis.actionableNow),
                    sub: 'Shoot / upload open',
                    accent: 'text-emerald-700 dark:text-emerald-300',
                    bar: 'from-emerald-400 to-teal-500',
                  },
                  {
                    label: 'Hero Events',
                    value: String(kpis.heroEvents),
                    sub: 'Peak earning dates',
                    accent: 'text-fuchsia-700 dark:text-fuchsia-300',
                    bar: 'from-fuchsia-400 to-violet-500',
                  },
                  {
                    label: 'Average Score',
                    value: `${kpis.avgScore}%`,
                    sub: 'Buyer demand avg',
                    accent: 'text-cyan-700 dark:text-cyan-300',
                    bar: 'from-sky-400 to-cyan-400',
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-line bg-surface-subtle/50 dark:bg-[#0b1022]/55 p-3 relative overflow-hidden"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${card.bar}`}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted leading-tight">
                      {card.label}
                    </p>
                    <p className={`text-2xl font-extrabold font-mono tabular-nums mt-1 leading-none ${card.accent}`}>
                      {card.value}
                    </p>
                    <p className="text-[10.5px] text-ink-muted mt-1 leading-tight">
                      {card.sub}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Trending Keywords + Contributor Edge */}
            <div className="xl:col-span-5 flex flex-col justify-between gap-3 xl:border-l xl:border-line xl:pl-5">
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                    Trending Keywords for {selectedYear}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {trendingKeywords.map((kw) => {
                    const active = searchQuery.trim().toLowerCase() === kw;
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => setSearchQuery(active ? '' : kw)}
                        className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition-all cursor-pointer ${
                          active
                            ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-800 dark:text-cyan-100'
                            : 'border-line bg-surface-subtle/60 text-ink-secondary hover:text-ink hover:border-violet-400/50'
                        }`}
                      >
                        {kw}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
                  <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                  Contributor Edge
                </div>
                <p className="text-[11.5px] text-ink-secondary leading-relaxed">
                  শুধু হলিডে নাম নয়—বায়ার ইনটেন্ট, ক্লিন কপি স্পেস এবং ট্রেডমার্ক-মুক্ত কনসেপ্ট ব্যবহার করুন।
                  চাঁদ দেখা সাপেক্ষে ইসলামিক ও লুনার তারিখ ১ দিন আগ-পিছ হতে পারে।
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Events Section Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              {headingTitle}{' '}
              <span className="text-sm font-mono font-semibold text-ink-muted">
                ({visibleEvents.length} {visibleEvents.length === 1 ? 'result' : 'results'})
              </span>
            </h2>
            <p className="text-[11.5px] text-ink-muted mt-0.5">
              2026, 2027 ও 2028-এর ভেরিফাইড ক্যালেন্ডার — আজকের তারিখ অনুযায়ী লাইভ স্ট্যাটাস আপডেট হয়
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            <select
              aria-label="Sort events"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="cosmic-input h-8 rounded-lg px-2.5 text-[11.5px] font-medium text-ink cursor-pointer"
            >
              <option value="date">Sort: Chronological</option>
              <option value="score">Sort: Highest Score</option>
              <option value="actionable">Sort: Actionable First</option>
            </select>
          </div>
        </div>

        {/* Events Grid (Roomy, Zero-Overlap Cards) */}
        {visibleEvents.length > 0 ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {visibleEvents.map((ev) => {
              const isSaved = savedSet.has(ev.id);
              const isCopied = copiedId === ev.id;
              const isBriefCopied = copiedBriefId === ev.id;
              const monthShort = MONTH_LABELS[ev.monthIndex].toUpperCase();
              const isPassed = ev.status === 'passed';

              return (
                <article
                  key={ev.id}
                  className={`surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 transition-all hover:border-cyan-400/45 ${
                    isPassed ? 'opacity-80' : ''
                  }`}
                >
                  {/* Top Row: Date Badge + Title + Bookmark */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Crisp Date Tile */}
                      <div className="w-12 h-12 rounded-xl border border-cyan-400/35 bg-gradient-to-b from-cyan-500/14 via-indigo-500/14 to-violet-500/14 flex flex-col items-center justify-center shrink-0">
                        <span className="text-[9.5px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300 leading-none">
                          {monthShort}
                        </span>
                        <span className="text-[18px] font-extrabold font-mono tabular-nums text-ink leading-tight">
                          {ev.dayOfMonth}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10.5px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            {ev.regionCode}
                          </span>
                          <h3 className="text-[16px] font-bold tracking-tight text-ink leading-snug">
                            {ev.name}
                          </h3>
                        </div>
                        <p className="text-[12px] text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            {ev.formattedDate} ({ev.dayOfWeek})
                          </span>
                          <span className="text-line-strong">·</span>
                          <span className="font-mono text-[11px] text-ink-secondary">
                            {getDaysLabel(ev)}
                          </span>
                        </p>
                        {ev.dateNote && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                            {ev.dateNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSave(ev.id)}
                      aria-label={isSaved ? 'Remove bookmark' : 'Bookmark event'}
                      title={isSaved ? 'Saved' : 'Save event'}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isSaved
                          ? 'border-amber-400/60 bg-amber-500/18 text-amber-600 dark:text-amber-300'
                          : 'border-line bg-surface-subtle/50 text-ink-muted hover:text-ink hover:border-line-strong'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Clean Metadata Tag Row */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                    <span
                      className={`px-2 py-0.5 rounded-md border ${getPriorityBadgeClasses(
                        ev.priority
                      )}`}
                    >
                      {ev.priority}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${getStatusBadgeClasses(
                        ev.status
                      )}`}
                    >
                      <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                      {getStatusLabel(ev.status)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle/50 text-ink-secondary">
                      {ev.region}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle/50 text-ink-secondary">
                      {ev.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle/35 text-ink-muted">
                      {ev.dateType}
                    </span>
                  </div>

                  {/* Creative Direction */}
                  <p className="text-[12.5px] text-ink-secondary leading-relaxed">
                    {ev.direction}
                  </p>

                  {/* 3 Spacious, Zero-Overlap Metric Cells */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-line bg-surface-subtle/45 dark:bg-[#0b1022]/50 p-2.5 min-w-0">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-ink-muted truncate">
                        Score
                      </span>
                      <span className="block text-[17px] font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 leading-tight mt-0.5">
                        {ev.score}%
                      </span>
                      <div className="h-1.5 w-full rounded-full bg-slate-300/40 dark:bg-slate-800/80 mt-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
                          style={{ width: `${ev.score}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-line bg-surface-subtle/45 dark:bg-[#0b1022]/50 p-2.5 min-w-0">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-ink-muted truncate">
                        Shoot Lead
                      </span>
                      <span className="block text-[17px] font-extrabold font-mono tabular-nums text-ink leading-tight mt-0.5">
                        {ev.shootLeadDays}d
                      </span>
                      <span className="block text-[10px] font-mono text-ink-muted mt-1 truncate">
                        By {ev.shootByLabel}
                      </span>
                    </div>

                    <div className="rounded-xl border border-line bg-surface-subtle/45 dark:bg-[#0b1022]/50 p-2.5 min-w-0">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-ink-muted truncate">
                        Upload Lead
                      </span>
                      <span className="block text-[17px] font-extrabold font-mono tabular-nums text-cyan-700 dark:text-cyan-300 leading-tight mt-0.5">
                        {ev.uploadLeadDays}d
                      </span>
                      <span className="block text-[10px] font-mono text-ink-muted mt-1 truncate">
                        By {ev.uploadByLabel}
                      </span>
                    </div>
                  </div>

                  {/* Markets */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mr-0.5 inline-flex items-center gap-1">
                      <Target className="w-3 h-3" aria-hidden="true" />
                      Markets
                    </span>
                    {ev.markets.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle/50 text-ink-secondary"
                      >
                        {m}
                      </span>
                    ))}
                  </div>

                  {/* Best Keyword Stack + Copy Controls */}
                  <div className="pt-2.5 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mt-auto">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                        Best Keyword Stack
                      </span>
                      <p className="text-[11.5px] font-mono text-ink-secondary leading-relaxed break-words">
                        {ev.keywords.join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyBrief(ev)}
                        className="h-8 px-2.5 rounded-lg border border-line bg-surface-subtle/70 hover:bg-surface-hover hover:border-line-strong text-[11px] font-semibold text-ink-secondary hover:text-ink inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isBriefCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          'Copy Brief'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyKeywords(ev)}
                        className="h-8 px-3 rounded-lg border border-cyan-400/50 bg-cyan-500/14 hover:bg-cyan-500/25 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            Copy Keywords
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="surface-card rounded-2xl py-12 px-6 text-center space-y-2.5">
            <CalendarDays className="w-9 h-9 text-ink-muted mx-auto opacity-70" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">
              কোনো ইভেন্ট পাওয়া যায়নি
            </p>
            <p className="text-xs text-ink-muted">
              ফিল্টার বা সার্চ কিওয়ার্ড পরিবর্তন করে আবার চেষ্টা করুন।
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-2 px-4 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-accent-text transition-colors cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
