import type { FreeQuotaSettingsShape } from './quotaSettings';

export type DailyQuotaScope = 'metadata' | 'prompt' | 'tracker' | 'trends' | 'checker';
export type QuotaKind = DailyQuotaScope | 'video';
export type ActivityToolKey =
  | 'metadata'
  | 'prompt'
  | 'seo'
  | 'tracker'
  | 'motion'
  | 'upscale'
  | 'trends'
  | 'calendar'
  | 'checker';

export const DAILY_SCOPE_FIELDS: Record<
  DailyQuotaScope,
  | 'dailyMetadataCount'
  | 'dailyPromptCount'
  | 'dailyTrackerCount'
  | 'dailyTrendsCount'
  | 'dailyCheckerCount'
> = {
  metadata: 'dailyMetadataCount',
  prompt: 'dailyPromptCount',
  tracker: 'dailyTrackerCount',
  trends: 'dailyTrendsCount',
  checker: 'dailyCheckerCount',
};

export const ACTIVITY_FIELD_KEYS: Record<ActivityToolKey, string> = {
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

export function getLiveDailyScopeLimit(
  limits: FreeQuotaSettingsShape,
  scope: DailyQuotaScope
): number {
  switch (scope) {
    case 'metadata':
      return limits.freeDailyMetadataLimit;
    case 'prompt':
      return limits.freeDailyPromptLimit;
    case 'tracker':
      return limits.freeDailyTrackerLimit;
    case 'trends':
      return limits.freeDailyTrendsLimit;
    case 'checker':
      return limits.freeDailyCheckerLimit;
  }
}

export function isFeatureEnabledForKind(
  limits: FreeQuotaSettingsShape,
  quotaKind: QuotaKind
): boolean {
  switch (quotaKind) {
    case 'metadata':
    case 'prompt':
      return limits.featureMetadataEnabled;
    case 'tracker':
      return limits.featureTrackerEnabled;
    case 'video':
      return limits.featureMotionEnabled;
    case 'trends':
      return limits.featureTrendsEnabled;
    case 'checker':
      return limits.featureCheckerEnabled;
  }
}

export function resolvePlanEntitlements(params: {
  plan: 'free' | 'pro';
  proExpiresAtMs: number | null;
  videoPlan: 'free' | 'pro';
  videoExpiresAtMs: number | null;
  nowMs: number;
}): {
  metadataProActive: boolean;
  videoProActive: boolean;
  hasAnyProActive: boolean;
} {
  const metadataProActive =
    params.plan === 'pro' &&
    params.proExpiresAtMs !== null &&
    params.proExpiresAtMs > params.nowMs;
  const videoProActive =
    params.videoPlan === 'pro' &&
    params.videoExpiresAtMs !== null &&
    params.videoExpiresAtMs > params.nowMs;
  return {
    metadataProActive,
    videoProActive,
    hasAnyProActive: metadataProActive || videoProActive,
  };
}

export function canUserAccessQuotaKind(params: {
  quotaKind: QuotaKind;
  isAdmin: boolean;
  metadataProActive: boolean;
  videoProActive: boolean;
  usingUserKey: boolean;
  limits: FreeQuotaSettingsShape;
}): {
  featureEnabled: boolean;
  isEntitledPro: boolean;
  canBypassLimits: boolean;
} {
  if (params.isAdmin) {
    return { featureEnabled: true, isEntitledPro: true, canBypassLimits: true };
  }
  const featureEnabled = isFeatureEnabledForKind(params.limits, params.quotaKind);
  const isEntitledPro =
    params.quotaKind === 'video'
      ? params.videoProActive
      : params.metadataProActive || params.videoProActive;
  const byokAllowed =
    params.quotaKind !== 'video' &&
    params.usingUserKey &&
    params.limits.allowOwnKeyBypassLimits;
  return {
    featureEnabled,
    isEntitledPro,
    canBypassLimits: isEntitledPro || byokAllowed,
  };
}

export function evaluateDailyQuotaAllowance(params: {
  todayDhaka: string;
  dailyUsageDate: string;
  currentScopeCount: number;
  scopeLimit: number;
  inFlightCount: number;
}): {
  shouldResetDay: boolean;
  effectiveUsed: number;
  allowed: boolean;
} {
  const shouldResetDay = !params.dailyUsageDate || params.todayDhaka > params.dailyUsageDate;
  const effectiveUsed = shouldResetDay ? 0 : Math.max(0, params.currentScopeCount);
  const allowed = effectiveUsed + Math.max(0, params.inFlightCount) < Math.max(0, params.scopeLimit);
  return { shouldResetDay, effectiveUsed, allowed };
}

export function evaluateMonthlyVideoAllowance(params: {
  currentMonthDhaka: string;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  lastVideoResetAtMs: number;
  videoLimit: number;
  inFlightCount: number;
  nowMs: number;
}): {
  shouldResetMonth: boolean;
  effectiveUsed: number;
  allowed: boolean;
} {
  const isMissingMonth = !params.monthlyVideoMonth;
  const isNewMonth = params.currentMonthDhaka > params.monthlyVideoMonth;
  const minResetGapMs = 27 * 24 * 60 * 60 * 1000;
  const shouldResetMonth =
    isMissingMonth ||
    (isNewMonth &&
      (params.monthlyVideoCount === 0 ||
        params.lastVideoResetAtMs === 0 ||
        params.nowMs >= params.lastVideoResetAtMs + minResetGapMs));
  const effectiveUsed = shouldResetMonth ? 0 : Math.max(0, params.monthlyVideoCount);
  const allowed = effectiveUsed + Math.max(0, params.inFlightCount) < Math.max(0, params.videoLimit);
  return { shouldResetMonth, effectiveUsed, allowed };
}

export function computeTodayActivityTotal(params: {
  activityDate?: string;
  todayDhaka: string;
  dailyUsageDate?: string;
  dailyUsageCount?: number;
  activities: Partial<Record<ActivityToolKey, number>>;
}): number {
  const sumActivity =
    params.activityDate === params.todayDhaka
      ? Object.values(params.activities).reduce<number>((sum, val) => sum + Math.max(0, Number(val) || 0), 0)
      : 0;
  const dailyFallback =
    params.dailyUsageDate === params.todayDhaka ? Math.max(0, Number(params.dailyUsageCount) || 0) : 0;
  return Math.max(sumActivity, dailyFallback);
}
