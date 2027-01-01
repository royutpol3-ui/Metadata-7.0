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

const STRICT_YMD_RE = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const STRICT_YM_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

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
  const validDate = STRICT_YMD_RE.test(params.dailyUsageDate || '');
  const shouldResetDay = !validDate || params.todayDhaka > params.dailyUsageDate;
  const effectiveUsed = shouldResetDay ? 0 : Math.max(0, params.currentScopeCount);
  const allowed = effectiveUsed + Math.max(0, params.inFlightCount) < Math.max(0, params.scopeLimit);
  return { shouldResetDay, effectiveUsed, allowed };
}

export function evaluateMonthlyVideoAllowance(params: {
  currentMonthDhaka: string;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  lastVideoResetAtMs?: number;
  videoLimit: number;
  inFlightCount: number;
  nowMs?: number;
}): {
  shouldResetMonth: boolean;
  effectiveUsed: number;
  allowed: boolean;
} {
  const validMonth = STRICT_YM_RE.test(params.monthlyVideoMonth || '');
  const isNewMonth = validMonth && params.currentMonthDhaka > params.monthlyVideoMonth;
  const shouldResetMonth = !validMonth || isNewMonth;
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

export const DAILY_SCOPE_LABELS_BN: Record<DailyQuotaScope, string> = {
  metadata: 'মেটাডেটা ও CSV',
  prompt: 'ইমেজ টু প্রম্পট',
  tracker: 'Stock Tracker',
  trends: 'ট্রেন্ডিং নিস সিলেকশন',
  checker: 'রিজেকশন চেকার',
};

export function buildDailyLimitExhaustedMessage(
  scope: DailyQuotaScope,
  scopeLimit: number
): string {
  const labelBn = DAILY_SCOPE_LABELS_BN[scope];
  if (scopeLimit <= 0) {
    return `ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন! ফ্রি প্ল্যানে ${labelBn} সীমা ০ সেট করা আছে।`;
  }
  return `ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন! আজকের ${scopeLimit}টি ফ্রি ${labelBn} কাজ শেষ হয়ে গেছে।`;
}

export function checkClientDailyQuotaPreflight(params: {
  scope: DailyQuotaScope;
  isAdmin: boolean;
  metadataProActive: boolean;
  videoProActive: boolean;
  usingUserKey: boolean;
  limits: FreeQuotaSettingsShape;
  todayDhaka: string;
  dailyUsageDate: string;
  currentScopeCount: number;
}): { allowed: boolean; message: string | null } {
  const access = canUserAccessQuotaKind({
    quotaKind: params.scope,
    isAdmin: params.isAdmin,
    metadataProActive: params.metadataProActive,
    videoProActive: params.videoProActive,
    usingUserKey: params.usingUserKey,
    limits: params.limits,
  });
  if (!access.featureEnabled || access.canBypassLimits) {
    return { allowed: true, message: null };
  }
  const scopeLimit = getLiveDailyScopeLimit(params.limits, params.scope);
  const allowance = evaluateDailyQuotaAllowance({
    todayDhaka: params.todayDhaka,
    dailyUsageDate: params.dailyUsageDate,
    currentScopeCount: params.currentScopeCount,
    scopeLimit,
    inFlightCount: 0,
  });
  if (allowance.allowed) {
    return { allowed: true, message: null };
  }
  return {
    allowed: false,
    message: buildDailyLimitExhaustedMessage(params.scope, scopeLimit),
  };
}

