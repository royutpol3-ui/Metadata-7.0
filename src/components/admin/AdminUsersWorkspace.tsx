import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CalendarCheck2,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Crown,
  Eraser,
  Film,
  MapPin,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Target,
  UserPlus,
  Users,
  Video,
  X,
  Zap,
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
  buildLiveActivityFeedItems,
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
  onGrantSixMonthsPro: (user: UserProfile) => void;
  onGrantTwoMonthsVideoPro: (user: UserProfile) => void;
  onGrantSixMonthsVideoPro: (user: UserProfile) => void;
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

interface ArcCountdownRingProps {
  percent: number;
  active: boolean;
  strokeColor: string;
  glowId: string;
  centerMain: string;
  centerLabel: string;
}

function ArcCountdownRing({
  percent,
  active,
  strokeColor,
  glowId,
  centerMain,
  centerLabel,
}: ArcCountdownRingProps) {
  const size = 104;
  const strokeWidth = 8;
  const radius = (size - strokeWidth - 6) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = active ? Math.max(5, Math.min(100, percent)) : 0;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative w-[104px] h-[104px] mx-auto flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-slate-200 dark:stroke-slate-700/60"
          strokeWidth={strokeWidth}
        />
        {active && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            filter={`url(#${glowId})`}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none pointer-events-none">
        <span className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
          {centerMain}
        </span>
        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

interface DualMiniRingProps {
  proRatio: number;
  videoRatio: number;
}

function DualMiniRing({ proRatio, videoRatio }: DualMiniRingProps) {
  const outerR = 20;
  const innerR = 13.5;
  const outerC = 2 * Math.PI * outerR;
  const innerC = 2 * Math.PI * innerR;
  const proOffset = outerC * (1 - Math.max(0.06, Math.min(1, proRatio)));
  const videoOffset = innerC * (1 - Math.max(0.06, Math.min(1, videoRatio)));

  return (
    <svg
      width="50"
      height="50"
      viewBox="0 0 50 50"
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle cx="25" cy="25" r={outerR} fill="none" stroke="rgba(16,185,129,0.16)" strokeWidth="4.5" />
      <circle
        cx="25"
        cy="25"
        r={outerR}
        fill="none"
        stroke="#10B981"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={outerC}
        strokeDashoffset={proOffset}
      />
      <circle cx="25" cy="25" r={innerR} fill="none" stroke="rgba(6,182,212,0.18)" strokeWidth="4" />
      <circle
        cx="25"
        cy="25"
        r={innerR}
        fill="none"
        stroke="#06B6D4"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={innerC}
        strokeDashoffset={videoOffset}
      />
    </svg>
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
  onGrantSixMonthsPro,
  onGrantTwoMonthsVideoPro,
  onGrantSixMonthsVideoPro,
  onResetQuota,
  onRequestClearHistory,
  onRequestDeleteUser,
}: AdminUsersWorkspaceProps) {
  const [selectedUid, setSelectedUid] = useState<string | null>(
    () => filteredUsers[0]?.uid ?? users[0]?.uid ?? null
  );
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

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
    const denom = Math.max(1, users.length);

    return {
      totalUsers: users.length,
      activeTodayUsers,
      totalTodayJobs,
      totalLifetimeJobs,
      activeProCount,
      activeVideoProCount,
      joinedTodayCount,
      proRatio: activeProCount / denom,
      videoRatio: activeVideoProCount / denom,
      barHeights: barValues.map((v) =>
        v > 0 ? Math.max(24, Math.round((v / barMax) * 100)) : 16
      ),
    };
  }, [users, todayDhaka, nowTick]);

  const selectedUser = useMemo(() => {
    if (!selectedUid) return filteredUsers[0] ?? null;
    return filteredUsers.find((u) => u.uid === selectedUid) ?? filteredUsers[0] ?? null;
  }, [filteredUsers, selectedUid]);

  const liveActivityFeed = useMemo(
    () => buildLiveActivityFeedItems(users, todayDhaka, nowTick, 8),
    [users, todayDhaka, nowTick]
  );

  const isOwnerRow = (u: UserProfile) =>
    u.uid === adminUid || u.email.toLowerCase() === ADMIN_EMAIL;

  const handleCopyInvite = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.origin : '';
      if (url && navigator?.clipboard) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(false);
    }
  };

  // Computed metrics for selected user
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

    const counterChips = [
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
        tint: 'text-emerald-600 dark:text-emerald-400',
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
        tint: 'text-cyan-600 dark:text-cyan-400',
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
        tint: 'text-sky-600 dark:text-sky-400',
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
        tint: 'text-teal-600 dark:text-teal-400',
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
        tint: 'text-emerald-600 dark:text-emerald-300',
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
        tint: 'text-cyan-600 dark:text-cyan-300',
      },
    ];

    const extraActivity = [
      summary.seo > 0 ? { label: 'SEO', count: summary.seo } : null,
      summary.upscale > 0 ? { label: 'আপস্কেল', count: summary.upscale } : null,
      summary.calendar > 0 ? { label: 'OccasionHub', count: summary.calendar } : null,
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
      counterChips,
      extraActivity,
    };
  }, [selectedUser, nowTick, todayDhaka, quotaSettings, busyUid, actionBusy, adminUid]);

  const latencyMsDisplay =
    syncLatencySec !== null && Number.isFinite(syncLatencySec)
      ? `${Math.max(1, Math.round(syncLatencySec * 1000))}ms Latency`
      : liveSynced
        ? 'রিয়েল-টাইম সিঙ্ক'
        : 'Syncing...';

  return (
    <div className="space-y-4">
      {/* Top KPI Strip (4 Pro-Console Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Total Users + Green Sparkline */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none px-4 py-3.5 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 dark:bg-emerald-500/12 dark:border-emerald-500/25 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                মোট ইউজার
              </p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {kpis.totalUsers}{' '}
                <span className="font-sans text-xs font-semibold text-slate-500 dark:text-slate-400">জন</span>
              </p>
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {kpis.joinedTodayCount > 0
                  ? `+${kpis.joinedTodayCount} আজ`
                  : `${kpis.activeTodayUsers} আজ সক্রিয়`}
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 78 36"
            className="w-[74px] h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ml-dark-users-spark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M2,29 C12,26 19,17 28,21 C38,24 46,11 56,14 C65,16 70,8 76,4 L76,36 L2,36 Z"
              fill="url(#ml-dark-users-spark)"
            />
            <path
              d="M2,29 C12,26 19,17 28,21 C38,24 46,11 56,14 C65,16 70,8 76,4"
              fill="none"
              stroke="#10B981"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Card 2: PRO Status + Dual Ring Indicator */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none px-4 py-3.5 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/12 dark:border-cyan-500/25 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                PRO স্ট্যাটাস
              </p>
              <p className="text-base sm:text-[17px] font-extrabold text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5 truncate">
                <span className="text-emerald-600 dark:text-emerald-400">{kpis.activeProCount}</span> PRO
                <span className="text-slate-300 dark:text-slate-600 mx-1.5">•</span>
                <span className="text-cyan-600 dark:text-cyan-400">{kpis.activeVideoProCount}</span>
              </p>
              <p className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400/90 tabular-nums mt-0.5">
                {kpis.activeVideoProCount} Video PRO
              </p>
            </div>
          </div>
          <DualMiniRing proRatio={kpis.proRatio} videoRatio={kpis.videoRatio} />
        </div>

        {/* Card 3: Today's Live Jobs + Wave/Bar Visualizer */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none px-4 py-3.5 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-600 dark:bg-teal-500/12 dark:border-teal-500/25 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                আজকের লাইভ কাজ
              </p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {kpis.totalTodayJobs}{' '}
                <span className="font-sans text-xs font-semibold text-slate-500 dark:text-slate-400">টি</span>
              </p>
              <p className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 truncate mt-0.5">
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
                    ? 'bg-emerald-500 dark:bg-emerald-400/90'
                    : 'bg-cyan-500 dark:bg-cyan-400/80'
                }`}
                style={{ height: `${pct}%` }}
              />
            ))}
          </div>
        </div>

        {/* Card 4: System Speed & Latency */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none px-4 py-3.5 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                liveSynced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-emerald-500/12 dark:border-emerald-500/25 dark:text-emerald-400'
                  : 'bg-amber-50 border-amber-200 text-amber-600 dark:bg-amber-500/12 dark:border-amber-500/25 dark:text-amber-400'
              }`}
            >
              <Zap className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                সিস্টেম স্পিড ও লেটেন্সি
              </p>
              <p className="text-[17px] font-extrabold text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5 truncate">
                {liveSynced ? '99.98%' : syncError ? 'OFFLINE' : '...'}{' '}
                <span className="font-sans text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {liveSynced ? 'আপটাইম' : ''}
                </span>
              </p>
              <p className="text-[11px] font-mono font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums mt-0.5">
                {latencyMsDisplay}
              </p>
            </div>
          </div>
          <svg
            viewBox="0 0 70 36"
            className="w-[62px] h-9 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              d="M2,22 L12,22 L18,9 L26,29 L34,14 L42,24 L50,18 L68,18"
              fill="none"
              stroke={liveSynced ? '#10B981' : '#F59E0B'}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Sync Retry Banner */}
      {!liveSynced && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
            {syncError || 'লাইভ সিঙ্ক সংযোগ স্থাপন করা হচ্ছে...'}
          </p>
          <button
            type="button"
            onClick={onRetrySync}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:border-amber-400/40 text-[11px] font-bold dark:text-amber-200 cursor-pointer dark:hover:bg-amber-500/30 disabled:opacity-50"
          >
            <RotateCcw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            পুনরায় সিঙ্ক করুন
          </button>
        </div>
      )}

      {/* Live Real-Time User Activity Feed */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none px-4 py-3 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              {liveSynced && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  liveSynced ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </span>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              লাইভ ইউজার অ্যাক্টিভিটি ফিড
            </h3>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/12 dark:text-emerald-300 dark:border-emerald-500/30">
              {kpis.activeTodayUsers} জন আজ সক্রিয়
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            যেকোনো ইউজার কাজ করলেই সাথে সাথে লাইভ আপডেট হবে
          </span>
        </div>

        {liveActivityFeed.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
            আজ এখনো কোনো ইউজার কাজ শুরু করেনি — কেউ কাজ করলেই এখানে লাইভ দেখা যাবে।
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {liveActivityFeed.map((item) => {
              const ago = formatLiveAgo(item.lastActivityMs, nowTick);
              const toolLabel = item.tool ? ACTIVITY_TOOL_LABELS[item.tool] : 'কাজ সম্পন্ন';
              const isSelected = selectedUser?.uid === item.uid;
              return (
                <button
                  key={item.uid}
                  type="button"
                  onClick={() => {
                    if (userFilter !== 'all') onUserFilterChange('all');
                    if (userSearch) onUserSearchChange('');
                    setSelectedUid(item.uid);
                  }}
                  className={`text-left rounded-xl border px-3 py-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500 bg-cyan-50/70 dark:border-cyan-400/80 dark:bg-cyan-950/35'
                      : item.isJustNow
                        ? 'border-emerald-300 bg-emerald-50/60 hover:border-emerald-400 dark:border-emerald-500/40 dark:bg-emerald-950/25 dark:hover:border-emerald-400/60'
                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.displayName}
                    </span>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        item.isJustNow
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {ago.shortLabel}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-semibold text-cyan-700 dark:text-cyan-300 truncate">
                      {toolLabel}
                    </span>
                    <span className="font-mono font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      আজ: {item.todayTotal} • মোট: {item.lifetimeTotal}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main 3-Column Pro-Console Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: ইউজার রোস্টার */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none overflow-hidden flex flex-col transition-colors">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/60">
            <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
              ইউজার রোস্টার
            </h3>
            <span className="font-mono text-[10.5px] font-bold text-cyan-700 bg-cyan-50 border border-cyan-200 dark:text-cyan-300 dark:bg-cyan-500/10 dark:border-cyan-500/25 px-2 py-0.5 rounded-md tabular-nums shrink-0">
              {filteredUsers.length} / {users.length}
            </span>
          </div>

          {(userFilter !== 'all' || userSort !== 'recent') && (
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800/70 flex flex-wrap items-center gap-1.5 bg-slate-50/70 dark:bg-slate-950/40">
              {userFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onUserFilterChange('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30 text-[10px] font-semibold cursor-pointer"
                >
                  {FILTER_LABELS[userFilter]}
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {userSort !== 'recent' && (
                <button
                  type="button"
                  onClick={() => onUserSortChange('recent')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 text-[10px] font-semibold cursor-pointer"
                >
                  {userSort === 'jobs' ? 'কাজ বেশি' : 'A–Z'}
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* User Roster List */}
          <div className="p-2.5 space-y-2 max-h-[500px] overflow-y-auto">
            {loading && users.length === 0 ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 animate-pulse space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 rounded bg-slate-200 dark:bg-slate-800 w-3/4" />
                      <div className="h-2.5 rounded bg-slate-200/70 dark:bg-slate-800/70 w-1/2" />
                    </div>
                  </div>
                </div>
              ))
            ) : filteredUsers.length === 0 ? (
              <div className="py-10 px-3 text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {users.length === 0
                    ? 'এখনো কোনো ইউজার নেই।'
                    : 'কোনো ইউজার পাওয়া যায়নি।'}
                </p>
                {users.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUserSearchChange('');
                      onUserFilterChange('all');
                    }}
                    className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                  >
                    ফিল্টার মুছুন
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
                    className={`w-full text-left rounded-xl p-2.5 transition-all cursor-pointer border ${
                      isSelected
                        ? 'border-cyan-500 bg-cyan-50/80 shadow-[0_0_0_1px_rgba(6,182,212,0.22)] dark:border-cyan-400/80 dark:bg-cyan-950/30 dark:shadow-[0_0_0_1px_rgba(34,211,238,0.28),0_0_18px_-4px_rgba(6,182,212,0.42)]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-slate-900/55 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                          isSelected
                            ? 'bg-gradient-to-br from-cyan-500 to-emerald-500 text-white dark:text-slate-950'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {initial}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {u.displayName || 'Unnamed User'}
                            </span>
                            {(isPro || isVideoPro || isOwner) && (
                              <BadgeCheck
                                className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              ago.isJustNow
                                ? 'bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
                                : summary.todayTotal > 0
                                  ? 'bg-cyan-500 dark:bg-cyan-400'
                                  : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            aria-hidden="true"
                          />
                        </div>

                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {u.email}
                        </p>

                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          {isPro && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/35 dark:text-emerald-300 text-[9.5px] font-bold tabular-nums">
                              PRO ({days} দিন)
                            </span>
                          )}
                          {isVideoPro && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-700 dark:bg-cyan-500/15 dark:border-cyan-500/35 dark:text-cyan-300 text-[9.5px] font-bold tabular-nums">
                              ভিডিও PRO ({videoDays} দিন)
                            </span>
                          )}
                          {!isPro && !isVideoPro && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 text-[9.5px] font-semibold">
                              ফ্রি ইউজার
                            </span>
                          )}
                        </div>

                        <p className="text-[10px] font-mono text-slate-500 mt-1.5 tabular-nums">
                          আজ: <span className="text-slate-800 dark:text-slate-300 font-semibold">{summary.todayTotal}</span>
                          <span className="mx-1.5">•</span>
                          মোট: <span className="text-slate-800 dark:text-slate-300 font-semibold">{summary.lifetimeTotal}</span>
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom Add New User Action */}
          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-slate-900/50 space-y-2">
            {inviteOpen && (
              <div className="rounded-xl border border-cyan-200 bg-cyan-50 dark:border-cyan-500/30 dark:bg-cyan-950/30 p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[10.5px] text-cyan-900 dark:text-cyan-100 leading-relaxed">
                    ইউজারের Google লগইন করলেই এই রোস্টারে সাথে সাথে লাইভ যুক্ত হবে।
                  </p>
                  <button
                    type="button"
                    onClick={() => setInviteOpen(false)}
                    aria-label="বন্ধ করুন"
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white dark:bg-cyan-500/20 dark:hover:bg-cyan-500/30 border border-cyan-600 dark:border-cyan-400/40 text-[10.5px] font-bold dark:text-cyan-200 cursor-pointer transition-colors"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      লিংক কপি হয়েছে
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      ইনভাইট লিংক কপি করুন
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setInviteOpen((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-dashed border-cyan-400/70 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 dark:border-cyan-500/40 dark:bg-cyan-500/8 dark:hover:bg-cyan-500/15 dark:text-cyan-300 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              + নতুন ইউজার যুক্ত করুন
            </button>
          </div>
        </aside>

        {/* MIDDLE COLUMN: সার্ভিস মনিটর ও লাইভ কাউন্টডাউন */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none overflow-hidden transition-colors">
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/60">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
              সার্ভিস মনিটর ও লাইভ কাউন্টডাউন
            </h3>
            {detail && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                মোট কাজ: {detail.summary.lifetimeTotal} টি
              </span>
            )}
          </div>

          {!detail ? (
            <div className="py-24 px-6 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">কোনো ইউজার নির্বাচিত নেই</p>
              <p className="text-xs text-slate-500">
                বাম পাশের রোস্টার থেকে একজন ইউজার নির্বাচন করুন।
              </p>
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-5">
              {/* Selected User Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800/80">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-100 via-emerald-100 to-slate-100 border border-cyan-300 text-cyan-800 dark:from-cyan-500/25 dark:via-emerald-500/20 dark:to-slate-800 dark:border-cyan-400/35 dark:text-cyan-200 flex items-center justify-center text-base font-black shrink-0">
                    {detail.avatarInitial}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                        {detail.u.displayName || 'Unnamed User'}
                      </h4>
                      {detail.isSelf && (
                        <span className="px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-700 dark:bg-cyan-500/15 dark:border-cyan-500/35 dark:text-cyan-300 text-[10px] font-bold">
                          OWNER
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                          detail.ago.isJustNow
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            detail.ago.isJustNow
                              ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                              : detail.summary.todayTotal > 0
                                ? 'bg-cyan-500 dark:bg-cyan-400'
                                : 'bg-slate-400 dark:bg-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        {detail.ago.isJustNow
                          ? 'লাইভ সক্রিয়'
                          : detail.summary.todayTotal > 0
                            ? 'আজ সক্রিয়'
                            : 'নিষ্ক্রিয়'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{detail.u.email}</p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                        বাংলাদেশ (Asia/Dhaka)
                      </span>
                      <span aria-hidden="true">•</span>
                      <span>শেষ কাজ: {detail.ago.label}</span>
                      {detail.lastToolLabel && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="text-cyan-700 dark:text-cyan-300 font-semibold">
                            টুল: {detail.lastToolLabel}
                          </span>
                        </>
                      )}
                    </div>

                    {(detail.u.lastPassKeyCode || detail.u.lastVideoPassKeyCode) && (
                      <p className="text-[10.5px] font-mono text-slate-500">
                        {detail.u.lastPassKeyCode ? `প্রো কি: ${detail.u.lastPassKeyCode}` : ''}
                        {detail.u.lastPassKeyCode && detail.u.lastVideoPassKeyCode ? ' · ' : ''}
                        {detail.u.lastVideoPassKeyCode
                          ? `ভিডিও কি: ${detail.u.lastVideoPassKeyCode}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 2 Large Arc/Ring Countdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Metadata Pro Arc Card */}
                <div className="rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50/70 to-white dark:border-emerald-500/25 dark:from-emerald-950/25 dark:to-slate-900/70 p-4 flex flex-col items-center text-center gap-2.5">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    মেটাডেটা প্রো কাউন্টডাউন
                  </p>

                  <ArcCountdownRing
                    active={Boolean(detail.proCountdown)}
                    percent={detail.proCountdown?.progressPercent ?? 100}
                    strokeColor="#10B981"
                    glowId="ml-pro-arc-glow"
                    centerMain={detail.proCountdown ? String(detail.proCountdown.remainingDays) : '0'}
                    centerLabel="দিন বাকি"
                  />

                  <div className="space-y-0.5">
                    <p className="text-xs font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                      {detail.proCountdown
                        ? detail.proCountdown.hasStartDate
                          ? `দিন ${detail.proCountdown.elapsedDays}/${detail.proCountdown.totalDays}`
                          : `${detail.proCountdown.remainingDays} দিন বাকি`
                        : 'ফ্রি প্ল্যান (নিষ্ক্রিয়)'}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {detail.proCountdown
                        ? `${detail.proCountdown.startDateLabel ?? 'শুরু'} — ${detail.proCountdown.expiryDateLabel}`
                        : 'চালু করলে ৩০ দিন মেটাডেটা PRO'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 w-full pt-1">
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantOneMonthPro(detail.u)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      +১ মাস
                    </button>
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantTwoMonthsPro(detail.u)}
                      title="২ মাসের (৬০ দিন) মেটাডেটা প্রো দিন"
                      className="h-8 px-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:text-emerald-300 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      +২ মাস
                    </button>
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantSixMonthsPro(detail.u)}
                      title="৬ মাসের (১৮০ দিন) মেটাডেটা প্রো দিন"
                      className="h-8 px-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:text-emerald-300 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      +৬ মাস
                    </button>
                  </div>
                </div>

                {/* Video Pro Arc Card */}
                <div className="rounded-2xl border border-cyan-200 bg-gradient-to-b from-cyan-50/70 to-white dark:border-cyan-500/25 dark:from-cyan-950/25 dark:to-slate-900/70 p-4 flex flex-col items-center text-center gap-2.5">
                  <p className="text-xs font-bold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                    ভিডিও প্রো কাউন্টডাউন
                  </p>

                  <ArcCountdownRing
                    active={Boolean(detail.videoCountdown)}
                    percent={detail.videoCountdown?.progressPercent ?? 100}
                    strokeColor="#06B6D4"
                    glowId="ml-video-arc-glow"
                    centerMain={detail.videoCountdown ? String(detail.videoCountdown.remainingDays) : '0'}
                    centerLabel="দিন বাকি"
                  />

                  <div className="space-y-0.5">
                    <p className="text-xs font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                      {detail.videoCountdown
                        ? detail.videoCountdown.hasStartDate
                          ? `দিন ${detail.videoCountdown.elapsedDays}/${detail.videoCountdown.totalDays}`
                          : `${detail.videoCountdown.remainingDays} দিন বাকি`
                        : 'ফ্রি প্ল্যান (নিষ্ক্রিয়)'}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {detail.videoCountdown
                        ? `${detail.videoCountdown.startDateLabel ?? 'শুরু'} — ${detail.videoCountdown.expiryDateLabel}`
                        : 'চালু করলে ৩০ দিন ভিডিও PRO'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 w-full pt-1">
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantOneMonthVideoPro(detail.u)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      +১ মাস
                    </button>
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantTwoMonthsVideoPro(detail.u)}
                      title="২ মাসের (৬০ দিন) ভিডিও প্রো দিন"
                      className="h-8 px-2 rounded-lg border border-cyan-300 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 dark:text-cyan-300 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      +২ মাস
                    </button>
                    <button
                      type="button"
                      disabled={detail.isRowBusy}
                      onClick={() => onGrantSixMonthsVideoPro(detail.u)}
                      title="৬ মাসের (১৮০ দিন) ভিডিও প্রো দিন"
                      className="h-8 px-2 rounded-lg border border-cyan-300 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 dark:text-cyan-300 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      +৬ মাস
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Counter Chips */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    রিসোর্স কাউন্টার (লাইভ ব্যবহার)
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    আজ: {detail.summary.todayTotal} টি
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {detail.counterChips.map((chip) => {
                    const Icon = chip.icon;
                    return (
                      <div
                        key={chip.id}
                        className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                          chip.hit
                            ? 'border-rose-300 bg-rose-50 dark:border-rose-500/50 dark:bg-rose-950/35'
                            : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              chip.hit ? 'text-rose-600 dark:text-rose-400' : chip.tint
                            }`}
                            aria-hidden="true"
                          />
                          {chip.label}
                        </span>
                        <span
                          className={`font-mono text-xs font-extrabold tabular-nums shrink-0 ${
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
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: অ্যাডমিন কমান্ড ও ডেঞ্জার জোন */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1622] shadow-xs dark:shadow-none overflow-hidden flex flex-col transition-colors">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800/90 flex items-center gap-2 bg-slate-50 dark:bg-slate-900/60">
            <ShieldAlert className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
              অ্যাডমিন কমান্ড ও ডেঞ্জার জোন
            </h3>
          </div>

          {!detail ? (
            <div className="py-16 px-4 text-center text-xs text-slate-500">
              একজন ইউজার নির্বাচন করে কমান্ড ব্যবহার করুন।
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {/* Toggle Switches */}
              <div className="space-y-2.5">
                {/* PRO Subscription Switch */}
                <div
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    detail.isPro
                      ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-950/25'
                      : 'border-rose-200 bg-rose-50/60 dark:border-rose-500/35 dark:bg-rose-950/20'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">PRO সাবস্ক্রিপশন</p>
                    <p
                      className={`text-[10.5px] font-bold mt-0.5 ${
                        detail.isPro
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {detail.isPro ? `চালু (${detail.days} দিন বাকি)` : 'বন্ধ'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={detail.isPro}
                    aria-label="PRO সাবস্ক্রিপশন চালু বা বন্ধ করুন"
                    disabled={detail.isRowBusy}
                    onClick={() => onTogglePro(detail.u)}
                    className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      detail.isPro
                        ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                        : 'bg-rose-500 dark:bg-rose-600/80'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                        detail.isPro ? 'translate-x-[26px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>

                {/* Video PRO Subscription Switch */}
                <div
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    detail.isVideoPro
                      ? 'border-cyan-300 bg-cyan-50/70 dark:border-cyan-500/40 dark:bg-cyan-950/25'
                      : 'border-rose-200 bg-rose-50/60 dark:border-rose-500/35 dark:bg-rose-950/20'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">ভিডিও সাবস্ক্রিপশন</p>
                    <p
                      className={`text-[10.5px] font-bold mt-0.5 ${
                        detail.isVideoPro
                          ? 'text-cyan-700 dark:text-cyan-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {detail.isVideoPro ? `চালু (${detail.videoDays} দিন বাকি)` : 'বন্ধ'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={detail.isVideoPro}
                    aria-label="ভিডিও সাবস্ক্রিপশন চালু বা বন্ধ করুন"
                    disabled={detail.isRowBusy}
                    onClick={() => onToggleVideoPro(detail.u)}
                    className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      detail.isVideoPro
                        ? 'bg-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.5)]'
                        : 'bg-rose-500 dark:bg-rose-600/80'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                        detail.isVideoPro ? 'translate-x-[26px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Utility Commands */}
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800/80">
                <button
                  type="button"
                  disabled={detail.isRowBusy}
                  onClick={() => onResetQuota(detail.u)}
                  className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  রিসোর্স লিমিট রিসেট
                </button>
                <button
                  type="button"
                  disabled={detail.isRowBusy}
                  onClick={() => onRequestClearHistory(detail.u)}
                  className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Eraser className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  অ্যাক্টিভিটি হিস্ট্রি মুছুন
                </button>
              </div>

              {/* Danger Zone */}
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-500/50 dark:bg-rose-950/30 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-mono font-bold text-rose-600 dark:text-rose-400">
                      Danger Zone
                    </p>
                    <p className="text-xs font-bold text-rose-900 dark:text-rose-200 leading-snug mt-0.5">
                      ইউজার অ্যাকাউন্ট ডিলিট করুন
                    </p>
                    <p className="text-[10.5px] text-rose-700/85 dark:text-rose-300/80 leading-relaxed mt-0.5">
                      সব সাবস্ক্রিপশন ও হিস্টরি স্থায়ীভাবে মুছে যাবে।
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
                  className="w-full inline-flex items-center justify-center h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  ইউজার ডিলিট করুন
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
