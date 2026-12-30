import type { ActivityToolKey } from './quotaTracking';

export const ACTIVITY_TOOL_KEYS: readonly ActivityToolKey[] = [
  'metadata',
  'prompt',
  'seo',
  'tracker',
  'motion',
  'upscale',
  'trends',
  'calendar',
  'checker',
] as const;

export const ACTIVITY_FIELD_BY_TOOL: Record<
  ActivityToolKey,
  | 'activityMetadataToday'
  | 'activityPromptToday'
  | 'activitySeoToday'
  | 'activityTrackerToday'
  | 'activityMotionToday'
  | 'activityUpscaleToday'
  | 'activityTrendsToday'
  | 'activityCalendarToday'
  | 'activityCheckerToday'
> = {
  metadata: 'activityMetadataToday',
  prompt: 'activityPromptToday',
  seo: 'activitySeoToday',
  tracker: 'activityTrackerToday',
  motion: 'activityMotionToday',
  upscale: 'activityUpscaleToday',
  trends: 'activityTrendsToday',
  calendar: 'activityCalendarToday',
  checker: 'activityCheckerToday',
};

export interface ActivityProfileLike {
  uid?: unknown;
  email?: unknown;
  displayName?: unknown;
  plan?: unknown;
  proExpiresAt?: unknown;
  videoPlan?: unknown;
  videoExpiresAt?: unknown;
  dailyUsageDate?: unknown;
  dailyUsageCount?: unknown;
  dailyMetadataCount?: unknown;
  dailyPromptCount?: unknown;
  dailyTrackerCount?: unknown;
  dailyTrendsCount?: unknown;
  dailyCheckerCount?: unknown;
  lastUsageResetAt?: unknown;
  monthlyVideoMonth?: unknown;
  monthlyVideoCount?: unknown;
  totalJobsCompleted?: unknown;
  lastPassKeyCode?: unknown;
  activityDate?: unknown;
  lastToolUsed?: unknown;
  lastToolUsedAt?: unknown;
  activityMetadataToday?: unknown;
  activityPromptToday?: unknown;
  activitySeoToday?: unknown;
  activityTrackerToday?: unknown;
  activityMotionToday?: unknown;
  activityUpscaleToday?: unknown;
  activityTrendsToday?: unknown;
  activityCalendarToday?: unknown;
  activityCheckerToday?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function toEpochMillisSafe(ts: unknown): number | null {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number') {
    return Number.isFinite(ts) && ts > 0 ? ts : null;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = obj.toMillis();
        return Number.isFinite(ms) && ms > 0 ? ms : null;
      } catch {
        return null;
      }
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanoMs = typeof obj.nanoseconds === 'number' ? Math.floor(obj.nanoseconds / 1_000_000) : 0;
      const ms = obj.seconds * 1000 + nanoMs;
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
  }
  return null;
}

