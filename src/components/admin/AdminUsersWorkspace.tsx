import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Calendar,
  CalendarCheck2,
  CheckSquare,
  Clock,
  Crown,
  Eraser,
  Film,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
  Target,
  TrendingUp,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  ACTIVITY_TOOL_LABELS,
  FreeQuotaSettings,
  getEffectiveFeatureUsedToday,
  getEffectiveUsedVideosThisMonth,
  getProCountdownInfo,
  getRemainingProDays,
  getRemainingVideoProDays,
  UserProfile,
} from '../../services/accountService';
import {
  computeEffectiveUserActivitySummary,
  toEpochMillisSafe,
} from '../../utils/activityTracking';
import { ADMIN_EMAIL } from '../../services/firebase';

export type AdminUserFilter = 'all' | 'active' | 'pro' | 'video' | 'free';
export type AdminUserSort = 'recent' | 'jobs' | 'name';

interface AdminUsersWorkspaceProps {
  users: UserProfile[];
  filteredUsers: UserProfile[];
  userSearch: string;
  onUserSearchChange: (value: string) => void;
  userFilter: AdminUserFilter;
  onUserFilterChange: (filter: AdminUserFilter) => void;
  userSort: AdminUserSort;
  onUserSortChange: (sort: AdminUserSort) => void;
  todayDhaka: string;
  nowTick: number;
  liveSynced: boolean;
  syncError: string | null;
  loading: boolean;
  adminUid: string;
  quotaSettings: FreeQuotaSettings;
  busyUid: string | null;
  actionBusy: boolean;
  onRetrySync: () => void;
  onTogglePro: (user: UserProfile) => void;
  onToggleVideoPro: (user: UserProfile) => void;
  onGrantOneMonthPro: (user: UserProfile) => void;
  onGrantOneMonthVideoPro: (user: UserProfile) => void;
  onGrantTwoMonthsPro: (user: UserProfile) => void;
  onGrantTwoMonthsVideoPro: (user: UserProfile) => void;
  onResetQuota: (user: UserProfile) => void;
  onRequestClearHistory: (user: UserProfile) => void;
  onRequestDeleteUser: (user: UserProfile) => void;
}

function formatLiveAgo(
  ms: number | null,
  nowMs: number
): { label: string; shortLabel: string; isJustNow: boolean } {
  if (!ms || !Number.isFinite(ms)) {
    return { label: 'এখনো কাজ করেনি', shortLabel: 'নিষ্ক্রিয়', isJustNow: false };
  }
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  const timeStr = new Date(ms).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  });
  if (diffSec < 60) {
    const secText = diffSec <= 1 ? 'এইমাত্র' : `${diffSec} সে. আগে`;
    return {
      label: `${secText} • ${timeStr}`,
      shortLabel: 'সক্রিয়',
      isJustNow: true,
    };
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return {
      label: `${diffMin} মিনিট আগে • ${timeStr}`,
      shortLabel: diffMin <= 3 ? 'সক্রিয়' : `${diffMin} মি.`,
      isJustNow: diffMin <= 3,
    };
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return {
      label: `${diffHr} ঘণ্টা আগে • ${timeStr}`,
      shortLabel: `${diffHr} ঘণ্টা`,
      isJustNow: false,
    };
  }
  const dateStr = new Date(ms).toLocaleDateString('bn-BD', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Dhaka',
  });
  return {
    label: `${dateStr}, ${timeStr}`,
    shortLabel: dateStr,
    isJustNow: false,
  };
}

function toDhakaDateKey(ms: number | null): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return null;
  }
}

const FILTER_LABELS: Record<AdminUserFilter, string> = {
  all: 'সব ইউজার',
  active: 'আজ সক্রিয়',
  pro: 'PRO মেম্বার',
  video: 'ভিডিও PRO',
  free: 'ফ্রি ইউজার',
};

