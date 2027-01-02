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
  lastVideoPassKeyCode?: unknown;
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
  | 'lastVideoPassKeyCode'
  | 'monthlyVideoMonth'
  | 'activityDate'
  | 'createdAt'
  | 'updatedAt';

export function detectLegacyProfileRepairNeeds(
  data: ActivityProfileLike | null | undefined
): LegacyRepairField[] {
  if (!data) return [];
  const missing: LegacyRepairField[] = [];
  if (typeof data.displayName !== 'string' || data.displayName.length > 120) {
    missing.push('displayName');
  }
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
  if (
    !('lastPassKeyCode' in data) ||
    (data.lastPassKeyCode !== null &&
      data.lastPassKeyCode !== undefined &&
      (typeof data.lastPassKeyCode !== 'string' ||
        data.lastPassKeyCode.length < 6 ||
        data.lastPassKeyCode.length > 32 ||
        !/^[A-Z0-9-]+$/.test(data.lastPassKeyCode)))
  ) {
    missing.push('lastPassKeyCode');
  }
  if (
    'lastVideoPassKeyCode' in data &&
    data.lastVideoPassKeyCode !== undefined &&
    data.lastVideoPassKeyCode !== null &&
    (typeof data.lastVideoPassKeyCode !== 'string' ||
      data.lastVideoPassKeyCode.length < 6 ||
      data.lastVideoPassKeyCode.length > 32 ||
      !/^[A-Z0-9-]+$/.test(data.lastVideoPassKeyCode))
  ) {
    missing.push('lastVideoPassKeyCode');
  }
  if (
    'monthlyVideoMonth' in data &&
    data.monthlyVideoMonth !== undefined &&
    (typeof data.monthlyVideoMonth !== 'string' ||
      !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(data.monthlyVideoMonth))
  ) {
    missing.push('monthlyVideoMonth');
  }
  if (
    'activityDate' in data &&
    data.activityDate !== undefined &&
    (typeof data.activityDate !== 'string' ||
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.activityDate))
  ) {
    missing.push('activityDate');
  }
  if (toEpochMillisSafe(data.createdAt) === null) missing.push('createdAt');
  if (toEpochMillisSafe(data.updatedAt) === null) missing.push('updatedAt');
  return missing;
}

const CLIENT_ALLOWED_USER_KEYS = new Set<string>([
  'uid',
  'email',
  'displayName',
  'plan',
  'proExpiresAt',
  'proStartedAt',
  'videoPlan',
  'videoExpiresAt',
  'videoStartedAt',
  'lastVideoPassKeyCode',
  'dailyUsageDate',
  'dailyUsageCount',
  'dailyMetadataCount',
  'dailyPromptCount',
  'dailyTrackerCount',
  'dailyTrendsCount',
  'dailyCheckerCount',
  'lastUsageResetAt',
  'monthlyVideoMonth',
  'monthlyVideoCount',
  'lastVideoResetAt',
  'totalJobsCompleted',
  'lastPassKeyCode',
  'activityDate',
  'lastToolUsed',
  'lastToolUsedAt',
  'activityMetadataToday',
  'activityPromptToday',
  'activitySeoToday',
  'activityTrackerToday',
  'activityMotionToday',
  'activityUpscaleToday',
  'activityTrendsToday',
  'activityCalendarToday',
  'activityCheckerToday',
  'createdAt',
  'updatedAt',
]);

const CLIENT_OPTIONAL_QUOTA_COUNTS = [
  'dailyMetadataCount',
  'dailyPromptCount',
  'dailyTrackerCount',
  'dailyTrendsCount',
  'dailyCheckerCount',
  'monthlyVideoCount',
] as const;

const CLIENT_OPTIONAL_TIMESTAMPS = [
  'proStartedAt',
  'videoExpiresAt',
  'videoStartedAt',
  'lastVideoResetAt',
  'lastToolUsedAt',
] as const;