function toNonNegInt(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export interface EffectiveUserActivitySummary {
  metadata: number;
  prompt: number;
  seo: number;
  tracker: number;
  motion: number;
  upscale: number;
  trends: number;
  calendar: number;
  checker: number;
  todayTotal: number;
  lifetimeTotal: number;
  isActiveToday: boolean;
  latestActivityMs: number;
  lastToolUsedMs: number | null;
}

export function computeEffectiveUserActivitySummary(
  profile: ActivityProfileLike | null | undefined,
  todayDhaka: string
): EffectiveUserActivitySummary {
  if (!profile) {
    return {
      metadata: 0,
      prompt: 0,
      seo: 0,
      tracker: 0,
      motion: 0,
      upscale: 0,
      trends: 0,
      calendar: 0,
      checker: 0,
      todayTotal: 0,
      lifetimeTotal: 0,
      isActiveToday: false,
      latestActivityMs: 0,
      lastToolUsedMs: null,
    };
  }

  const hasActivityToday = profile.activityDate === todayDhaka;
  const hasDailyToday = profile.dailyUsageDate === todayDhaka;

  const actOf = (tool: ActivityToolKey): number =>
    hasActivityToday ? toNonNegInt(profile[ACTIVITY_FIELD_BY_TOOL[tool]]) : 0;

  const metadata = Math.max(actOf('metadata'), hasDailyToday ? toNonNegInt(profile.dailyMetadataCount) : 0);
  const prompt = Math.max(actOf('prompt'), hasDailyToday ? toNonNegInt(profile.dailyPromptCount) : 0);
  const tracker = Math.max(actOf('tracker'), hasDailyToday ? toNonNegInt(profile.dailyTrackerCount) : 0);
  const trends = Math.max(actOf('trends'), hasDailyToday ? toNonNegInt(profile.dailyTrendsCount) : 0);
  const checker = Math.max(actOf('checker'), hasDailyToday ? toNonNegInt(profile.dailyCheckerCount) : 0);
  const seo = actOf('seo');
  const motion = actOf('motion');
  const upscale = actOf('upscale');
  const calendar = actOf('calendar');

  const sumAllTools =
    metadata + prompt + seo + tracker + motion + upscale + trends + calendar + checker;
  const dailyTotalFallback = hasDailyToday ? toNonNegInt(profile.dailyUsageCount) : 0;
  const todayTotal = Math.max(sumAllTools, dailyTotalFallback);
  const rawTotalJobs = toNonNegInt(profile.totalJobsCompleted);
  const lifetimeTotal = Math.max(rawTotalJobs, todayTotal);

  const lastToolUsedMs = toEpochMillisSafe(profile.lastToolUsedAt);
  const updatedMs = toEpochMillisSafe(profile.updatedAt);
  const createdMs = toEpochMillisSafe(profile.createdAt);
  const latestActivityMs = Math.max(lastToolUsedMs ?? 0, updatedMs ?? 0, createdMs ?? 0);

  const isActiveToday =
    todayTotal > 0 ||
    (hasActivityToday && typeof profile.lastToolUsed === 'string' && profile.lastToolUsed.length > 0);

  return {
    metadata,
    prompt,
    seo,
    tracker,
    motion,
    upscale,
    trends,
    calendar,
    checker,
    todayTotal,
    lifetimeTotal,
    isActiveToday,
    latestActivityMs,
    lastToolUsedMs,
  };
}

export type LegacyRepairField =
  | 'displayName'
  | 'plan'
  | 'proExpiresAt'
  | 'dailyUsageDate'
  | 'dailyUsageCount'
  | 'lastUsageResetAt'
  | 'totalJobsCompleted'
  | 'lastPassKeyCode'
  | 'createdAt'
  | 'updatedAt';

export function detectLegacyProfileRepairNeeds(
  data: ActivityProfileLike | null | undefined
): LegacyRepairField[] {
  if (!data) return [];
  const missing: LegacyRepairField[] = [];
  if (typeof data.displayName !== 'string') missing.push('displayName');
  if (data.plan !== 'free' && data.plan !== 'pro') missing.push('plan');
  if (!('proExpiresAt' in data)) missing.push('proExpiresAt');
  if (
    typeof data.dailyUsageDate !== 'string' ||
    !/^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(data.dailyUsageDate)
  ) {
    missing.push('dailyUsageDate');
  }
  if (
    typeof data.dailyUsageCount !== 'number' ||
    !Number.isInteger(data.dailyUsageCount) ||
    data.dailyUsageCount < 0
  ) {
    missing.push('dailyUsageCount');
  }
  if (toEpochMillisSafe(data.lastUsageResetAt) === null) {
    missing.push('lastUsageResetAt');
  }
  if (
    typeof data.totalJobsCompleted !== 'number' ||
    !Number.isInteger(data.totalJobsCompleted) ||
    data.totalJobsCompleted < 0
  ) {
    missing.push('totalJobsCompleted');
  }
  if (!('lastPassKeyCode' in data)) missing.push('lastPassKeyCode');
  if (toEpochMillisSafe(data.createdAt) === null) missing.push('createdAt');
  if (toEpochMillisSafe(data.updatedAt) === null) missing.push('updatedAt');
  return missing;
}

export function sortAdminUsersList<T extends ActivityProfileLike & { displayName?: string; totalJobsCompleted?: number }>(
  users: readonly T[],
  mode: 'recent' | 'jobs' | 'name',
  todayDhaka: string
): T[] {
  return [...users].sort((a, b) => {
    if (mode === 'jobs') {
      const aj = computeEffectiveUserActivitySummary(a, todayDhaka).lifetimeTotal;
      const bj = computeEffectiveUserActivitySummary(b, todayDhaka).lifetimeTotal;
      if (bj !== aj) return bj - aj;
    }
    if (mode === 'name') {
      return String(a.displayName ?? '').localeCompare(String(b.displayName ?? ''));
    }
    const aMs = computeEffectiveUserActivitySummary(a, todayDhaka).latestActivityMs;
    const bMs = computeEffectiveUserActivitySummary(b, todayDhaka).latestActivityMs;
    if (bMs !== aMs) return bMs - aMs;
    return String(a.displayName ?? '').localeCompare(String(b.displayName ?? ''));
  });
}