export function AdminUsersWorkspace({
  users,
  filteredUsers,
  userSearch,
  onUserSearchChange,
  userFilter,
  onUserFilterChange,
  userSort,
  onUserSortChange,
  todayDhaka,
  nowTick,
  liveSynced,
  syncError,
  loading,
  adminUid,
  quotaSettings,
  busyUid,
  actionBusy,
  onRetrySync,
  onTogglePro,
  onToggleVideoPro,
  onGrantOneMonthPro,
  onGrantOneMonthVideoPro,
  onGrantTwoMonthsPro,
  onGrantTwoMonthsVideoPro,
  onResetQuota,
  onRequestClearHistory,
  onRequestDeleteUser,
}: AdminUsersWorkspaceProps) {
  const [selectedUid, setSelectedUid] = useState<string | null>(
    () => filteredUsers[0]?.uid ?? users[0]?.uid ?? null
  );

  useEffect(() => {
    if (filteredUsers.length === 0) {
      setSelectedUid(null);
      return;
    }
    if (!selectedUid || !filteredUsers.some((u) => u.uid === selectedUid)) {
      setSelectedUid(filteredUsers[0].uid);
    }
  }, [filteredUsers, selectedUid]);

  const kpis = useMemo(() => {
    let activeTodayUsers = 0;
    let totalTodayJobs = 0;
    let totalLifetimeJobs = 0;
    let activeProCount = 0;
    let activeVideoProCount = 0;
    let joinedTodayCount = 0;

    for (const u of users) {
      const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
      if (summary.isActiveToday) activeTodayUsers += 1;
      totalTodayJobs += summary.todayTotal;
      totalLifetimeJobs += summary.lifetimeTotal;
      if (u.plan === 'pro' && getRemainingProDays(u, nowTick) > 0) activeProCount += 1;
      if (u.videoPlan === 'pro' && getRemainingVideoProDays(u, nowTick) > 0)
        activeVideoProCount += 1;
      const createdMs = toEpochMillisSafe(u.createdAt);
      if (toDhakaDateKey(createdMs) === todayDhaka) joinedTodayCount += 1;
    }

    return {
      totalUsers: users.length,
      activeTodayUsers,
      totalTodayJobs,
      totalLifetimeJobs,
      activeProCount,
      activeVideoProCount,
      joinedTodayCount,
    };
  }, [users, todayDhaka, nowTick]);

  const selectedUser = useMemo(() => {
    if (!selectedUid) return filteredUsers[0] ?? null;
    return filteredUsers.find((u) => u.uid === selectedUid) ?? filteredUsers[0] ?? null;
  }, [filteredUsers, selectedUid]);

  const isOwnerRow = (u: UserProfile) =>
    u.uid === adminUid || u.email.toLowerCase() === ADMIN_EMAIL;

  // Render right panel computed metrics for selectedUser
  const detail = useMemo(() => {
    if (!selectedUser) return null;
    const u = selectedUser;
    const days = getRemainingProDays(u, nowTick);
    const videoDays = getRemainingVideoProDays(u, nowTick);
    const isPro = u.plan === 'pro' && days > 0;
    const isVideoPro = u.videoPlan === 'pro' && videoDays > 0;
    const proCountdown = isPro
      ? getProCountdownInfo(u.proStartedAt, u.proExpiresAt, nowTick)
      : null;
    const videoCountdown = isVideoPro
      ? getProCountdownInfo(u.videoStartedAt, u.videoExpiresAt, nowTick)
      : null;

    const metaQuota = getEffectiveFeatureUsedToday(u, 'metadata');
    const promptQuota = getEffectiveFeatureUsedToday(u, 'prompt');
    const trackerQuota = getEffectiveFeatureUsedToday(u, 'tracker');
    const trendsQuota = getEffectiveFeatureUsedToday(u, 'trends');
    const checkerQuota = getEffectiveFeatureUsedToday(u, 'checker');
    const videoUsed = getEffectiveUsedVideosThisMonth(u);

    const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
    const lastToolMs =
      summary.lastToolUsedMs ??
      (summary.todayTotal > 0 && summary.latestActivityMs > 0
        ? summary.latestActivityMs
        : null);
    const ago = formatLiveAgo(lastToolMs, nowTick);
    const lastToolLabel = u.lastToolUsed ? ACTIVITY_TOOL_LABELS[u.lastToolUsed] : null;
    const hasFullAccess = isPro || isVideoPro;
    const isSelf = isOwnerRow(u);
    const isRowBusy = busyUid === u.uid || actionBusy;
    const avatarInitial = (u.displayName?.trim()[0] || u.email?.trim()[0] || 'U').toUpperCase();

    const resourceCards = [
      {
        id: 'meta',
        label: 'মেটা',
        value: hasFullAccess
          ? `${summary.metadata}`
          : `${Math.max(summary.metadata, metaQuota)} / ${quotaSettings.freeDailyMetadataLimit}`,
        sub: hasFullAccess ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyMetadataLimit > 0 &&
          metaQuota >= quotaSettings.freeDailyMetadataLimit,
        icon: Tag,
        iconCls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
      },
      {
        id: 'prompt',
        label: 'প্রম্পট',
        value: hasFullAccess
          ? `${summary.prompt}`
          : `${Math.max(summary.prompt, promptQuota)} / ${quotaSettings.freeDailyPromptLimit}`,
        sub: hasFullAccess ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyPromptLimit > 0 &&
          promptQuota >= quotaSettings.freeDailyPromptLimit,
        icon: MessageSquare,
        iconCls: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300',
      },
      {
        id: 'tracker',
        label: 'ট্র্যাকার',
        value: hasFullAccess
          ? `${summary.tracker}`
          : `${Math.max(summary.tracker, trackerQuota)} / ${quotaSettings.freeDailyTrackerLimit}`,
        sub: hasFullAccess ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyTrackerLimit > 0 &&
          trackerQuota >= quotaSettings.freeDailyTrackerLimit,
        icon: Target,
        iconCls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
      },
      {
        id: 'video',
        label: 'ভিডিও',
        value: isVideoPro
          ? `${summary.motion}`
          : `${videoUsed} / ${quotaSettings.freeMonthlyVideoLimit}`,
        sub: isVideoPro ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !isVideoPro &&
          (quotaSettings.freeMonthlyVideoLimit === 0 ||
            videoUsed >= quotaSettings.freeMonthlyVideoLimit),
        icon: Video,
        iconCls: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/50 dark:text-cyan-300',
      },
      {
        id: 'trends',
        label: 'নিস',
        value: hasFullAccess
          ? `${summary.trends}`
          : `${Math.max(summary.trends, trendsQuota)} / ${quotaSettings.freeDailyTrendsLimit}`,
        sub: hasFullAccess ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyTrendsLimit > 0 &&
          trendsQuota >= quotaSettings.freeDailyTrendsLimit,
        icon: Clock,
        iconCls: 'bg-rose-50 text-rose-500 dark:bg-rose-950/40 dark:text-rose-300',
      },
      {
        id: 'checker',
        label: 'চেকার',
        value: hasFullAccess
          ? `${summary.checker}`
          : `${Math.max(summary.checker, checkerQuota)} / ${quotaSettings.freeDailyCheckerLimit}`,
        sub: hasFullAccess ? 'আনলিমিটেড (আজ)' : null,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyCheckerLimit > 0 &&
          checkerQuota >= quotaSettings.freeDailyCheckerLimit,
        icon: CheckSquare,
        iconCls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300',
      },
    ];

    const extraActivity = [
      summary.seo > 0 ? { label: 'SEO', count: summary.seo } : null,
      summary.upscale > 0 ? { label: 'আপস্কেল', count: summary.upscale } : null,
      summary.calendar > 0 ? { label: 'ক্যালেন্ডার', count: summary.calendar } : null,
    ].filter((x): x is { label: string; count: number } => Boolean(x));

    return {
      u,
      days,
      videoDays,
      isPro,
      isVideoPro,
      proCountdown,
      videoCountdown,
      summary,
      ago,
      lastToolLabel,
      isSelf,
      isRowBusy,
      avatarInitial,
      resourceCards,
      extraActivity,
    };
  }, [selectedUser, nowTick, todayDhaka, quotaSettings, busyUid, actionBusy, adminUid]);

  return (
    <div className="space-y-4">
      {/* Top KPI Stats Row (4 crisp SaaS modules) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Total Users + Mini Sparkline */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-slate-600 dark:text-zinc-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                মোট ইউজার
              </p>
              <p className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
                {kpis.totalUsers} জন
              </p>
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {kpis.joinedTodayCount > 0
                  ? `+${kpis.joinedTodayCount} আজ`
                  : `${kpis.activeTodayUsers} আজ সক্রিয়`}
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 84 36"
            className="w-20 h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ml-users-spark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M2,28 C12,26 18,16 28,20 C38,24 44,10 56,14 C66,17 72,8 82,4 L82,36 L2,36 Z"
              fill="url(#ml-users-spark)"
            />
            <path
              d="M2,28 C12,26 18,16 28,20 C38,24 44,10 56,14 C66,17 72,8 82,4"
              fill="none"
              stroke="#10b981"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Card 2: PRO & Video PRO Members */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-zinc-800 flex-1 min-w-0">
            <div className="pr-2.5 min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                PRO মেম্বার
              </p>
              <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
                {kpis.activeProCount} জন
              </p>
              <p className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                অ্যাক্টিভ
              </p>
            </div>
            <div className="pl-2.5 min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                ভিডিও PRO
              </p>
              <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
                {kpis.activeVideoProCount} জন
              </p>
              <p className="text-[10.5px] font-semibold text-cyan-600 dark:text-cyan-400">
                অ্যাক্টিভ
              </p>
            </div>
          </div>
        </div>

        {/* Card 3: Today's Jobs */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 truncate">
              আজকের কাজ
            </p>
            <p className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
              {kpis.totalTodayJobs} টি
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
              মোট সম্পন্ন: {kpis.totalLifetimeJobs} টি
            </p>
          </div>
        </div>

        {/* Card 4: System Status + Health Bar */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-center gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                liveSynced
                  ? 'bg-emerald-50 dark:bg-emerald-950/50'
                  : 'bg-amber-50 dark:bg-amber-950/50'
              }`}
            >
              <Activity
                className={`w-5 h-5 ${
                  liveSynced
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                সিস্টেম স্ট্যাটাস
              </p>
              <p className="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                {liveSynced ? '99.9% স্ট্যাবল' : syncError ? 'সিঙ্ক বিচ্ছিন্ন' : 'সংযুক্ত হচ্ছে...'}
              </p>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                liveSynced ? 'bg-emerald-500 w-full' : 'bg-amber-500 w-2/3 animate-pulse'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Sync Retry Banner (only if disconnected) */}
      {!liveSynced && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
            {syncError || 'লাইভ সিঙ্ক সংযোগ স্থাপন করা হচ্ছে...'}
          </p>
          <button
            type="button"
            onClick={onRetrySync}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950 disabled:opacity-50"
          >
            <RotateCcw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            পুনরায় সিঙ্ক করুন
          </button>
        </div>
      )}

      {/* Main Two-Column Master-Detail Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar (33%): Quick-Scan User Cards */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              Quick-Scan User Cards
            </h3>
            <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full tabular-nums">
              {filteredUsers.length} / {users.length}
            </span>
          </div>

          <div className="p-3 border-b border-slate-100 dark:border-zinc-800 space-y-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="ইউজার খুঁজুন"
                value={userSearch}
                onChange={(e) => onUserSearchChange(e.target.value)}
                placeholder="ইউজার খুঁজুন"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/70 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none transition-colors"
              />
              {userSearch && (
                <button
                  type="button"
                  onClick={() => onUserSearchChange('')}
                  aria-label="সার্চ মুছুন"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {(userFilter !== 'all' || userSort !== 'recent') && (
              <div className="flex flex-wrap items-center gap-1.5">
                {userFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => onUserFilterChange('all')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800 text-[10.5px] font-semibold cursor-pointer"
                  >
                    {FILTER_LABELS[userFilter]}
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {userSort !== 'recent' && (
                  <button
                    type="button"
                    onClick={() => onUserSortChange('recent')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[10.5px] font-semibold cursor-pointer"
                  >
                    {userSort === 'jobs' ? 'ক্রম: কাজ বেশি' : 'ক্রম: নাম (A–Z)'}
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="p-2.5 space-y-2 max-h-[540px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
                  {users.length === 0
                    ? 'এখনো কোনো ইউজার লগইন করেনি।'
                    : 'কোনো ইউজার পাওয়া যায়নি।'}
                </p>
                {users.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUserSearchChange('');
                      onUserFilterChange('all');
                    }}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    সব ফিল্টার মুছুন
                  </button>
                )}
              </div>
            ) : (
              filteredUsers.map((u) => {
                const days = getRemainingProDays(u, nowTick);
                const videoDays = getRemainingVideoProDays(u, nowTick);
                const isPro = u.plan === 'pro' && days > 0;
                const isVideoPro = u.videoPlan === 'pro' && videoDays > 0;
                const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
                const lastToolMs =
                  summary.lastToolUsedMs ??
                  (summary.todayTotal > 0 && summary.latestActivityMs > 0
                    ? summary.latestActivityMs
                    : null);
                const ago = formatLiveAgo(lastToolMs, nowTick);
                const isSelected = selectedUser?.uid === u.uid;
                const isOwner = isOwnerRow(u);
                const initial = (u.displayName?.trim()[0] || u.email?.trim()[0] || 'U').toUpperCase();

                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => setSelectedUid(u.uid)}
                    className={`w-full text-left rounded-xl p-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-2 border-blue-500 bg-blue-50/40 dark:bg-blue-950/25 shadow-sm'
                        : 'border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/70 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isSelected
                            ? 'bg-slate-200 text-slate-800 dark:bg-blue-900/50 dark:text-blue-100'
                            : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {initial}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                              {u.displayName || 'Unnamed User'}
                            </span>
                            {(isPro || isVideoPro || isOwner) && (
                              <BadgeCheck
                                className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          {ago.isJustNow ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 text-[10px] font-bold shrink-0">
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                                aria-hidden="true"
                              />
                              সক্রিয়
                            </span>
                          ) : isPro ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 text-[10px] font-bold shrink-0">
                              PRO সক্রিয়
                            </span>
                          ) : isVideoPro ? (
                            <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800 text-[10px] font-bold shrink-0">
                              ভিডিও PRO
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700 text-[10px] font-semibold shrink-0">
                              ফ্রি ইউজার
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {u.email}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {isPro && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[10px] font-bold tabular-nums">
                              PRO ({days} দিন)
                            </span>
                          )}
                          {isVideoPro && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800 text-[10px] font-bold tabular-nums">
                              ভিডিও PRO ({videoDays} দিন)
                            </span>
                          )}
                          {!isSelected || summary.todayTotal > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                              <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                              {summary.todayTotal}টি কাজ আজ
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Stage Area (67%): User Control & Live Monitor */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          {!detail ? (
            <div className="py-24 px-6 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 dark:text-zinc-700 mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-700 dark:text-zinc-300">
                কোনো ইউজার নির্বাচিত নেই
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                বাম পাশের তালিকা থেকে একজন ইউজার নির্বাচন করে লাইভ মনিটর ও কন্ট্রোল করুন।
              </p>
            </div>
          ) : (
            <div>
              {/* Stage Header */}
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  ইউজার কন্ট্রোল ও লাইভ মনিটর: {detail.u.displayName || detail.u.email}
                </h3>
                <div className="flex items-center gap-2 shrink-0">
                  {detail.isSelf && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                      OWNER
                    </span>
                  )}
                  <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full tabular-nums">
                    মোট কাজ: {detail.summary.lifetimeTotal} টি
                  </span>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* User Profile Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-slate-200/90 dark:bg-zinc-800 flex items-center justify-center text-base font-bold text-slate-700 dark:text-zinc-200 shrink-0">
                      {detail.avatarInitial}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                          {detail.u.displayName || 'Unnamed User'}
                        </h4>
                        {detail.ago.isJustNow ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-bold">
                            <span
                              className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                              aria-hidden="true"
                            />
                            সক্রিয়
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[11px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" aria-hidden="true" />
                            {detail.summary.todayTotal > 0 ? 'আজ সক্রিয়' : 'নিষ্ক্রিয়'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate">{detail.u.email}</span>
                        <span aria-hidden="true">•</span>
                        <span>{detail.ago.label}</span>
                        {detail.lastToolLabel && (
                          <>
                            <span aria-hidden="true">•</span>
                            <span className="font-semibold text-slate-700 dark:text-zinc-300">
                              টুল: {detail.lastToolLabel}
                            </span>
                          </>
                        )}
                      </p>
                      {(detail.u.lastPassKeyCode || detail.u.lastVideoPassKeyCode) && (
                        <p className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500">
                          {detail.u.lastPassKeyCode ? `প্রো কি: ${detail.u.lastPassKeyCode}` : ''}
                          {detail.u.lastPassKeyCode && detail.u.lastVideoPassKeyCode ? ' • ' : ''}
                          {detail.u.lastVideoPassKeyCode
                            ? `ভিডিও কি: ${detail.u.lastVideoPassKeyCode}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Countdown Section */}
                <div className="space-y-3">
                  {/* Metadata Pro Countdown Card */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          মেটাডেটা প্রো কাউন্টডাউন
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                          {detail.proCountdown
                            ? detail.proCountdown.hasStartDate
                              ? `দিন ${detail.proCountdown.elapsedDays}/${detail.proCountdown.totalDays} (${detail.proCountdown.remainingDays} দিন বাকি)`
                              : `${detail.proCountdown.remainingDays} দিন বাকি`
                            : 'ফ্রি প্ল্যান (নিষ্ক্রিয়)'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-zinc-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{
                            width: detail.proCountdown
                              ? `${Math.max(4, detail.proCountdown.progressPercent ?? 100)}%`
                              : '0%',
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                        {detail.proCountdown ? (
                          <>
                            <span>
                              শুরু: {detail.proCountdown.startDateLabel ?? 'পুরোনো এন্ট্রি'} | শেষ:{' '}
                              {detail.proCountdown.expiryDateLabel}
                            </span>
                          </>
                        ) : (
                          <span>চালু করলে ৩০ দিনের মেটাডেটা প্রো অ্যাক্টিভ হবে</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantOneMonthPro(detail.u)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:border-emerald-700 dark:hover:text-emerald-300 text-xs font-bold text-slate-800 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        +১ মাস প্রো
                      </button>
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantTwoMonthsPro(detail.u)}
                        title="২ মাসের (৬০ দিন) মেটাডেটা প্রো দিন"
                        className="inline-flex items-center h-9 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-100/80 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-[11px] font-bold text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        +২ মাস
                      </button>
                    </div>
                  </div>

                  {/* Video Pro Countdown Card */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                          ভিডিও প্রো কাউন্টডাউন
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                          {detail.videoCountdown
                            ? detail.videoCountdown.hasStartDate
                              ? `দিন ${detail.videoCountdown.elapsedDays}/${detail.videoCountdown.totalDays} (${detail.videoCountdown.remainingDays} দিন বাকি)`
                              : `${detail.videoCountdown.remainingDays} দিন বাকি`
                            : 'ফ্রি প্ল্যান (নিষ্ক্রিয়)'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-zinc-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-cyan-500 transition-all"
                          style={{
                            width: detail.videoCountdown
                              ? `${Math.max(4, detail.videoCountdown.progressPercent ?? 100)}%`
                              : '0%',
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                        {detail.videoCountdown ? (
                          <span>
                            শুরু: {detail.videoCountdown.startDateLabel ?? 'পুরোনো এন্ট্রি'} | শেষ:{' '}
                            {detail.videoCountdown.expiryDateLabel}
                          </span>
                        ) : (
                          <span>চালু করলে ৩০ দিনের আনলিমিটেড ভিডিও প্রো অ্যাক্টিভ হবে</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantOneMonthVideoPro(detail.u)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-cyan-50 hover:border-cyan-300 hover:text-cyan-700 dark:hover:bg-cyan-950/40 dark:hover:border-cyan-700 dark:hover:text-cyan-300 text-xs font-bold text-slate-800 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        +১ মাস ভিডিও
                      </button>
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantTwoMonthsVideoPro(detail.u)}
                        title="২ মাসের (৬০ দিন) ভিডিও প্রো দিন"
                        className="inline-flex items-center h-9 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-100/80 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-[11px] font-bold text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        +২ মাস
                      </button>
                    </div>
                  </div>
                </div>

                {/* Resource Counters (2x3 Grid) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {detail.resourceCards.map((card) => {
                      const Icon = card.icon;
                      return (
                        <div
                          key={card.id}
                          className={`rounded-xl border px-3.5 py-3 flex items-center gap-3 transition-colors ${
                            card.hit
                              ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/25'
                              : 'border-slate-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconCls}`}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                              {card.label}
                            </p>
                            <p
                              className={`text-sm font-extrabold font-mono tabular-nums truncate ${
                                card.hit
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {card.value}
                            </p>
                            {card.sub && (
                              <p className="text-[9.5px] font-medium text-slate-400 dark:text-zinc-500 truncate">
                                {card.sub}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {detail.extraActivity.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        অন্যান্য টুল (আজ):
                      </span>
                      {detail.extraActivity.map((item) => (
                        <span
                          key={item.label}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 tabular-nums"
                        >
                          {item.label}: {item.count}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Package Actions Bar + Danger Zone */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <div className="xl:col-span-7 space-y-2.5">
                    <p className="text-[11.5px] font-bold text-slate-600 dark:text-zinc-400">
                      প্যাকেজ ও রিসোর্স অ্যাকশন
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onTogglePro(detail.u)}
                        className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold text-white shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                          detail.isPro
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                        {detail.isPro ? 'PRO সক্রিয় (বন্ধ করুন)' : 'PRO বন্ধ (চালু করুন)'}
                      </button>

                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onToggleVideoPro(detail.u)}
                        className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold text-white shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                          detail.isVideoPro
                            ? 'bg-cyan-600 hover:bg-cyan-700'
                            : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        <Film className="w-3.5 h-3.5" aria-hidden="true" />
                        {detail.isVideoPro ? 'ভিডিও সক্রিয় (বন্ধ করুন)' : 'ভিডিও বন্ধ (চালু করুন)'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onResetQuota(detail.u)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/60 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        লিমিট রিসেট
                      </button>
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onRequestClearHistory(detail.u)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                        হিস্ট্রি মুছুন
                      </button>
                    </div>
                  </div>

                  {/* Danger Zone */}
                  <div className="xl:col-span-5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-rose-700 dark:text-rose-300 leading-snug">
                          ডেঞ্জার জোন: অ্যাকাউন্ট ডিলিট করুন
                        </p>
                        <p className="text-[11px] text-rose-600/85 dark:text-rose-400/90 mt-0.5">
                          এই ইউজারের সমস্ত ডেটা স্থায়ীভাবে মুছে যাবে
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={detail.isRowBusy || detail.isSelf}
                        title={
                          detail.isSelf
                            ? 'ওনার অ্যাকাউন্ট ডিলিট করা যাবে না'
                            : 'এই ইউজারের অ্যাকাউন্ট স্থায়ীভাবে ডিলিট করুন'
                        }
                        onClick={() => onRequestDeleteUser(detail.u)}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-rose-950/60 hover:bg-rose-600 hover:border-rose-600 hover:text-white dark:hover:bg-rose-600 dark:hover:text-white text-xs font-bold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        ইউজার ডিলিট করুন
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