const CLIENT_ACTIVITY_COUNT_FIELDS = Object.values(ACTIVITY_FIELD_BY_TOOL);

export interface ClientProfileRepairSpec {
  needsRepair: boolean;
  setFields: Record<string, 'uid' | 'email' | 'displayName' | 'plan' | 'videoPlan' | 'dailyUsageDate' | 'monthlyVideoMonth' | 'activityDate' | 'lastToolUsed' | 'null' | 'zero' | 'ceil' | 'serverTimestamp'>;
  numericRepairs: Record<string, number>;
  unknownKeys: string[];
}

function isValidClientIntInRange(val: unknown, maxVal: number): boolean {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= maxVal;
}

function computeClientRepairedInt(val: unknown, maxVal: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= maxVal) {
    return Math.min(maxVal, Math.ceil(val));
  }
  return 0;
}

export function detectClientProfileRepairSpec(
  rawData: Record<string, unknown> | null | undefined,
  expectedUid?: string
): ClientProfileRepairSpec {
  const setFields: ClientProfileRepairSpec['setFields'] = {};
  const numericRepairs: Record<string, number> = {};
  const unknownKeys: string[] = [];

  if (!rawData || typeof rawData !== 'object') {
    return { needsRepair: false, setFields, numericRepairs, unknownKeys };
  }

  for (const k of Object.keys(rawData)) {
    if (!CLIENT_ALLOWED_USER_KEYS.has(k)) {
      unknownKeys.push(k);
    }
  }

  const uidVal = rawData.uid;
  if (
    typeof uidVal !== 'string' ||
    uidVal.length < 1 ||
    uidVal.length > 128 ||
    !/^[a-zA-Z0-9_-]+$/.test(uidVal)
  ) {
    if (expectedUid && /^[a-zA-Z0-9_-]{1,128}$/.test(expectedUid)) {
      setFields.uid = 'uid';
    }
  }

  const emailVal = rawData.email;
  if (typeof emailVal !== 'string' || emailVal.length < 3 || emailVal.length > 200) {
    setFields.email = 'email';
  }

  if (typeof rawData.displayName !== 'string' || rawData.displayName.length > 120) {
    setFields.displayName = 'displayName';
  }

  if (rawData.plan !== 'free' && rawData.plan !== 'pro') {
    setFields.plan = 'plan';
  }

  if (!('proExpiresAt' in rawData) || (rawData.proExpiresAt !== null && toEpochMillisSafe(rawData.proExpiresAt) === null)) {
    setFields.proExpiresAt = 'null';
  }

  if ('videoPlan' in rawData && rawData.videoPlan !== 'free' && rawData.videoPlan !== 'pro') {
    setFields.videoPlan = 'videoPlan';
  }

  for (const tsField of CLIENT_OPTIONAL_TIMESTAMPS) {
    if (tsField in rawData && rawData[tsField] !== null && toEpochMillisSafe(rawData[tsField]) === null) {
      setFields[tsField] = 'null';
    }
  }

  if (
    typeof rawData.dailyUsageDate !== 'string' ||
    !/^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(rawData.dailyUsageDate)
  ) {
    setFields.dailyUsageDate = 'dailyUsageDate';
  }

  if (!isValidClientIntInRange(rawData.dailyUsageCount, 10000)) {
    setFields.dailyUsageCount = 'ceil';
    numericRepairs.dailyUsageCount = computeClientRepairedInt(rawData.dailyUsageCount, 10000);
  }

  for (const countField of CLIENT_OPTIONAL_QUOTA_COUNTS) {
    if (countField in rawData && !isValidClientIntInRange(rawData[countField], 10000)) {
      setFields[countField] = 'ceil';
      numericRepairs[countField] = computeClientRepairedInt(rawData[countField], 10000);
    }
  }

  if (toEpochMillisSafe(rawData.lastUsageResetAt) === null) {
    setFields.lastUsageResetAt = 'serverTimestamp';
  }

  if (!isValidClientIntInRange(rawData.totalJobsCompleted, 1000000)) {
    setFields.totalJobsCompleted = 'ceil';
    numericRepairs.totalJobsCompleted = computeClientRepairedInt(rawData.totalJobsCompleted, 1000000);
  }

  if (
    !('lastPassKeyCode' in rawData) ||
    (rawData.lastPassKeyCode !== null &&
      (typeof rawData.lastPassKeyCode !== 'string' ||
        rawData.lastPassKeyCode.length < 6 ||
        rawData.lastPassKeyCode.length > 32 ||
        !/^[A-Z0-9-]+$/.test(rawData.lastPassKeyCode)))
  ) {
    setFields.lastPassKeyCode = 'null';
  }

  if (
    'lastVideoPassKeyCode' in rawData &&
    rawData.lastVideoPassKeyCode !== null &&
    (typeof rawData.lastVideoPassKeyCode !== 'string' ||
      rawData.lastVideoPassKeyCode.length < 6 ||
      rawData.lastVideoPassKeyCode.length > 32 ||
      !/^[A-Z0-9-]+$/.test(rawData.lastVideoPassKeyCode))
  ) {
    setFields.lastVideoPassKeyCode = 'null';
  }

  if (
    'monthlyVideoMonth' in rawData &&
    (typeof rawData.monthlyVideoMonth !== 'string' ||
      !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(rawData.monthlyVideoMonth))
  ) {
    setFields.monthlyVideoMonth = 'monthlyVideoMonth';
  }

  if (
    'activityDate' in rawData &&
    (typeof rawData.activityDate !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawData.activityDate))
  ) {
    setFields.activityDate = 'activityDate';
  }

  if (
    'lastToolUsed' in rawData &&
    (typeof rawData.lastToolUsed !== 'string' || !ACTIVITY_TOOL_KEYS.includes(rawData.lastToolUsed as ActivityToolKey))
  ) {
    setFields.lastToolUsed = 'lastToolUsed';
  }

  for (const actField of CLIENT_ACTIVITY_COUNT_FIELDS) {
    if (actField in rawData && !isValidClientIntInRange(rawData[actField], 100000)) {
      setFields[actField] = 'ceil';
      numericRepairs[actField] = computeClientRepairedInt(rawData[actField], 100000);
    }
  }

  if (toEpochMillisSafe(rawData.createdAt) === null) {
    setFields.createdAt = 'serverTimestamp';
  }

  const needsRepair = Object.keys(setFields).length > 0 || unknownKeys.length > 0;
  return { needsRepair, setFields, numericRepairs, unknownKeys };
}

