export const FREE_QUOTA_MIN = 0;
export const FREE_QUOTA_MAX = 1000;

export interface FreeQuotaSettingsShape {
  freeDailyMetadataLimit: number;
  freeDailyPromptLimit: number;
  freeDailyTrackerLimit: number;
  freeDailyTrendsLimit: number;
  freeMonthlyVideoLimit: number;
}

export const DEFAULT_FREE_QUOTA_SETTINGS: FreeQuotaSettingsShape = {
  freeDailyMetadataLimit: 5,
  freeDailyPromptLimit: 5,
  freeDailyTrackerLimit: 5,
  freeDailyTrendsLimit: 5,
  freeMonthlyVideoLimit: 3,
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
    freeMonthlyVideoLimit: clampQuotaLimit(
      src.freeMonthlyVideoLimit,
      defaults.freeMonthlyVideoLimit
    ),
  };
}
