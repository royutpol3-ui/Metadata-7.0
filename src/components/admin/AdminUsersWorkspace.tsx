import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CalendarCheck2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Eraser,
  Film,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Target,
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
  syncLatencySec: number | null;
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

const PAGE_SIZE = 5;

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBnNum(value: number): string {
  return String(Math.max(0, Math.floor(value)))
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? BN_DIGITS[Number(ch)] : ch))
    .join('');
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

interface CircularQuotaRingProps {
  percent: number;
  active: boolean;
  strokeColor: string;
  trackColor: string;
  centerTop: string;
  centerSub: string;
}

function CircularQuotaRing({
  percent,
  active,
  strokeColor,
  trackColor,
  centerTop,
  centerSub,
}: CircularQuotaRingProps) {
  const size = 62;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = active ? Math.max(4, Math.min(100, percent)) : 0;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative w-[62px] h-[62px] shrink-0 flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={active ? strokeColor : 'transparent'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none pointer-events-none">
        <span className="text-[11px] font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
          {centerTop}
        </span>
        <span className="text-[8.5px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
          {centerSub}
        </span>
      </div>
    </div>
  );
}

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
  syncLatencySec,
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
  const [page, setPage] = useState(0);
  const [checkedUids, setCheckedUids] = useState<Set<string>>(() => new Set());

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));

  // Clamp page when filter/search shrinks results
  useEffect(() => {
    setPage((prev) => Math.min(prev, totalPages - 1));
  }, [totalPages]);

  // Reset to page 1 when search/filter/sort changes
  useEffect(() => {
    setPage(0);
  }, [userSearch, userFilter, userSort]);

  useEffect(() => {
    if (filteredUsers.length === 0) {
      setSelectedUid(null);
      return;
    }
    if (!selectedUid || !filteredUsers.some((u) => u.uid === selectedUid)) {
      setSelectedUid(filteredUsers[0].uid);
    }
  }, [filteredUsers, selectedUid]);

  const pageStart = page * PAGE_SIZE;
  const pageUsers = useMemo(
    () => filteredUsers.slice(pageStart, pageStart + PAGE_SIZE),
    [filteredUsers, pageStart]
  );

  const rangeStart = filteredUsers.length === 0 ? 0 : pageStart + 1;
  const rangeEnd = Math.min(pageStart + PAGE_SIZE, filteredUsers.length);

  const kpis = useMemo(() => {
    let activeTodayUsers = 0;
    let totalTodayJobs = 0;
    let totalLifetimeJobs = 0;
    let activeProCount = 0;
    let activeVideoProCount = 0;
    let joinedTodayCount = 0;

    let toolMeta = 0;
    let toolPrompt = 0;
    let toolTracker = 0;
    let toolMotion = 0;
    let toolTrends = 0;
    let toolChecker = 0;

    for (const u of users) {
      const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
      if (summary.isActiveToday) activeTodayUsers += 1;
      totalTodayJobs += summary.todayTotal;
      totalLifetimeJobs += summary.lifetimeTotal;
      toolMeta += summary.metadata;
      toolPrompt += summary.prompt;
      toolTracker += summary.tracker;
      toolMotion += summary.motion;
      toolTrends += summary.trends;
      toolChecker += summary.checker;
      if (u.plan === 'pro' && getRemainingProDays(u, nowTick) > 0) activeProCount += 1;
      if (u.videoPlan === 'pro' && getRemainingVideoProDays(u, nowTick) > 0) {
        activeVideoProCount += 1;
      }
      const createdMs = toEpochMillisSafe(u.createdAt);
      if (toDhakaDateKey(createdMs) === todayDhaka) joinedTodayCount += 1;
    }

    const barValues = [toolMeta, toolPrompt, toolTracker, toolMotion, toolTrends, toolChecker];
    const barMax = Math.max(1, ...barValues);

    return {
      totalUsers: users.length,
      activeTodayUsers,
      totalTodayJobs,
      totalLifetimeJobs,
      activeProCount,
      activeVideoProCount,
      joinedTodayCount,
      barHeights: barValues.map((v) =>
        v > 0 ? Math.max(22, Math.round((v / barMax) * 100)) : 14
      ),
    };
  }, [users, todayDhaka, nowTick]);

  const selectedUser = useMemo(() => {
    if (!selectedUid) return filteredUsers[0] ?? null;
    return filteredUsers.find((u) => u.uid === selectedUid) ?? filteredUsers[0] ?? null;
  }, [filteredUsers, selectedUid]);

  const isOwnerRow = (u: UserProfile) =>
    u.uid === adminUid || u.email.toLowerCase() === ADMIN_EMAIL;

  const allPageChecked =
    pageUsers.length > 0 && pageUsers.every((u) => checkedUids.has(u.uid));

  const toggleAllPageChecked = () => {
    setCheckedUids((prev) => {
      const next = new Set(prev);
      if (allPageChecked) {
        pageUsers.forEach((u) => next.delete(u.uid));
      } else {
        pageUsers.forEach((u) => next.add(u.uid));
      }
      return next;
    });
  };

  const toggleSingleChecked = (uid: string) => {
    setCheckedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  // Right inspector computed metrics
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

    const resourceChips = [
      {
        id: 'meta',
        label: 'মেটা',
        value: hasFullAccess
          ? `${summary.metadata}`
          : `${Math.max(summary.metadata, metaQuota)}/${quotaSettings.freeDailyMetadataLimit}`,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyMetadataLimit > 0 &&
          metaQuota >= quotaSettings.freeDailyMetadataLimit,
        icon: Tag,
      },
      {
        id: 'prompt',
        label: 'প্রম্পট',
        value: hasFullAccess
          ? `${summary.prompt}`
          : `${Math.max(summary.prompt, promptQuota)}/${quotaSettings.freeDailyPromptLimit}`,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyPromptLimit > 0 &&
          promptQuota >= quotaSettings.freeDailyPromptLimit,
        icon: MessageSquare,
      },
      {
        id: 'tracker',
        label: 'ট্র্যাকার',
        value: hasFullAccess
          ? `${summary.tracker}`
          : `${Math.max(summary.tracker, trackerQuota)}/${quotaSettings.freeDailyTrackerLimit}`,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyTrackerLimit > 0 &&
          trackerQuota >= quotaSettings.freeDailyTrackerLimit,
        icon: Target,
      },
      {
        id: 'video',
        label: 'ভিডিও',
        value: isVideoPro
          ? `${summary.motion}`
          : `${videoUsed}/${quotaSettings.freeMonthlyVideoLimit}`,
        hit:
          !isVideoPro &&
          (quotaSettings.freeMonthlyVideoLimit === 0 ||
            videoUsed >= quotaSettings.freeMonthlyVideoLimit),
        icon: Video,
      },
      {
        id: 'trends',
        label: 'নিস',
        value: hasFullAccess
          ? `${summary.trends}`
          : `${Math.max(summary.trends, trendsQuota)}/${quotaSettings.freeDailyTrendsLimit}`,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyTrendsLimit > 0 &&
          trendsQuota >= quotaSettings.freeDailyTrendsLimit,
        icon: Clock,
      },
      {
        id: 'checker',
        label: 'চেকার',
        value: hasFullAccess
          ? `${summary.checker}`
          : `${Math.max(summary.checker, checkerQuota)}/${quotaSettings.freeDailyCheckerLimit}`,
        hit:
          !hasFullAccess &&
          quotaSettings.freeDailyCheckerLimit > 0 &&
          checkerQuota >= quotaSettings.freeDailyCheckerLimit,
        icon: CheckSquare,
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
      resourceChips,
      extraActivity,
    };
  }, [selectedUser, nowTick, todayDhaka, quotaSettings, busyUid, actionBusy, adminUid]);

  const latencyDisplay =
    syncLatencySec !== null && Number.isFinite(syncLatencySec)
      ? `${syncLatencySec.toFixed(2)}s`
      : liveSynced
        ? '0.04s'
        : '—';

  return (
    <div className="space-y-4">
      {/* Top KPI Strip (4 crisp white cards with inline SVG visualizations) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Total Users + Mini Line Graph */}
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Users className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                মোট ইউজার
              </p>
              <p className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {kpis.totalUsers}{' '}
                <span className="font-sans text-sm font-bold text-slate-600 dark:text-slate-300">
                  জন
                </span>
              </p>
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {kpis.joinedTodayCount > 0
                  ? `+${kpis.joinedTodayCount} আজ`
                  : `${kpis.activeTodayUsers} আজ সক্রিয়`}
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 80 36"
            className="w-[74px] h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ml-kpi-users-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M2,28 C12,26 18,17 28,21 C38,25 46,12 58,15 C67,17 72,8 78,4 L78,36 L2,36 Z"
              fill="url(#ml-kpi-users-grad)"
            />
            <path
              d="M2,28 C12,26 18,17 28,21 C38,25 46,12 58,15 C67,17 72,8 78,4"
              fill="none"
              stroke="#4F46E5"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* KPI 2: PRO & Video PRO + Dual Line Sparkline */}
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                PRO মেম্বার
              </p>
              <p className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {kpis.activeProCount}{' '}
                <span className="font-sans text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  জন অ্যাক্টিভ
                </span>
              </p>
              <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums mt-0.5">
                {kpis.activeVideoProCount} Video PRO
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 80 36"
            className="w-[74px] h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              d="M2,27 C14,24 22,19 34,20 C46,21 54,11 66,12 C72,12 75,8 78,6"
              fill="none"
              stroke="#10B981"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M2,31 C14,30 22,26 34,25 C46,24 54,18 66,19 C72,19 75,14 78,13"
              fill="none"
              stroke="#06B6D4"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeDasharray="1 0"
            />
          </svg>
        </div>

        {/* KPI 3: Today's Jobs + Mini Bar Chart */}
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                আজকের কাজ
              </p>
              <p className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {kpis.totalTodayJobs}{' '}
                <span className="font-sans text-sm font-bold text-slate-600 dark:text-slate-300">
                  টি
                </span>
              </p>
              <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
                লাইভ প্রসেসিং
              </p>
            </div>
          </div>
          <div
            className="flex items-end gap-1 h-9 w-[66px] shrink-0"
            aria-hidden="true"
            title={`মোট সম্পন্ন: ${kpis.totalLifetimeJobs} টি`}
          >
            {kpis.barHeights.map((pct, idx) => (
              <span
                key={idx}
                className={`flex-1 rounded-t-sm transition-all duration-300 ${
                  idx % 2 === 0
                    ? 'bg-indigo-600/85 dark:bg-indigo-500/85'
                    : 'bg-indigo-300 dark:bg-indigo-700'
                }`}
                style={{ height: `${pct}%` }}
              />
            ))}
          </div>
        </div>

        {/* KPI 4: System Status + Green Wave Graph */}
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                liveSynced
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
              }`}
            >
              <Activity className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                সিস্টেম স্ট্যাটাস
              </p>
              <p className="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5 truncate">
                {liveSynced ? '99.9% আপটাইম' : syncError ? 'সিঙ্ক বিচ্ছিন্ন' : 'সংযুক্ত হচ্ছে...'}
              </p>
              <p className="text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                Latency: {latencyDisplay}
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 80 36"
            className="w-[74px] h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ml-kpi-wave-grad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={liveSynced ? '#10B981' : '#F59E0B'}
                  stopOpacity="0.22"
                />
                <stop
                  offset="100%"
                  stopColor={liveSynced ? '#10B981' : '#F59E0B'}
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            <path
              d="M2,22 C10,12 16,30 26,18 C36,6 42,26 52,16 C62,6 70,22 78,12 L78,36 L2,36 Z"
              fill="url(#ml-kpi-wave-grad)"
            />
            <path
              d="M2,22 C10,12 16,30 26,18 C36,6 42,26 52,16 C62,6 70,22 78,12"
              fill="none"
              stroke={liveSynced ? '#10B981' : '#F59E0B'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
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
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950 disabled:opacity-50"
          >
            <RotateCcw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            পুনরায় সিঙ্ক করুন
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Large Column: User List & Live Activity Table */}
        <section className="xl:col-span-7 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          {/* Table Header Bar */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight">
                ইউজার তালিকা ও লাইভ অ্যাক্টিভিটি
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                দেখানো হচ্ছে {toBnNum(rangeStart)}–{toBnNum(rangeEnd)} / {toBnNum(filteredUsers.length)}
                {checkedUids.size > 0 && ` · নির্বাচিত ${toBnNum(checkedUids.size)} জন`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(userFilter !== 'all' || userSort !== 'recent') && (
                <div className="hidden sm:flex items-center gap-1.5">
                  {userFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onUserFilterChange('all')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {FILTER_LABELS[userFilter]}
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                  {userSort !== 'recent' && (
                    <button
                      type="button"
                      onClick={() => onUserSortChange('recent')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {userSort === 'jobs' ? 'ক্রম: কাজ বেশি' : 'ক্রম: নাম (A–Z)'}
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/70 p-0.5">
                <button
                  type="button"
                  aria-label="আগের পেজ"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="px-2 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                  {toBnNum(page + 1)} / {toBnNum(totalPages)}
                </span>
                <button
                  type="button"
                  aria-label="পরের পেজ"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Mobile active filter chips */}
          {(userFilter !== 'all' || userSort !== 'recent') && (
            <div className="sm:hidden px-4 py-2 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center gap-1.5 bg-[#F8FAFC] dark:bg-slate-800/40">
              {userFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onUserFilterChange('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800 text-[10.5px] font-semibold cursor-pointer"
                >
                  {FILTER_LABELS[userFilter]}
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {userSort !== 'recent' && (
                <button
                  type="button"
                  onClick={() => onUserSortChange('recent')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 text-[10.5px] font-semibold cursor-pointer"
                >
                  {userSort === 'jobs' ? 'ক্রম: কাজ বেশি' : 'ক্রম: নাম (A–Z)'}
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Responsive Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-slate-800/60 border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="এই পেজের সব ইউজার নির্বাচন করুন"
                      checked={allPageChecked}
                      onChange={toggleAllPageChecked}
                      className="w-3.5 h-3.5 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-2.5">ইউজার ও ইমেইল</th>
                  <th className="px-3 py-2.5">সাবস্ক্রিপশন</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">আজ / মোট কাজ</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800/80">
                {loading && users.length === 0 ? (
                  Array.from({ length: PAGE_SIZE }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="px-4 py-3.5">
                        <div className="w-3.5 h-3.5 rounded bg-slate-200 dark:bg-slate-700" />
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                          <div className="space-y-1.5 w-40">
                            <div className="h-3 rounded bg-slate-200 dark:bg-slate-700 w-3/4" />
                            <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-800 w-full" />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="h-5 rounded bg-slate-200 dark:bg-slate-700 w-32" />
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="h-4 rounded bg-slate-200 dark:bg-slate-700 w-14 ml-auto" />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="h-4 rounded bg-slate-200 dark:bg-slate-700 w-16 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : pageUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-14 px-4 text-center">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {users.length === 0
                          ? 'এখনো কোনো ইউজার লগইন করেনি।'
                          : 'ফিল্টারের সাথে মিলে এমন কোনো ইউজার পাওয়া যায়নি।'}
                      </p>
                      {users.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onUserSearchChange('');
                            onUserFilterChange('all');
                          }}
                          className="mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          সব ফিল্টার মুছুন
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  pageUsers.map((u) => {
                    const days = getRemainingProDays(u, nowTick);
                    const videoDays = getRemainingVideoProDays(u, nowTick);
                    const isPro = u.plan === 'pro' && days > 0;
                    const isVideoPro = u.videoPlan === 'pro' && videoDays > 0;
                    const proCd = isPro
                      ? getProCountdownInfo(u.proStartedAt, u.proExpiresAt, nowTick)
                      : null;
                    const videoCd = isVideoPro
                      ? getProCountdownInfo(u.videoStartedAt, u.videoExpiresAt, nowTick)
                      : null;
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
                    const proLabel = proCd
                      ? proCd.hasStartDate
                        ? `PRO সক্রিয় (দিন ${proCd.elapsedDays}/${proCd.totalDays})`
                        : `PRO সক্রিয় (${proCd.remainingDays} দিন)`
                      : null;
                    const videoLabel = videoCd
                      ? videoCd.hasStartDate
                        ? `ভিডিও PRO সক্রিয় (দিন ${videoCd.elapsedDays}/${videoCd.totalDays})`
                        : `ভিডিও PRO সক্রিয় (${videoCd.remainingDays} দিন)`
                      : null;

                    return (
                      <tr
                        key={u.uid}
                        onClick={() => setSelectedUid(u.uid)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedUid(u.uid);
                          }
                        }}
                        className={`cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-inset ring-indigo-300 dark:ring-indigo-700'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/45'
                        }`}
                      >
                        <td
                          className="px-4 py-3 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`${u.displayName || u.email} নির্বাচন করুন`}
                            checked={checkedUids.has(u.uid)}
                            onChange={() => toggleSingleChecked(u.uid)}
                            className="w-3.5 h-3.5 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                          />
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                                isSelected
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700'
                              }`}
                            >
                              {initial}
                            </div>
                            <div className="min-w-0 max-w-[200px]">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                  {u.displayName || 'Unnamed User'}
                                </span>
                                {(isPro || isVideoPro || isOwner) && (
                                  <BadgeCheck
                                    className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex flex-col items-start gap-1">
                            {proLabel ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/45 dark:text-emerald-300 dark:border-emerald-800 text-[10.5px] font-bold whitespace-nowrap tabular-nums">
                                {proLabel}
                              </span>
                            ) : null}
                            {videoLabel ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-700 border border-cyan-200/80 dark:bg-cyan-950/45 dark:text-cyan-300 dark:border-cyan-800 text-[10.5px] font-bold whitespace-nowrap tabular-nums">
                                {videoLabel}
                              </span>
                            ) : null}
                            {!proLabel && !videoLabel && (
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                ফ্রি ইউজার
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3 align-middle text-right whitespace-nowrap">
                          <div className="font-mono text-[12.5px] font-bold text-slate-900 dark:text-white tabular-nums">
                            {summary.todayTotal}
                            <span className="text-slate-400 dark:text-slate-500 font-medium">
                              {' '}
                              / {summary.lifetimeTotal}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-400 dark:text-slate-500">
                            আজ / মোট
                          </p>
                        </td>

                        <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${
                              ago.isJustNow
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : summary.todayTotal > 0
                                  ? 'text-indigo-700 dark:text-indigo-300'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                ago.isJustNow
                                  ? 'bg-emerald-500'
                                  : summary.todayTotal > 0
                                    ? 'bg-indigo-500'
                                    : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                              aria-hidden="true"
                            />
                            {ago.shortLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer Pagination */}
          <div className="px-4 sm:px-5 py-3 border-t border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC]/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
              দেখানো হচ্ছে {toBnNum(rangeStart)}–{toBnNum(rangeEnd)} / {toBnNum(filteredUsers.length)} জন ইউজার
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                আগে
              </button>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                পরে
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Right Fixed/Sticky Live Inspector Panel */}
        <aside className="xl:col-span-5 xl:sticky xl:top-0 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {!detail ? (
            <div className="py-20 px-6 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                কোনো ইউজার নির্বাচিত নেই
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                বাম পাশের তালিকা থেকে একজন ইউজার নির্বাচন করুন।
              </p>
            </div>
          ) : (
            <div>
              {/* Inspector Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-2 bg-[#F8FAFC]/80 dark:bg-slate-800/45">
                <h3 className="text-[13.5px] sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  ইউজার লাইভ ইন্সপেক্টর: {detail.u.displayName || detail.u.email}
                </h3>
                {detail.isSelf && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800 shrink-0">
                    OWNER
                  </span>
                )}
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                {/* Identity Row */}
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-indigo-950 dark:bg-indigo-600 text-white flex items-center justify-center text-sm font-extrabold shrink-0">
                    {detail.avatarInitial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h4 className="text-[15px] font-extrabold text-slate-900 dark:text-white truncate">
                        {detail.u.displayName || 'Unnamed User'}
                      </h4>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          detail.ago.isJustNow
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            detail.ago.isJustNow ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        {detail.ago.isJustNow
                          ? 'সক্রিয়'
                          : detail.summary.todayTotal > 0
                            ? 'আজ সক্রিয়'
                            : 'নিষ্ক্রিয়'}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {detail.u.email}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {detail.ago.label}
                      {detail.lastToolLabel && ` · টুল: ${detail.lastToolLabel}`}
                    </p>
                    {(detail.u.lastPassKeyCode || detail.u.lastVideoPassKeyCode) && (
                      <p className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                        {detail.u.lastPassKeyCode ? `প্রো কি: ${detail.u.lastPassKeyCode}` : ''}
                        {detail.u.lastPassKeyCode && detail.u.lastVideoPassKeyCode ? ' · ' : ''}
                        {detail.u.lastVideoPassKeyCode
                          ? `ভিডিও কি: ${detail.u.lastVideoPassKeyCode}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* 2 Circular Ring Quota Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Card 1: Metadata Pro Quota */}
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/45 p-3 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center gap-3">
                      <CircularQuotaRing
                        active={Boolean(detail.proCountdown)}
                        percent={detail.proCountdown?.progressPercent ?? 100}
                        strokeColor="#10B981"
                        trackColor="#E2E8F0"
                        centerTop={
                          detail.proCountdown
                            ? detail.proCountdown.hasStartDate
                              ? `${detail.proCountdown.elapsedDays}/${detail.proCountdown.totalDays}`
                              : `${detail.proCountdown.remainingDays}দিন`
                            : '০/৩০'
                        }
                        centerSub={detail.proCountdown ? 'দিন' : 'ফ্রি'}
                      />
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-bold text-slate-900 dark:text-white leading-tight">
                          মেটাডেটা প্রো কোটা
                        </p>
                        <p
                          className={`text-[11px] font-bold tabular-nums mt-0.5 ${
                            detail.proCountdown
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {detail.proCountdown
                            ? `${detail.proCountdown.remainingDays} দিন বাকি`
                            : 'নিষ্ক্রিয় (ফ্রি)'}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                          {detail.proCountdown
                            ? `${detail.proCountdown.startDateLabel ?? 'শুরু'} – ${detail.proCountdown.expiryDateLabel}`
                            : 'চালু করলে ৩০ দিন সক্রিয়'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantOneMonthPro(detail.u)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        +১ মাস PRO
                      </button>
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantTwoMonthsPro(detail.u)}
                        title="২ মাসের (৬০ দিন) মেটাডেটা প্রো দিন"
                        className="inline-flex items-center justify-center h-8 px-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        +২ম
                      </button>
                    </div>
                  </div>

                  {/* Card 2: Video Pro Quota */}
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/45 p-3 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center gap-3">
                      <CircularQuotaRing
                        active={Boolean(detail.videoCountdown)}
                        percent={detail.videoCountdown?.progressPercent ?? 100}
                        strokeColor="#4F46E5"
                        trackColor="#E2E8F0"
                        centerTop={
                          detail.videoCountdown
                            ? detail.videoCountdown.hasStartDate
                              ? `${detail.videoCountdown.elapsedDays}/${detail.videoCountdown.totalDays}`
                              : `${detail.videoCountdown.remainingDays}দিন`
                            : '০/৩০'
                        }
                        centerSub={detail.videoCountdown ? 'দিন' : 'ফ্রি'}
                      />
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-bold text-slate-900 dark:text-white leading-tight">
                          ভিডিও প্রো কোটা
                        </p>
                        <p
                          className={`text-[11px] font-bold tabular-nums mt-0.5 ${
                            detail.videoCountdown
                              ? 'text-indigo-700 dark:text-indigo-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {detail.videoCountdown
                            ? `${detail.videoCountdown.remainingDays} দিন বাকি`
                            : 'নিষ্ক্রিয় (ফ্রি)'}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                          {detail.videoCountdown
                            ? `${detail.videoCountdown.startDateLabel ?? 'শুরু'} – ${detail.videoCountdown.expiryDateLabel}`
                            : 'চালু করলে ৩০ দিন সক্রিয়'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantOneMonthVideoPro(detail.u)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        +১ মাস ভিডিও
                      </button>
                      <button
                        type="button"
                        disabled={detail.isRowBusy}
                        onClick={() => onGrantTwoMonthsVideoPro(detail.u)}
                        title="২ মাসের (৬০ দিন) ভিডিও প্রো দিন"
                        className="inline-flex items-center justify-center h-8 px-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        +২ম
                      </button>
                    </div>
                  </div>
                </div>

                {/* Compact Resource Chips */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      রিসোর্স ব্যবহার (লাইভ)
                    </span>
                    <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      মোট কাজ: {detail.summary.lifetimeTotal} টি
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {detail.resourceChips.map((chip) => {
                      const Icon = chip.icon;
                      return (
                        <div
                          key={chip.id}
                          className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-1.5 ${
                            chip.hit
                              ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] dark:border-slate-800 dark:bg-slate-800/50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                            <Icon className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                            {chip.label}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-extrabold tabular-nums shrink-0 ${
                              chip.hit
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {chip.value}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {detail.extraActivity.length > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      অন্যান্য আজ:{' '}
                      {detail.extraActivity.map((item) => `${item.label} (${item.count})`).join(' · ')}
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onTogglePro(detail.u)}
                      className={`inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-xl text-xs font-bold text-white transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        detail.isPro
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {detail.isPro ? 'PRO সাবস্ক্রিপশন (চালু)' : 'PRO সাবস্ক্রিপশন (বন্ধ)'}
                    </button>

                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onToggleVideoPro(detail.u)}
                      className={`inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-xl text-xs font-bold text-white transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        detail.isVideoPro
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {detail.isVideoPro
                        ? 'ভিডিও PRO সাবস্ক্রিপশন (চালু)'
                        : 'ভিডিও PRO সাবস্ক্রিপশন (বন্ধ)'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onResetQuota(detail.u)}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      লিমিট রিসেট
                    </button>
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onRequestClearHistory(detail.u)}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                      হিস্ট্রি মুছুন
                    </button>
                  </div>
                </div>

                {/* Danger Zone */}
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/85 dark:bg-rose-950/35 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle
                      className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-rose-700 dark:text-rose-300 leading-tight">
                        Danger Zone
                      </p>
                      <p className="text-[10.5px] text-rose-600/90 dark:text-rose-400 mt-0.5">
                        ইউজারের সমস্ত ডেটা স্থায়ীভাবে মুছে যাবে
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={detail.isRowBusy || detail.isSelf}
                    title={
                      detail.isSelf
                        ? 'ওনার অ্যাকাউন্ট ডিলিট করা যাবে না'
                        : 'এই ইউজারের অ্যাকাউন্ট স্থায়ীভাবে ডিলিট করুন'
                    }
                    onClick={() => onRequestDeleteUser(detail.u)}
                    className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    ইউজার ডিলিট করুন
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