export function sortAdminUsersList<T extends ActivityProfileLike & { displayName?: string; totalJobsCompleted?: number }>(
  users: readonly T[],
  mode: 'recent' | 'newest' | 'jobs' | 'name',
  todayDhaka: string
): T[] {
  return [...users].sort((a, b) => {
    if (mode === 'newest') {
      const aCreated = toEpochMillisSafe(a.createdAt) ?? toEpochMillisSafe(a.updatedAt) ?? 0;
      const bCreated = toEpochMillisSafe(b.createdAt) ?? toEpochMillisSafe(b.updatedAt) ?? 0;
      if (bCreated !== aCreated) return bCreated - aCreated;
      return String(a.displayName ?? '').localeCompare(String(b.displayName ?? ''));
    }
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

function pickFresherAdminUserRecord<T extends ActivityProfileLike>(
  existing: T,
  candidate: T,
  todayDhaka: string
): T {
  const existingSum = computeEffectiveUserActivitySummary(existing, todayDhaka);
  const candidateSum = computeEffectiveUserActivitySummary(candidate, todayDhaka);

  if (candidateSum.latestActivityMs !== existingSum.latestActivityMs) {
    return candidateSum.latestActivityMs > existingSum.latestActivityMs ? candidate : existing;
  }
  if (candidateSum.lifetimeTotal !== existingSum.lifetimeTotal) {
    return candidateSum.lifetimeTotal > existingSum.lifetimeTotal ? candidate : existing;
  }
  if (candidateSum.todayTotal !== existingSum.todayTotal) {
    return candidateSum.todayTotal > existingSum.todayTotal ? candidate : existing;
  }
  const candUpdated = toEpochMillisSafe(candidate.updatedAt) ?? 0;
  const existUpdated = toEpochMillisSafe(existing.updatedAt) ?? 0;
  return candUpdated >= existUpdated ? candidate : existing;
}

export function normalizeAdminUserDoc<T extends Record<string, unknown>>(
  docId: string,
  raw: T
): T & { uid: string; email: string; displayName: string } {
  const rawUid = typeof raw.uid === 'string' ? raw.uid.trim() : '';
  const uid = rawUid || String(docId || '').trim();
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const rawName = typeof raw.displayName === 'string' ? raw.displayName.trim() : '';
  const fallbackName = email.includes('@') ? email.split('@')[0] : email || 'Unnamed User';
  return {
    ...raw,
    uid,
    email,
    displayName: rawName || fallbackName,
  };
}

export function mergeAdminUserSnapshots<T extends ActivityProfileLike & { uid?: string }>(
  lists: readonly (readonly T[])[],
  todayDhaka: string
): T[] {
  const byUid = new Map<string, T>();
  for (const list of lists) {
    for (const user of list) {
      const uid = typeof user.uid === 'string' ? user.uid : '';
      if (!uid) continue;
      const prev = byUid.get(uid);
      if (!prev) {
        byUid.set(uid, user);
      } else {
        byUid.set(uid, pickFresherAdminUserRecord(prev, user, todayDhaka));
      }
    }
  }
  return Array.from(byUid.values());
}

export interface LiveActivityFeedItem {
  uid: string;
  displayName: string;
  email: string;
  tool: ActivityToolKey | null;
  lastActivityMs: number;
  todayTotal: number;
  lifetimeTotal: number;
  isJustNow: boolean;
}

export function buildLiveActivityFeedItems<
  T extends ActivityProfileLike & {
    uid?: string;
    displayName?: string;
    email?: string;
  }
>(
  users: readonly T[],
  todayDhaka: string,
  nowMs: number,
  maxItems = 8
): LiveActivityFeedItem[] {
  const items: LiveActivityFeedItem[] = [];
  for (const u of users) {
    const uid = typeof u.uid === 'string' ? u.uid : '';
    if (!uid) continue;
    const summary = computeEffectiveUserActivitySummary(u, todayDhaka);
    const activityMs = summary.lastToolUsedMs ?? (summary.todayTotal > 0 ? summary.latestActivityMs : null);
    if (!summary.isActiveToday && !activityMs) continue;
    const lastMs = activityMs ?? summary.latestActivityMs;
    if (!lastMs || lastMs <= 0) continue;
    const toolRaw = typeof u.lastToolUsed === 'string' ? u.lastToolUsed : '';
    const tool = ACTIVITY_TOOL_KEYS.includes(toolRaw as ActivityToolKey)
      ? (toolRaw as ActivityToolKey)
      : null;
    const isJustNow = nowMs - lastMs <= 120_000;
    if (!summary.isActiveToday && nowMs - lastMs > 24 * 60 * 60 * 1000) continue;

    items.push({
      uid,
      displayName: String(u.displayName || u.email || 'Unnamed User'),
      email: String(u.email || ''),
      tool,
      lastActivityMs: lastMs,
      todayTotal: summary.todayTotal,
      lifetimeTotal: summary.lifetimeTotal,
      isJustNow,
    });
  }

  return items
    .sort((a, b) => b.lastActivityMs - a.lastActivityMs)
    .slice(0, Math.max(1, maxItems));
}
