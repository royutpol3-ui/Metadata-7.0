export const FREE_QUOTA_MIN = 0;
export const FREE_QUOTA_MAX = 1000;

export interface FreeQuotaSettingsShape {
  freeDailyMetadataLimit: number;
  freeDailyPromptLimit: number;
  freeDailyTrackerLimit: number;
  freeDailyTrendsLimit: number;
  freeDailyCheckerLimit: number;
  freeMonthlyVideoLimit: number;
  featureMetadataEnabled: boolean;
  featureSeoEnabled: boolean;
  featureTrackerEnabled: boolean;
  featureMotionEnabled: boolean;
  featureUpscaleEnabled: boolean;
  featureTrendsEnabled: boolean;
  featureCalendarEnabled: boolean;
  featureCheckerEnabled: boolean;
  /**
   * Strict control switch: when false (default), free users CANNOT bypass
   * daily/monthly limits or module locks by entering their own Gemini API key.
   */
  allowOwnKeyBypassLimits: boolean;
}

export const DEFAULT_FREE_QUOTA_SETTINGS: FreeQuotaSettingsShape = {
  freeDailyMetadataLimit: 5,
  freeDailyPromptLimit: 5,
  freeDailyTrackerLimit: 5,
  freeDailyTrendsLimit: 5,
  freeDailyCheckerLimit: 5,
  freeMonthlyVideoLimit: 3,
  featureMetadataEnabled: true,
  featureSeoEnabled: true,
  featureTrackerEnabled: true,
  featureMotionEnabled: true,
  featureUpscaleEnabled: true,
  featureTrendsEnabled: true,
  featureCalendarEnabled: true,
  featureCheckerEnabled: true,
  allowOwnKeyBypassLimits: false,
};

export function clampQuotaLimit(value: unknown, fallback: number): number {
  if (value === '' || value === null || value === undefined) {
    return fallback;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.max(FREE_QUOTA_MIN, Math.min(FREE_QUOTA_MAX, Math.round(n)));
}

export function normalizeFeatureFlag(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

export function normalizeFreeQuotaSettings<T extends FreeQuotaSettingsShape>(
  raw: Partial<T> | null | undefined,
  defaults: T = DEFAULT_FREE_QUOTA_SETTINGS as T
): T {
  const src: Partial<T> = raw ?? {};
  return {
    ...defaults,
    ...src,
    freeDailyMetadataLimit: clampQuotaLimit(
      src.freeDailyMetadataLimit,
      defaults.freeDailyMetadataLimit
    ),
    freeDailyPromptLimit: clampQuotaLimit(
      src.freeDailyPromptLimit,
      defaults.freeDailyPromptLimit
    ),
    freeDailyTrackerLimit: clampQuotaLimit(
      src.freeDailyTrackerLimit,
      defaults.freeDailyTrackerLimit
    ),
    freeDailyTrendsLimit: clampQuotaLimit(
      src.freeDailyTrendsLimit,
      defaults.freeDailyTrendsLimit
    ),
    freeDailyCheckerLimit: clampQuotaLimit(
      src.freeDailyCheckerLimit,
      defaults.freeDailyCheckerLimit
    ),
    freeMonthlyVideoLimit: clampQuotaLimit(
      src.freeMonthlyVideoLimit,
      defaults.freeMonthlyVideoLimit
    ),
    featureMetadataEnabled: normalizeFeatureFlag(
      src.featureMetadataEnabled,
      defaults.featureMetadataEnabled
    ),
    featureSeoEnabled: normalizeFeatureFlag(
      src.featureSeoEnabled,
      defaults.featureSeoEnabled
    ),
    featureTrackerEnabled: normalizeFeatureFlag(
      src.featureTrackerEnabled,
      defaults.featureTrackerEnabled
    ),
    featureMotionEnabled: normalizeFeatureFlag(
      src.featureMotionEnabled,
      defaults.featureMotionEnabled
    ),
    featureUpscaleEnabled: normalizeFeatureFlag(
      src.featureUpscaleEnabled,
      defaults.featureUpscaleEnabled
    ),
    featureTrendsEnabled: normalizeFeatureFlag(
      src.featureTrendsEnabled,
      defaults.featureTrendsEnabled
    ),
    featureCalendarEnabled: normalizeFeatureFlag(
      src.featureCalendarEnabled,
      defaults.featureCalendarEnabled
    ),
    featureCheckerEnabled: normalizeFeatureFlag(
      src.featureCheckerEnabled,
      defaults.featureCheckerEnabled
    ),
    allowOwnKeyBypassLimits: normalizeFeatureFlag(
      src.allowOwnKeyBypassLimits,
      defaults.allowOwnKeyBypassLimits
    ),
  };
}
