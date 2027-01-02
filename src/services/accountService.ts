import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  auth,
  db,
  FREE_DAILY_CHECKER_LIMIT,
  FREE_DAILY_METADATA_LIMIT,
  FREE_DAILY_PROMPT_LIMIT,
  FREE_DAILY_TRACKER_LIMIT,
  FREE_DAILY_TRENDS_LIMIT,
  handleFirestoreError,
  MONTHLY_FREE_VIDEO_LIMIT,
  OperationType,
} from './firebase';
import {
  clampDurationDays,
  clampPriceBdt,
  normalizePaymentPricing,
  PassKeyPlanType,
  PRO_ONE_MONTH_DAYS,
  PRO_TWO_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
  resolvePassKeyType,
} from '../utils/paymentPricing';
import {
  clampQuotaLimit,
  DEFAULT_FREE_QUOTA_SETTINGS,
  normalizeFeatureFlag,
  normalizeFreeQuotaSettings,
  type FreeQuotaSettingsShape,
} from '../utils/quotaSettings';
import {
  buildDailyLimitExhaustedMessage,
  DAILY_SCOPE_FIELDS,
  evaluateDailyQuotaAllowance,
  evaluateMonthlyVideoAllowance,
  getLiveDailyScopeLimit,
  isFeatureEnabledForKind,
  resolvePlanEntitlements,
  type QuotaKind,
} from '../utils/quotaTracking';
import {
  computeDetailedProCountdown,
  detectExpiredPlansToDowngrade,
  type DetailedProCountdown,
} from '../utils/proExpiry';
import {
  computeEffectiveUserActivitySummary,
  detectClientProfileRepairSpec,
  detectLegacyProfileRepairNeeds,
  mergeAdminUserSnapshots,
  normalizeAdminUserDoc,
  sortAdminUsersList,
  toEpochMillisSafe,
} from '../utils/activityTracking';

export {
  DEFAULT_FREE_QUOTA_SETTINGS,
  PRO_ONE_MONTH_DAYS,
  PRO_TWO_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_SIX_MONTH_PRICE_BDT,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
};
export type { FreeQuotaSettingsShape, PassKeyPlanType };

export interface FreeQuotaSettings extends FreeQuotaSettingsShape {
  updatedByUid?: string;
  updatedAt?: Timestamp | null;
}

export type DailyQuotaFeature = 'metadata' | 'prompt' | 'tracker' | 'trends' | 'checker';

export const DAILY_FEATURE_LIMITS: Record<DailyQuotaFeature, number> = {
  metadata: FREE_DAILY_METADATA_LIMIT,
  prompt: FREE_DAILY_PROMPT_LIMIT,
  tracker: FREE_DAILY_TRACKER_LIMIT,
  trends: FREE_DAILY_TRENDS_LIMIT,
  checker: FREE_DAILY_CHECKER_LIMIT,
};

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

export const ACTIVITY_TOOL_LABELS: Record<ActivityToolKey, string> = {
  metadata: 'মেটাডেটা',
  prompt: 'প্রম্পট',
  seo: 'Offline SEO',
  tracker: 'Stock Tracker',
  motion: 'মোশন ভিডিও',
  upscale: 'AI Upscale',
  trends: 'ট্রেন্ডিং নিস',
  calendar: 'OccasionHub',
  checker: 'রিজেকশন চেকার',
};

const ACTIVITY_TOOL_FIELD_MAP: Record<ActivityToolKey, keyof UserProfile> = {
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

const ALL_ACTIVITY_FIELDS = Object.values(ACTIVITY_TOOL_FIELD_MAP);

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  plan: 'free' | 'pro';
  proExpiresAt: Timestamp | null;
  proStartedAt?: Timestamp | null;
  videoPlan?: 'free' | 'pro';
  videoExpiresAt?: Timestamp | null;
  videoStartedAt?: Timestamp | null;
  lastVideoPassKeyCode?: string | null;
  dailyUsageDate: string;
  dailyUsageCount: number;
  dailyMetadataCount?: number;
  dailyPromptCount?: number;
  dailyTrackerCount?: number;
  dailyTrendsCount?: number;
  dailyCheckerCount?: number;
  lastUsageResetAt: Timestamp | null;
  monthlyVideoMonth?: string;
  monthlyVideoCount?: number;
  lastVideoResetAt?: Timestamp | null;
  totalJobsCompleted: number;
  lastPassKeyCode: string | null;
  activityDate?: string;
  lastToolUsed?: ActivityToolKey;
  lastToolUsedAt?: Timestamp | null;
  activityMetadataToday?: number;
  activityPromptToday?: number;
  activitySeoToday?: number;
  activityTrackerToday?: number;
  activityMotionToday?: number;
  activityUpscaleToday?: number;
  activityTrendsToday?: number;
  activityCalendarToday?: number;
  activityCheckerToday?: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ProCountdownInfo extends DetailedProCountdown {}

export interface PassKeyRecord {
  code: string;
  durationDays: number;
  priceBdt: number;
  status: 'active' | 'used' | 'revoked';
  passType?: PassKeyPlanType;
  note: string;
  createdByUid: string;
  createdAt: Timestamp | null;
  usedByUid: string | null;
  usedByEmail: string | null;
  usedAt: Timestamp | null;
}

export interface PaymentSettings {
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  priceBdt: number;
  durationDays: number;
  twoMonthPriceBdt?: number;
  twoMonthDurationDays?: number;
  sixMonthPriceBdt?: number;
  sixMonthDurationDays?: number;
  videoPriceBdt?: number;
  videoDurationDays?: number;
  videoTwoMonthPriceBdt?: number;
  videoTwoMonthDurationDays?: number;
  videoSixMonthPriceBdt?: number;
  videoSixMonthDurationDays?: number;
  contactNote: string;
  whatsappNumber?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bkashNumber: '01XXXXXXXXX',
  nagadNumber: '01XXXXXXXXX',
  rocketNumber: '01XXXXXXXXX',
  priceBdt: 99,
  durationDays: PRO_ONE_MONTH_DAYS,
  twoMonthPriceBdt: 198,
  twoMonthDurationDays: PRO_TWO_MONTH_DAYS,
  sixMonthPriceBdt: 99 * 6,
  sixMonthDurationDays: PRO_SIX_MONTH_DAYS,
  videoPriceBdt: PRO_VIDEO_DEFAULT_PRICE_BDT,
  videoDurationDays: PRO_VIDEO_DEFAULT_DAYS,
  videoTwoMonthPriceBdt: PRO_VIDEO_DEFAULT_PRICE_BDT * 2,
  videoTwoMonthDurationDays: PRO_TWO_MONTH_DAYS,
  videoSixMonthPriceBdt: PRO_VIDEO_DEFAULT_PRICE_BDT * 6,
  videoSixMonthDurationDays: PRO_SIX_MONTH_DAYS,
  contactNote: 'পেমেন্টের পর TrxID সহ অ্যাডমিনকে মেসেজ দিন এবং প্রো / ভিডিও প্রো চালু করে নিন।',
  whatsappNumber: '',
};

export interface SiteNotice {
  text: string;
  enabled: boolean;
  badgeLabel: string;
  updatedByUid?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SITE_NOTICE: SiteNotice = {
  text: 'এক্সক্লুসিভ ঘোষণা:\nসদস্যদের জন্য [[অতিরিক্ত ১৫% ছাড়]]',
  enabled: true,
  badgeLabel: 'LIMITED OFFER',
};

export function getTodayDhaka(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  } catch {
    // Fallback below if Intl timeZone formatting is unavailable
  }
  const dhakaMs = Date.now() + 6 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 10);
}

export function getCurrentMonthDhaka(): string {
  return getTodayDhaka().slice(0, 7);
}

export function isAdminEmail(email: string | null | undefined, verified?: boolean): boolean {
  return Boolean(
    verified &&
      typeof email === 'string' &&
      email.toLowerCase() === ADMIN_EMAIL
  );
}

export function isProCurrentlyActive(
  profile: UserProfile | null,
  isAdmin: boolean,
  nowMs: number = Date.now()
): boolean {
  if (isAdmin) return true;
  if (!profile) return false;
  const hasMetadataPro =
    profile.plan === 'pro' &&
    Boolean(profile.proExpiresAt && profile.proExpiresAt.toMillis() > nowMs);
  const hasVideoPro =
    profile.videoPlan === 'pro' &&
    Boolean(profile.videoExpiresAt && profile.videoExpiresAt.toMillis() > nowMs);
  return hasMetadataPro || hasVideoPro;
}

export function getRemainingProDays(
  profile: UserProfile | null,
  nowMs: number = Date.now()
): number {
  if (!profile?.proExpiresAt) return 0;
  const diff = profile.proExpiresAt.toMillis() - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function isVideoProCurrentlyActive(
  profile: UserProfile | null,
  isAdmin: boolean,
  nowMs: number = Date.now()
): boolean {
  if (isAdmin) return true;
  if (!profile || profile.videoPlan !== 'pro' || !profile.videoExpiresAt) return false;
  return profile.videoExpiresAt.toMillis() > nowMs;
}

export function getRemainingVideoProDays(
  profile: UserProfile | null,
  nowMs: number = Date.now()
): number {
  if (!profile?.videoExpiresAt) return 0;
  const diff = profile.videoExpiresAt.toMillis() - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function getProCountdownInfo(
  startedAt: Timestamp | null | undefined,
  expiresAt: Timestamp | null | undefined,
  nowMs: number = Date.now()
): ProCountdownInfo | null {
  return computeDetailedProCountdown(startedAt?.toMillis() ?? null, expiresAt?.toMillis() ?? null, nowMs);
}

export async function syncExpiredUserPlans(
  uid: string,
  profile: UserProfile,
  nowMs: number = Date.now()
): Promise<{ downgradedPro: boolean; downgradedVideo: boolean }> {
  const check = detectExpiredPlansToDowngrade({
    plan: profile.plan,
    proExpiresAtMs: profile.proExpiresAt?.toMillis() ?? null,
    videoPlan: profile.videoPlan,
    videoExpiresAtMs: profile.videoExpiresAt?.toMillis() ?? null,
    nowMs,
  });
  if (!check.anyExpired) {
    return { downgradedPro: false, downgradedVideo: false };
  }
  try {
    const patch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (check.downgradePro) patch.plan = 'free';
    if (check.downgradeVideo) patch.videoPlan = 'free';
    await updateDoc(doc(db, 'users', uid), patch);
    await invalidateServerProCache(uid);
    return { downgradedPro: check.downgradePro, downgradedVideo: check.downgradeVideo };
  } catch {
    return { downgradedPro: false, downgradedVideo: false };
  }
}

function isDailyWindowExpired(profile: UserProfile): boolean {
  const today = getTodayDhaka();
  return !profile.dailyUsageDate || today > profile.dailyUsageDate;
}

export function getEffectiveFeatureUsedToday(
  profile: UserProfile | null,
  feature: DailyQuotaFeature
): number {
  if (!profile) return 0;
  if (isDailyWindowExpired(profile)) return 0;
  switch (feature) {
    case 'metadata':
      return profile.dailyMetadataCount ?? 0;
    case 'prompt':
      return profile.dailyPromptCount ?? 0;
    case 'tracker':
      return profile.dailyTrackerCount ?? 0;
    case 'trends':
      return profile.dailyTrendsCount ?? 0;
    case 'checker':
      return profile.dailyCheckerCount ?? 0;
  }
}

function getLimitForFeature(
  feature: DailyQuotaFeature,
  quotaLimits?: FreeQuotaSettingsShape
): number {
  const limits = quotaLimits ?? DEFAULT_FREE_QUOTA_SETTINGS;
  switch (feature) {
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

export function getRemainingFeatureFreeToday(
  profile: UserProfile | null,
  feature: DailyQuotaFeature,
  quotaLimits?: FreeQuotaSettingsShape
): number {
  return Math.max(
    0,
    getLimitForFeature(feature, quotaLimits) - getEffectiveFeatureUsedToday(profile, feature)
  );
}

export function getEffectiveUsedToday(profile: UserProfile | null): number {
  return getEffectiveFeatureUsedToday(profile, 'metadata');
}

export function getRemainingFreeToday(
  profile: UserProfile | null,
  quotaLimits?: FreeQuotaSettingsShape
): number {
  return getRemainingFeatureFreeToday(profile, 'metadata', quotaLimits);
}

export function getEffectiveUsedVideosThisMonth(profile: UserProfile | null): number {
  if (!profile) return 0;
  return evaluateMonthlyVideoAllowance({
    currentMonthDhaka: getCurrentMonthDhaka(),
    monthlyVideoMonth: profile.monthlyVideoMonth ?? '',
    monthlyVideoCount: profile.monthlyVideoCount ?? 0,
    videoLimit: Number.MAX_SAFE_INTEGER,
    inFlightCount: 0,
  }).effectiveUsed;
}

export function getRemainingFreeVideosThisMonth(
  profile: UserProfile | null,
  quotaLimits?: FreeQuotaSettingsShape
): number {
  const limitVal = quotaLimits?.freeMonthlyVideoLimit ?? MONTHLY_FREE_VIDEO_LIMIT;
  return Math.max(0, limitVal - getEffectiveUsedVideosThisMonth(profile));
}

export function getEffectiveToolActivityToday(
  profile: UserProfile | null,
  tool: ActivityToolKey
): number {
  if (!profile) return 0;
  const today = getTodayDhaka();
  const field = ACTIVITY_TOOL_FIELD_MAP[tool];
  const rawActivity = profile.activityDate === today ? Number(profile[field] ?? 0) : 0;
  if (
    tool === 'metadata' ||
    tool === 'prompt' ||
    tool === 'tracker' ||
    tool === 'trends' ||
    tool === 'checker'
  ) {
    // Fallback so users who hit quota earlier today (before live activity fields existed) never show 0
    return Math.max(rawActivity, getEffectiveFeatureUsedToday(profile, tool));
  }
  return rawActivity;
}

export function isUserActiveToday(profile: UserProfile | null): boolean {
  if (!profile) return false;
  return computeEffectiveUserActivitySummary(profile, getTodayDhaka()).isActiveToday;
}

const localActivityQueues = new Map<string, Promise<void>>();

async function withLocalActivityLock<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const prev = localActivityQueues.get(uid) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(
    () => current,
    () => current
  );
  localActivityQueues.set(uid, chained);
  await prev.catch(() => {});
  try {
    return await task();
  } finally {
    release();
    if (localActivityQueues.get(uid) === chained) {
      localActivityQueues.delete(uid);
    }
  }
}

async function trackActivityViaServerFallback(
  tool: ActivityToolKey,
  delta: number
): Promise<boolean> {
  try {
    const user = auth.currentUser;
    if (!user) return false;
    const token = await user.getIdToken();
    const res = await fetch('/api/account/track-activity', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tool, delta }),
    });
    if (!res.ok) return false;
    const payload = (await res.json().catch(() => ({}))) as { ok?: boolean };
    return Boolean(payload.ok);
  } catch {
    return false;
  }
}

export async function recordToolActivity(
  _uid: string,
  profile: UserProfile | null,
  tool: ActivityToolKey,
  delta = 1
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;
  const uid = currentUser.uid;
  const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
  return withLocalActivityLock(uid, async () => {
    const today = getTodayDhaka();
    const field = ACTIVITY_TOOL_FIELD_MAP[tool];
    const userRef = doc(db, 'users', uid);

    const buildNewDayPayload = () => {
      const resetPayload: Record<string, unknown> = {
        activityDate: today,
        lastToolUsed: tool,
        lastToolUsedAt: serverTimestamp(),
        totalJobsCompleted: increment(safeDelta),
        updatedAt: serverTimestamp(),
      };
      for (const f of ALL_ACTIVITY_FIELDS) {
        resetPayload[f] = f === field ? safeDelta : 0;
      }
      return resetPayload;
    };

    try {
      if (profile?.activityDate === today) {
        try {
          await updateDoc(userRef, {
            activityDate: today,
            lastToolUsed: tool,
            lastToolUsedAt: serverTimestamp(),
            [field]: increment(safeDelta),
            totalJobsCompleted: increment(safeDelta),
            updatedAt: serverTimestamp(),
          });
          return true;
        } catch {
          // Retry against live Firestore document below in case local activityDate was stale or day rolled over
        }
      }

      const liveSnap = await getDoc(userRef);
      if (!liveSnap.exists()) {
        return await trackActivityViaServerFallback(tool, safeDelta);
      }
      const liveDate = (liveSnap.data() as Partial<UserProfile>).activityDate;
      if (liveDate === today) {
        await updateDoc(userRef, {
          activityDate: today,
          lastToolUsed: tool,
          lastToolUsedAt: serverTimestamp(),
          [field]: increment(safeDelta),
          totalJobsCompleted: increment(safeDelta),
          updatedAt: serverTimestamp(),
        });
        return true;
      }

      // Day rolled over or device clock differs from server Dhaka time: delegate to server first
      const serverOk = await trackActivityViaServerFallback(tool, safeDelta);
      if (serverOk) {
        return true;
      }
      if (!liveDate || liveDate < today) {
        await updateDoc(userRef, buildNewDayPayload());
        return true;
      }
      return false;
    } catch (err) {
      const fallbackOk = await trackActivityViaServerFallback(tool, safeDelta);
      if (!fallbackOk) {
        console.warn('Live tool activity log failed:', err);
      }
      return fallbackOk;
    }
  });
}

export type ClientQuotaCommitResult =
  | {
      ok: true;
      monthlyVideoMonth: string;
      monthlyVideoCount: number;
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    }
  | {
      ok: false;
      code: 'AUTH_REQUIRED' | 'PROFILE_MISSING' | 'FEATURE_DISABLED' | 'QUOTA_EXCEEDED' | 'CLIENT_COMMIT_FAILED';
      message: string;
      detail?: string;
    };

async function repairUserProfileDocIfNeeded(
  uid: string,
  rawData: Record<string, unknown>,
  today: string,
  currentMonth: string
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const spec = detectClientProfileRepairSpec(rawData, uid);
  if (!spec.needsRepair) return;

  const user = auth.currentUser;
  const fallbackName = (
    user?.displayName ||
    user?.email?.split('@')[0] ||
    (typeof rawData.email === 'string' ? rawData.email.split('@')[0] : '') ||
    'Contributor'
  ).slice(0, 120);
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  for (const uk of spec.unknownKeys) {
    patch[uk] = deleteField();
  }

  for (const [field, action] of Object.entries(spec.setFields)) {
    if (action === 'uid') {
      patch[field] = uid;
    } else if (action === 'email') {
      const normalized = (user?.email || '').trim().toLowerCase();
      if (normalized) patch[field] = normalized;
    } else if (action === 'displayName') {
      const rawName = typeof rawData.displayName === 'string' ? rawData.displayName.trim() : '';
      patch[field] = (rawName || fallbackName).slice(0, 120);
    } else if (action === 'plan' || action === 'videoPlan') {
      patch[field] = 'free';
    } else if (action === 'dailyUsageDate' || action === 'activityDate') {
      patch[field] = today;
    } else if (action === 'monthlyVideoMonth') {
      patch[field] = currentMonth;
    } else if (action === 'lastToolUsed') {
      patch[field] = 'metadata';
    } else if (action === 'null') {
      patch[field] = null;
    } else if (action === 'serverTimestamp') {
      patch[field] = serverTimestamp();
    } else if (action === 'ceil') {
      patch[field] = spec.numericRepairs[field] ?? 0;
    } else if (action === 'zero') {
      patch[field] = 0;
    }
  }

  try {
    await updateDoc(userRef, patch);
  } catch (err) {
    console.warn('Client legacy profile pre-repair skipped:', err);
  }
}

function formatFirestoreClientErrorDetail(err: unknown): { code: string; message: string } {
  if (typeof err === 'object' && err !== null) {
    const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
    const message =
      err instanceof Error
        ? err.message
        : 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : String(err);
    return { code: code || 'unknown', message: message || 'Unknown Firestore error' };
  }
  return { code: 'unknown', message: String(err ?? 'Unknown error') };
}

export async function commitClientQuotaUsage(
  _uid: string,
  scope: QuotaKind,
  opts?: {
    todayDhaka?: string;
    currentMonthDhaka?: string;
    quotaLimits?: FreeQuotaSettingsShape;
  }
): Promise<ClientQuotaCommitResult> {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    console.error('[QuotaSync] Auth check failed before Firestore quota commit: no currentUser', {
      scope,
    });
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      message: 'অনুগ্রহ করে প্রথমে Google/ইমেইল দিয়ে লগইন করুন।',
    };
  }
  const uid = currentUser.uid;
  const isGoogleProvider = Boolean(
    currentUser.providerData?.some((p) => p?.providerId === 'google.com')
  );
  if (!currentUser.emailVerified && !isGoogleProvider) {
    console.error('[QuotaSync] Unverified non-Google email cannot update Firestore quota:', {
      uid,
      scope,
      emailVerified: currentUser.emailVerified,
    });
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      message: 'ভেরিফাইড Google/ইমেইল অ্যাকাউন্ট দিয়ে লগইন করুন।',
    };
  }

  try {
    await currentUser.getIdToken();
  } catch (tokenErr) {
    const detail = formatFirestoreClientErrorDetail(tokenErr);
    console.error('[QuotaSync] Failed to validate Firebase Auth ID token before commit:', {
      uid,
      scope,
      ...detail,
    });
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      message: 'লগইন সেশন যাচাই করা যায়নি। পেজটি রিলোড করে আবার লগইন করুন।',
    };
  }

  const today = opts?.todayDhaka || getTodayDhaka();
  const currentMonth = opts?.currentMonthDhaka || today.slice(0, 7);
  const userRef = doc(db, 'users', uid);
  const quotasRef = doc(db, 'settings', 'quotas');

  const ensureAndRepairProfile = async () => {
    try {
      const initialSnap = await getDoc(userRef);
      if (!initialSnap.exists()) {
        await ensureUserProfile(currentUser);
      } else {
        await repairUserProfileDocIfNeeded(
          uid,
          initialSnap.data() as Record<string, unknown>,
          today,
          currentMonth
        );
      }
    } catch (prepErr) {
      const detail = formatFirestoreClientErrorDetail(prepErr);
      console.warn('[QuotaSync] Pre-commit profile check warning:', { uid, scope, ...detail });
    }
  };

  await ensureAndRepairProfile();

  const runCommitTx = async (includeActivity: boolean): Promise<ClientQuotaCommitResult> =>
    runTransaction(db, async (tx) => {
      const [userSnap, quotasSnap] = await Promise.all([tx.get(userRef), tx.get(quotasRef)]);
      if (!userSnap.exists()) {
        return {
          ok: false,
          code: 'PROFILE_MISSING',
          message: 'অ্যাকাউন্ট প্রোফাইল পাওয়া যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
        };
      }

      const live = userSnap.data() as UserProfile;
      const baseLimits = opts?.quotaLimits ?? DEFAULT_FREE_QUOTA_SETTINGS;
      const liveLimits = quotasSnap.exists()
        ? normalizeFreeQuotaSettings(quotasSnap.data() as Partial<FreeQuotaSettingsShape>, baseLimits)
        : baseLimits;

      const admin = isAdminEmail(auth.currentUser?.email, auth.currentUser?.emailVerified);
      if (!admin && !isFeatureEnabledForKind(liveLimits, scope)) {
        return {
          ok: false,
          code: 'FEATURE_DISABLED',
          message: 'অ্যাডমিন সাময়িকভাবে এই ফিচারটি বন্ধ রেখেছেন।',
        };
      }

      const safeInt = (v: unknown): number => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
      };
      const prevTotal = safeInt(live.totalJobsCompleted);
      const nextTotal = prevTotal + 1;

      const actTool: ActivityToolKey = scope === 'video' ? 'motion' : scope;
      const actField = ACTIVITY_TOOL_FIELD_MAP[actTool];
      const prevToolToday = safeInt(live[actField]);
      const effectiveActivityToday =
        live.activityDate && live.activityDate > today ? live.activityDate : today;
      const activityUpdate: Record<string, unknown> = includeActivity
        ? live.activityDate === effectiveActivityToday
          ? {
              activityDate: effectiveActivityToday,
              lastToolUsed: actTool,
              lastToolUsedAt: serverTimestamp(),
              [actField]: prevToolToday + 1,
            }
          : {
              activityDate: effectiveActivityToday,
              lastToolUsed: actTool,
              lastToolUsedAt: serverTimestamp(),
              activityMetadataToday: actTool === 'metadata' ? 1 : 0,
              activityPromptToday: actTool === 'prompt' ? 1 : 0,
              activitySeoToday: 0,
              activityTrackerToday: actTool === 'tracker' ? 1 : 0,
              activityMotionToday: actTool === 'motion' ? 1 : 0,
              activityUpscaleToday: 0,
              activityTrendsToday: actTool === 'trends' ? 1 : 0,
              activityCalendarToday: 0,
              activityCheckerToday: actTool === 'checker' ? 1 : 0,
            }
        : {};

      const entitlements = resolvePlanEntitlements({
        plan: live.plan === 'pro' ? 'pro' : 'free',
        proExpiresAtMs: toEpochMillisSafe(live.proExpiresAt),
        videoPlan: live.videoPlan === 'pro' ? 'pro' : 'free',
        videoExpiresAtMs: toEpochMillisSafe(live.videoExpiresAt),
        nowMs: Date.now(),
      });

      if (scope === 'video') {
        if (admin || entitlements.videoProActive) {
          tx.update(userRef, {
            totalJobsCompleted: nextTotal,
            ...activityUpdate,
            updatedAt: serverTimestamp(),
          });
          return {
            ok: true,
            monthlyVideoMonth: live.monthlyVideoMonth || currentMonth,
            monthlyVideoCount: safeInt(live.monthlyVideoCount),
            dailyUsageDate: live.dailyUsageDate || today,
            dailyUsageCount: safeInt(live.dailyUsageCount),
            totalJobsCompleted: nextTotal,
          };
        }

        const videoEval = evaluateMonthlyVideoAllowance({
          currentMonthDhaka: currentMonth,
          monthlyVideoMonth: live.monthlyVideoMonth ?? '',
          monthlyVideoCount: safeInt(live.monthlyVideoCount),
          lastVideoResetAtMs: toEpochMillisSafe(live.lastVideoResetAt) ?? 0,
          videoLimit: liveLimits.freeMonthlyVideoLimit,
          inFlightCount: 0,
        });
        if (!videoEval.allowed) {
          return {
            ok: false,
            code: 'QUOTA_EXCEEDED',
            message: entitlements.metadataProActive
              ? `আপনার মেটাডেটা প্রো চালু আছে, তবে এই মাসের ${liveLimits.freeMonthlyVideoLimit}টি ভিডিও লিমিট শেষ! আনলিমিটেড ভিডিওর জন্য আলাদা ভিডিও প্রো পাস-কি নিন।`
              : `এই মাসের ${liveLimits.freeMonthlyVideoLimit}টি ফ্রি ভিডিও শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো পাস-কি নিন অথবা হোয়াটসঅ্যাপে যোগাযোগ করুন।`,
          };
        }

        if (videoEval.shouldResetMonth) {
          tx.update(userRef, {
            monthlyVideoMonth: currentMonth,
            monthlyVideoCount: 1,
            lastVideoResetAt: serverTimestamp(),
            totalJobsCompleted: nextTotal,
            ...activityUpdate,
            updatedAt: serverTimestamp(),
          });
          return {
            ok: true,
            monthlyVideoMonth: currentMonth,
            monthlyVideoCount: 1,
            dailyUsageDate: live.dailyUsageDate || today,
            dailyUsageCount: safeInt(live.dailyUsageCount),
            totalJobsCompleted: nextTotal,
          };
        }

        const nextVideoCount = videoEval.effectiveUsed + 1;
        tx.update(userRef, {
          monthlyVideoMonth: live.monthlyVideoMonth!,
          monthlyVideoCount: nextVideoCount,
          totalJobsCompleted: nextTotal,
          ...activityUpdate,
          updatedAt: serverTimestamp(),
        });
        return {
          ok: true,
          monthlyVideoMonth: live.monthlyVideoMonth!,
          monthlyVideoCount: nextVideoCount,
          dailyUsageDate: live.dailyUsageDate || today,
          dailyUsageCount: safeInt(live.dailyUsageCount),
          totalJobsCompleted: nextTotal,
        };
      }

      if (admin || entitlements.hasAnyProActive) {
        tx.update(userRef, {
          totalJobsCompleted: nextTotal,
          ...activityUpdate,
          updatedAt: serverTimestamp(),
        });
        return {
          ok: true,
          monthlyVideoMonth: live.monthlyVideoMonth || currentMonth,
          monthlyVideoCount: safeInt(live.monthlyVideoCount),
          dailyUsageDate: live.dailyUsageDate || today,
          dailyUsageCount: safeInt(live.dailyUsageCount),
          totalJobsCompleted: nextTotal,
        };
      }

      const scopeField = DAILY_SCOPE_FIELDS[scope];
      const scopeLimit = getLiveDailyScopeLimit(liveLimits, scope);
      const dailyEval = evaluateDailyQuotaAllowance({
        todayDhaka: today,
        dailyUsageDate: live.dailyUsageDate || '',
        currentScopeCount: safeInt(live[scopeField]),
        scopeLimit,
        inFlightCount: 0,
      });

      if (!dailyEval.allowed) {
        return {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message: buildDailyLimitExhaustedMessage(scope, scopeLimit),
        };
      }

      const hasValidResetTs = toEpochMillisSafe(live.lastUsageResetAt) !== null;
      const isNewDay = dailyEval.shouldResetDay || !hasValidResetTs;

      if (isNewDay) {
        tx.update(userRef, {
          dailyUsageDate: today,
          dailyUsageCount: 1,
          dailyMetadataCount: scope === 'metadata' ? 1 : 0,
          dailyPromptCount: scope === 'prompt' ? 1 : 0,
          dailyTrackerCount: scope === 'tracker' ? 1 : 0,
          dailyTrendsCount: scope === 'trends' ? 1 : 0,
          dailyCheckerCount: scope === 'checker' ? 1 : 0,
          lastUsageResetAt: serverTimestamp(),
          totalJobsCompleted: nextTotal,
          ...activityUpdate,
          updatedAt: serverTimestamp(),
        });
        return {
          ok: true,
          monthlyVideoMonth: live.monthlyVideoMonth || currentMonth,
          monthlyVideoCount: safeInt(live.monthlyVideoCount),
          dailyUsageDate: today,
          dailyUsageCount: 1,
          totalJobsCompleted: nextTotal,
        };
      }

      const nextDailyCount = safeInt(live.dailyUsageCount) + 1;
      const nextScopeCount = dailyEval.effectiveUsed + 1;
      tx.update(userRef, {
        dailyUsageCount: nextDailyCount,
        [scopeField]: nextScopeCount,
        totalJobsCompleted: nextTotal,
        ...activityUpdate,
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        monthlyVideoMonth: live.monthlyVideoMonth || currentMonth,
        monthlyVideoCount: safeInt(live.monthlyVideoCount),
        dailyUsageDate: live.dailyUsageDate,
        dailyUsageCount: nextDailyCount,
        totalJobsCompleted: nextTotal,
      };
    });

  try {
    return await runCommitTx(true);
  } catch (err) {
    const firstErr = formatFirestoreClientErrorDetail(err);
    console.warn(`[QuotaSync] Client quota commit (${scope}) transient failure, retrying:`, {
      uid,
      scope,
      path: `users/${uid}`,
      firestoreCode: firstErr.code,
      firestoreMessage: firstErr.message,
    });
    if (
      firstErr.code.includes('permission-denied') ||
      firstErr.code.includes('unauthenticated') ||
      firstErr.code.includes('failed-precondition') ||
      firstErr.message.includes('PERMISSION_DENIED')
    ) {
      try {
        await new Promise((r) => window.setTimeout(r, 200));
        await currentUser.getIdToken(true);
        await ensureAndRepairProfile();
      } catch (refreshErr) {
        console.warn('[QuotaSync] Token refresh / repair before retry failed:', refreshErr);
      }
    } else {
      await new Promise((r) => window.setTimeout(r, 200));
    }
    try {
      return await runCommitTx(false);
    } catch (retryErr) {
      const finalErr = formatFirestoreClientErrorDetail(retryErr);
      console.error(
        `[QuotaSync] Client quota commit (${scope}) failed permanently on users/${uid}: [${finalErr.code}] ${finalErr.message}`,
        {
          uid,
          scope,
          path: `users/${uid}`,
          emailVerified: currentUser.emailVerified,
          firestoreCode: finalErr.code,
          firestoreMessage: finalErr.message,
        }
      );
      return {
        ok: false,
        code: 'CLIENT_COMMIT_FAILED',
        detail: finalErr.code,
        message: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      };
    }
  }
}

export async function recordLocalVideoUsage(
  uid: string,
  _profile: UserProfile,
  quotaLimits?: FreeQuotaSettingsShape
): Promise<{
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  totalJobsCompleted: number;
} | null> {
  const res = await commitClientQuotaUsage(uid, 'video', { quotaLimits });
  if (!res.ok) return null;
  return {
    monthlyVideoMonth: res.monthlyVideoMonth,
    monthlyVideoCount: res.monthlyVideoCount,
    totalJobsCompleted: res.totalJobsCompleted,
  };
}

function buildUserProfileFromServerPayload(
  uid: string,
  raw: Record<string, unknown>
): UserProfile {
  const toTs = (msVal: unknown): Timestamp | null => {
    const n = Number(msVal);
    return Number.isFinite(n) && n > 0 ? Timestamp.fromMillis(n) : null;
  };
  return normalizeAdminUserDoc(uid, {
    uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : 'Contributor',
    plan: raw.plan === 'pro' ? 'pro' : 'free',
    proExpiresAt: toTs(raw.proExpiresAtMs),
    proStartedAt: null,
    videoPlan: raw.videoPlan === 'pro' ? 'pro' : 'free',
    videoExpiresAt: toTs(raw.videoExpiresAtMs),
    videoStartedAt: null,
    lastVideoPassKeyCode: null,
    dailyUsageDate: typeof raw.dailyUsageDate === 'string' ? raw.dailyUsageDate : getTodayDhaka(),
    dailyUsageCount: Number(raw.dailyUsageCount ?? 0) || 0,
    dailyMetadataCount: Number(raw.dailyMetadataCount ?? 0) || 0,
    dailyPromptCount: Number(raw.dailyPromptCount ?? 0) || 0,
    dailyTrackerCount: Number(raw.dailyTrackerCount ?? 0) || 0,
    dailyTrendsCount: Number(raw.dailyTrendsCount ?? 0) || 0,
    dailyCheckerCount: Number(raw.dailyCheckerCount ?? 0) || 0,
    lastUsageResetAt: toTs(raw.lastUsageResetAtMs) ?? Timestamp.now(),
    monthlyVideoMonth:
      typeof raw.monthlyVideoMonth === 'string' && raw.monthlyVideoMonth.length === 7
        ? raw.monthlyVideoMonth
        : getCurrentMonthDhaka(),
    monthlyVideoCount: Number(raw.monthlyVideoCount ?? 0) || 0,
    lastVideoResetAt: toTs(raw.lastVideoResetAtMs) ?? Timestamp.now(),
    totalJobsCompleted: Number(raw.totalJobsCompleted ?? 0) || 0,
    lastPassKeyCode: null,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  }) as unknown as UserProfile;
}

async function callServerEnsureProfile(user: User): Promise<UserProfile | null> {
  try {
    const freshToken = await user.getIdToken(true);
    const resp = await fetch('/api/profile/ensure', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${freshToken}`,
      },
      body: JSON.stringify({}),
    });
    if (!resp.ok) return null;
    const payload = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      profile?: Record<string, unknown>;
    };
    if (payload.ok && payload.profile && typeof payload.profile === 'object') {
      return buildUserProfileFromServerPayload(user.uid, payload.profile);
    }
    return null;
  } catch {
    return null;
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  let tokenEmail = '';
  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const tokenRes = await user.getIdTokenResult(false);
    if (typeof tokenRes?.claims?.email === 'string') {
      tokenEmail = tokenRes.claims.email.trim().toLowerCase();
    }
  } catch {
    // Non-fatal: continue to Firestore read/create attempt below
  }
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (firstErr) {
    try {
      await new Promise((r) => window.setTimeout(r, 350));
      await user.getIdToken(true);
      snap = await getDoc(ref);
    } catch {
      const serverProfile = await callServerEnsureProfile(user);
      if (serverProfile) {
        return serverProfile;
      }
      handleFirestoreError(firstErr, OperationType.GET, path);
    }
  }
  if (snap.exists()) {
    const rawExisting = snap.data() as Record<string, unknown>;
    const existing = normalizeAdminUserDoc(snap.id, rawExisting) as unknown as UserProfile;
    const repairFields = detectLegacyProfileRepairNeeds(existing);
    const fullRepairSpec = detectClientProfileRepairSpec(rawExisting, user.uid);
    if (repairFields.length > 0 || fullRepairSpec.needsRepair) {
      await repairUserProfileDocIfNeeded(
        user.uid,
        rawExisting,
        getTodayDhaka(),
        getCurrentMonthDhaka()
      );
      try {
        const repairedSnap = await getDoc(ref);
        if (repairedSnap.exists()) {
          return normalizeAdminUserDoc(
            repairedSnap.id,
            repairedSnap.data() as Record<string, unknown>
          ) as unknown as UserProfile;
        }
      } catch {
        // Return existing doc cleanly if repair is unnecessary or already applied concurrently
      }
    }
    return existing;
  }

  // Match Firestore Rules request.auth.token.email first, then user.email, then providerData email
  const providerEmail = user.providerData?.find((p) => p?.email)?.email || '';
  const normalizedEmail = (tokenEmail || user.email || providerEmail || '').trim().toLowerCase();
  if (normalizedEmail.length < 3) {
    throw new Error('অ্যাকাউন্টের ইমেইল পাওয়া যায়নি। আবার Google দিয়ে লগইন করুন।');
  }

  const today = getTodayDhaka();
  const currentMonth = getCurrentMonthDhaka();
  const safeDisplayName = (user.displayName || normalizedEmail.split('@')[0] || 'Contributor')
    .trim()
    .slice(0, 120);
  const newProfile = {
    uid: user.uid,
    email: normalizedEmail,
    displayName: safeDisplayName,
    plan: 'free' as const,
    proExpiresAt: null,
    proStartedAt: null,
    videoPlan: 'free' as const,
    videoExpiresAt: null,
    videoStartedAt: null,
    lastVideoPassKeyCode: null,
    dailyUsageDate: today,
    dailyUsageCount: 0,
    dailyMetadataCount: 0,
    dailyPromptCount: 0,
    dailyTrackerCount: 0,
    dailyTrendsCount: 0,
    dailyCheckerCount: 0,
    lastUsageResetAt: serverTimestamp(),
    monthlyVideoMonth: currentMonth,
    monthlyVideoCount: 0,
    lastVideoResetAt: serverTimestamp(),
    totalJobsCompleted: 0,
    lastPassKeyCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const localFallbackProfile = (): UserProfile =>
    normalizeAdminUserDoc(user.uid, {
      ...newProfile,
      lastUsageResetAt: Timestamp.now(),
      lastVideoResetAt: Timestamp.now(),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }) as unknown as UserProfile;

  try {
    await setDoc(ref, newProfile);
  } catch (createErr) {
    let recoveredProfile: UserProfile | null = null;
    try {
      await new Promise((r) => window.setTimeout(r, 350));
      const refreshedToken = await user.getIdTokenResult(true);
      const refreshedEmail =
        typeof refreshedToken?.claims?.email === 'string'
          ? refreshedToken.claims.email.trim().toLowerCase()
          : '';
      const existingCheck = await getDoc(ref);
      if (existingCheck.exists()) {
        recoveredProfile = normalizeAdminUserDoc(
          existingCheck.id,
          existingCheck.data() as Record<string, unknown>
        ) as unknown as UserProfile;
      } else {
        const retryEmail = (refreshedEmail || normalizedEmail).trim().toLowerCase();
        await setDoc(ref, { ...newProfile, email: retryEmail });
        recoveredProfile = localFallbackProfile();
      }
    } catch {
      // Try server-side REST fallback using the user's own ID token
    }
    if (!recoveredProfile) {
      recoveredProfile = await callServerEnsureProfile(user);
    }
    if (recoveredProfile) {
      return recoveredProfile;
    }
    handleFirestoreError(createErr, OperationType.CREATE, path);
  }

  try {
    let created = await getDoc(ref);
    if (!created.exists()) {
      await new Promise((r) => window.setTimeout(r, 250));
      created = await getDoc(ref);
    }
    if (!created.exists()) {
      return localFallbackProfile();
    }
    return normalizeAdminUserDoc(
      created.id,
      created.data() as Record<string, unknown>
    ) as unknown as UserProfile;
  } catch {
    return localFallbackProfile();
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onUpdate: (profile: UserProfile) => void
): () => void {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as UserProfile);
      }
    },
    (err) => {
      console.warn('User profile live sync error:', err);
    }
  );
}

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  const path = 'settings/payment';
  try {
    const snap = await getDoc(doc(db, 'settings', 'payment'));
    if (!snap.exists()) return DEFAULT_PAYMENT_SETTINGS;
    return normalizePaymentPricing(snap.data() as Partial<PaymentSettings>, DEFAULT_PAYMENT_SETTINGS);
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export function subscribePaymentSettings(
  onUpdate: (settings: PaymentSettings) => void
): () => void {
  const ref = doc(db, 'settings', 'payment');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PAYMENT_SETTINGS);
        return;
      }
      onUpdate(
        normalizePaymentPricing(snap.data() as Partial<PaymentSettings>, DEFAULT_PAYMENT_SETTINGS)
      );
    },
    () => {
      // Keep current state silently if listener disconnects
    }
  );
}

export type PublicPricingFields = Pick<
  PaymentSettings,
  | 'priceBdt'
  | 'durationDays'
  | 'twoMonthPriceBdt'
  | 'twoMonthDurationDays'
  | 'sixMonthPriceBdt'
  | 'sixMonthDurationDays'
  | 'videoPriceBdt'
  | 'videoDurationDays'
  | 'videoTwoMonthPriceBdt'
  | 'videoTwoMonthDurationDays'
  | 'videoSixMonthPriceBdt'
  | 'videoSixMonthDurationDays'
>;

export function subscribePublicPricing(
  onUpdate: (pricing: PublicPricingFields) => void
): () => void {
  const ref = doc(db, 'settings', 'pricing');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const normalized = normalizePaymentPricing(
        snap.data() as Partial<PaymentSettings>,
        DEFAULT_PAYMENT_SETTINGS
      );
      onUpdate({
        priceBdt: normalized.priceBdt,
        durationDays: normalized.durationDays,
        twoMonthPriceBdt: normalized.twoMonthPriceBdt,
        twoMonthDurationDays: normalized.twoMonthDurationDays,
        sixMonthPriceBdt: normalized.sixMonthPriceBdt,
        sixMonthDurationDays: normalized.sixMonthDurationDays,
        videoPriceBdt: normalized.videoPriceBdt,
        videoDurationDays: normalized.videoDurationDays,
        videoTwoMonthPriceBdt: normalized.videoTwoMonthPriceBdt,
        videoTwoMonthDurationDays: normalized.videoTwoMonthDurationDays,
        videoSixMonthPriceBdt: normalized.videoSixMonthPriceBdt,
        videoSixMonthDurationDays: normalized.videoSixMonthDurationDays,
      });
    },
    () => {
      // Keep current state silently if listener disconnects
    }
  );
}

export async function savePaymentSettings(settings: Omit<PaymentSettings, 'updatedAt'>): Promise<void> {
  const path = 'settings/payment';
  try {
    const oneMonthPrice = clampPriceBdt(settings.priceBdt, 99);
    const oneMonthDays = clampDurationDays(settings.durationDays, PRO_ONE_MONTH_DAYS);
    const twoMonthPrice = clampPriceBdt(
      settings.twoMonthPriceBdt,
      Math.min(100000, oneMonthPrice * 2)
    );
    const twoMonthDays = clampDurationDays(settings.twoMonthDurationDays, PRO_TWO_MONTH_DAYS);
    const sixMonthPrice = clampPriceBdt(
      settings.sixMonthPriceBdt,
      Math.min(100000, oneMonthPrice * 6)
    );
    const sixMonthDays = clampDurationDays(settings.sixMonthDurationDays, PRO_SIX_MONTH_DAYS);
    const videoOneMonthPrice = clampPriceBdt(settings.videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
    const videoOneMonthDays = clampDurationDays(settings.videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);
    const videoTwoMonthPrice = clampPriceBdt(
      settings.videoTwoMonthPriceBdt,
      Math.min(100000, videoOneMonthPrice * 2)
    );
    const videoTwoMonthDays = clampDurationDays(
      settings.videoTwoMonthDurationDays,
      PRO_TWO_MONTH_DAYS
    );
    const videoSixMonthPrice = clampPriceBdt(
      settings.videoSixMonthPriceBdt,
      Math.min(100000, videoOneMonthPrice * 6)
    );
    const videoSixMonthDays = clampDurationDays(
      settings.videoSixMonthDurationDays,
      PRO_SIX_MONTH_DAYS
    );
    const nowTs = serverTimestamp();

    await Promise.all([
      setDoc(doc(db, 'settings', 'payment'), {
        bkashNumber: settings.bkashNumber.trim().slice(0, 40),
        nagadNumber: settings.nagadNumber.trim().slice(0, 40),
        rocketNumber: settings.rocketNumber.trim().slice(0, 40),
        priceBdt: oneMonthPrice,
        durationDays: oneMonthDays,
        twoMonthPriceBdt: twoMonthPrice,
        twoMonthDurationDays: twoMonthDays,
        sixMonthPriceBdt: sixMonthPrice,
        sixMonthDurationDays: sixMonthDays,
        videoPriceBdt: videoOneMonthPrice,
        videoDurationDays: videoOneMonthDays,
        videoTwoMonthPriceBdt: videoTwoMonthPrice,
        videoTwoMonthDurationDays: videoTwoMonthDays,
        videoSixMonthPriceBdt: videoSixMonthPrice,
        videoSixMonthDurationDays: videoSixMonthDays,
        contactNote: settings.contactNote.trim().slice(0, 300),
        whatsappNumber: (settings.whatsappNumber ?? '').trim().slice(0, 40),
        updatedAt: nowTs,
      }),
      setDoc(doc(db, 'settings', 'pricing'), {
        priceBdt: oneMonthPrice,
        durationDays: oneMonthDays,
        twoMonthPriceBdt: twoMonthPrice,
        twoMonthDurationDays: twoMonthDays,
        sixMonthPriceBdt: sixMonthPrice,
        sixMonthDurationDays: sixMonthDays,
        videoPriceBdt: videoOneMonthPrice,
        videoDurationDays: videoOneMonthDays,
        videoTwoMonthPriceBdt: videoTwoMonthPrice,
        videoTwoMonthDurationDays: videoTwoMonthDays,
        videoSixMonthPriceBdt: videoSixMonthPrice,
        videoSixMonthDurationDays: videoSixMonthDays,
        updatedAt: nowTs,
      }),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeSiteNotice(
  onUpdate: (notice: SiteNotice) => void
): () => void {
  const ref = doc(db, 'settings', 'notice');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_SITE_NOTICE);
        return;
      }
      const data = snap.data() as Partial<SiteNotice>;
      const rawText = typeof data.text === 'string' ? data.text.trim() : '';
      onUpdate({
        text: rawText.length > 0 ? rawText.slice(0, 500) : DEFAULT_SITE_NOTICE.text,
        enabled: typeof data.enabled === 'boolean' ? data.enabled : true,
        badgeLabel:
          typeof data.badgeLabel === 'string' && data.badgeLabel.trim().length > 0
            ? data.badgeLabel.slice(0, 40)
            : DEFAULT_SITE_NOTICE.badgeLabel,
        updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : undefined,
        updatedAt: data.updatedAt ?? null,
      });
    },
    (err) => {
      console.warn('Site notice listener error:', err);
      onUpdate(DEFAULT_SITE_NOTICE);
    }
  );
}

export async function saveSiteNotice(
  notice: { text: string; enabled: boolean; badgeLabel: string },
  adminUid: string
): Promise<void> {
  const path = 'settings/notice';
  try {
    await setDoc(doc(db, 'settings', 'notice'), {
      text: notice.text.trim().slice(0, 500),
      enabled: Boolean(notice.enabled),
      badgeLabel: notice.badgeLabel.trim().slice(0, 40) || DEFAULT_SITE_NOTICE.badgeLabel,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeFreeQuotaSettings(
  onUpdate: (settings: FreeQuotaSettings) => void
): () => void {
  const ref = doc(db, 'settings', 'quotas');
  let hasReceivedSnapshot = false;
  return onSnapshot(
    ref,
    (snap) => {
      hasReceivedSnapshot = true;
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_FREE_QUOTA_SETTINGS });
        return;
      }
      const data = snap.data() as Partial<FreeQuotaSettings>;
      onUpdate({
        ...normalizeFreeQuotaSettings(data, DEFAULT_FREE_QUOTA_SETTINGS),
        updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : undefined,
        updatedAt: data.updatedAt ?? null,
      });
    },
    (err) => {
      console.warn('Free quota settings listener error:', err);
      if (!hasReceivedSnapshot) {
        onUpdate({ ...DEFAULT_FREE_QUOTA_SETTINGS });
      }
    }
  );
}

export async function invalidateServerQuotaCache(): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/admin/invalidate-quota-cache', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(1500) : undefined,
    });
  } catch {
    // Non-fatal: Firestore update already persisted; server cache expires within 5s
  }
}

export async function saveFreeQuotaSettings(
  settings: FreeQuotaSettingsShape,
  adminUid: string
): Promise<FreeQuotaSettings> {
  const path = 'settings/quotas';
  const normalized: FreeQuotaSettingsShape = {
    freeDailyMetadataLimit: clampQuotaLimit(
      settings.freeDailyMetadataLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit
    ),
    freeDailyPromptLimit: clampQuotaLimit(
      settings.freeDailyPromptLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit
    ),
    freeDailyTrackerLimit: clampQuotaLimit(
      settings.freeDailyTrackerLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit
    ),
    freeDailyTrendsLimit: clampQuotaLimit(
      settings.freeDailyTrendsLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit
    ),
    freeDailyCheckerLimit: clampQuotaLimit(
      settings.freeDailyCheckerLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit
    ),
    freeMonthlyVideoLimit: clampQuotaLimit(
      settings.freeMonthlyVideoLimit,
      DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit
    ),
    featureMetadataEnabled: normalizeFeatureFlag(
      settings.featureMetadataEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureMetadataEnabled
    ),
    featureSeoEnabled: normalizeFeatureFlag(
      settings.featureSeoEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureSeoEnabled
    ),
    featureTrackerEnabled: normalizeFeatureFlag(
      settings.featureTrackerEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureTrackerEnabled
    ),
    featureMotionEnabled: normalizeFeatureFlag(
      settings.featureMotionEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureMotionEnabled
    ),
    featureUpscaleEnabled: normalizeFeatureFlag(
      settings.featureUpscaleEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureUpscaleEnabled
    ),
    featureTrendsEnabled: normalizeFeatureFlag(
      settings.featureTrendsEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureTrendsEnabled
    ),
    featureCalendarEnabled: normalizeFeatureFlag(
      settings.featureCalendarEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureCalendarEnabled
    ),
    featureCheckerEnabled: normalizeFeatureFlag(
      settings.featureCheckerEnabled,
      DEFAULT_FREE_QUOTA_SETTINGS.featureCheckerEnabled
    ),
    allowOwnKeyBypassLimits: normalizeFeatureFlag(
      settings.allowOwnKeyBypassLimits,
      DEFAULT_FREE_QUOTA_SETTINGS.allowOwnKeyBypassLimits
    ),
  };
  try {
    await setDoc(doc(db, 'settings', 'quotas'), {
      ...normalized,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
    await invalidateServerQuotaCache();
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function normalizePassKeyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, '');
}

export function generateRandomPassKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBytes = new Uint8Array(8);
  crypto.getRandomValues(randBytes);
  const chars = Array.from(randBytes, (b) => alphabet[b % alphabet.length]).join('');
  return `ROY-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export async function redeemPassKeyForUser(
  user: User,
  rawCode: string
): Promise<{ profile: UserProfile; daysAdded: number; passType: PassKeyPlanType }> {
  const code = normalizePassKeyCode(rawCode);
  if (code.length < 6 || code.length > 32) {
    throw new Error('সঠিক পাস-কি লিখুন (উদাহরণ: ROY-XXXX-XXXX)।');
  }

  const keyRef = doc(db, 'passKeys', code);
  const userRef = doc(db, 'users', user.uid);

  let keySnap;
  try {
    keySnap = await getDoc(keyRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `passKeys/${code}`);
  }

  if (!keySnap.exists()) {
    throw new Error('এই পাস-কি টি পাওয়া যায়নি। দয়া করে সঠিক পাস-কি দিন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।');
  }

  const keyData = keySnap.data() as PassKeyRecord;
  if (keyData.status === 'used') {
    throw new Error('এই পাস-কি টি ইতিমধ্যে ব্যবহার হয়ে গেছে। নতুন পাস-কি নিন।');
  }
  if (keyData.status === 'revoked') {
    throw new Error('এই পাস-কি টি বাতিল করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।');
  }

  const passType = resolvePassKeyType(keyData);
  const durationDays = Math.max(
    1,
    Math.min(365, Math.round(Number(keyData.durationDays) || PRO_ONE_MONTH_DAYS))
  );
  const expiresAt = Timestamp.fromMillis(Date.now() + durationDays * 24 * 60 * 60 * 1000);

  const batch = writeBatch(db);
  batch.update(keyRef, {
    status: 'used',
    usedByUid: user.uid,
    usedByEmail: (user.email || '').toLowerCase(),
    usedAt: serverTimestamp(),
  });
  if (passType === 'video') {
    batch.update(userRef, {
      videoPlan: 'pro',
      videoExpiresAt: expiresAt,
      videoStartedAt: serverTimestamp(),
      lastVideoPassKeyCode: code,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(userRef, {
      plan: 'pro',
      proExpiresAt: expiresAt,
      proStartedAt: serverTimestamp(),
      lastPassKeyCode: code,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `passKeys/${code}`);
  }

  await invalidateServerProCache(user.uid);
  const updated = await fetchUserProfile(user.uid);
  if (!updated) {
    throw new Error('স্ট্যাটাস আপডেট হয়েছে, কিন্তু প্রোফাইল লোড করতে সমস্যা হয়েছে।');
  }
  return { profile: updated, daysAdded: durationDays, passType };
}

// =========================================================================
// ADMIN FUNCTIONS (royutpol3@gmail.com ONLY — enforced by firestore.rules)
// =========================================================================

export async function adminCreatePassKey(
  adminUid: string,
  note: string,
  priceBdt = 99,
  customCode?: string,
  durationDays = PRO_ONE_MONTH_DAYS,
  passType: PassKeyPlanType = 'metadata'
): Promise<PassKeyRecord> {
  const code = customCode ? normalizePassKeyCode(customCode) : generateRandomPassKey();
  if (code.length < 6 || code.length > 32) {
    throw new Error('পাস-কি কমপক্ষে ৬ অক্ষরের হতে হবে (A-Z, 0-9, হাইফেন)।');
  }
  const safeDuration = Math.max(1, Math.min(365, Math.round(Number(durationDays) || PRO_ONE_MONTH_DAYS)));
  const path = `passKeys/${code}`;
  const ref = doc(db, 'passKeys', code);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('এই পাস-কি টি ইতিমধ্যে তৈরি আছে। অন্য একটি কোড ব্যবহার করুন।');
    }
    const payload = {
      code,
      durationDays: safeDuration,
      priceBdt: Math.max(0, Math.min(100000, Math.round(priceBdt))),
      status: 'active' as const,
      passType,
      note: note.trim().slice(0, 200),
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
      usedByUid: null,
      usedByEmail: null,
      usedAt: null,
    };
    await setDoc(ref, payload);
    const saved = await getDoc(ref);
    return saved.data() as PassKeyRecord;
  } catch (err) {
    if (err instanceof Error && err.message.includes('ইতিমধ্যে')) throw err;
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminListPassKeys(): Promise<PassKeyRecord[]> {
  const path = 'passKeys';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PassKeyRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function invalidateServerProCache(uid: string): Promise<void> {
  if (!uid) return;
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/admin/invalidate-pro-cache', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ uid }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(1500) : undefined,
    });
  } catch {
    // Non-fatal: Firestore update already persisted; cache expires within 5s
  }
}

export async function adminUpdatePassKeyStatus(
  code: string,
  status: 'active' | 'revoked'
): Promise<void> {
  const path = `passKeys/${code}`;
  try {
    await updateDoc(doc(db, 'passKeys', code), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDisablePassKey(
  passKey: PassKeyRecord
): Promise<{ downgradedUser: boolean; targetEmail: string | null; activeNewerKey: boolean }> {
  const keyPath = `passKeys/${passKey.code}`;
  const keyRef = doc(db, 'passKeys', passKey.code);

  if (!passKey.usedByUid) {
    try {
      await updateDoc(keyRef, { status: 'revoked' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, keyPath);
    }
    return { downgradedUser: false, targetEmail: null, activeNewerKey: false };
  }

  const passType = resolvePassKeyType(passKey);
  const userRef = doc(db, 'users', passKey.usedByUid);
  let userExists = false;
  let userEmail: string | null = passKey.usedByEmail;
  let isUsingThisKey = true;

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      userExists = true;
      const data = userSnap.data() as UserProfile;
      userEmail = data.email || passKey.usedByEmail;
      if (passType === 'video') {
        isUsingThisKey = !data.lastVideoPassKeyCode || data.lastVideoPassKeyCode === passKey.code;
      } else {
        isUsingThisKey = !data.lastPassKeyCode || data.lastPassKeyCode === passKey.code;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${passKey.usedByUid}`);
  }

  const batch = writeBatch(db);
  batch.update(keyRef, { status: 'revoked' });
  const shouldDowngrade = userExists && isUsingThisKey;
  if (shouldDowngrade) {
    if (passType === 'video') {
      batch.update(userRef, {
        videoPlan: 'free',
        videoExpiresAt: null,
        videoStartedAt: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        plan: 'free',
        proExpiresAt: null,
        proStartedAt: null,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, keyPath);
  }

  if (shouldDowngrade) {
    await invalidateServerProCache(passKey.usedByUid);
  }

  return {
    downgradedUser: shouldDowngrade,
    targetEmail: userEmail,
    activeNewerKey: userExists && !isUsingThisKey,
  };
}

export async function adminRestoreUsedPassKey(
  passKey: PassKeyRecord,
  days = 30
): Promise<void> {
  const keyPath = `passKeys/${passKey.code}`;
  const keyRef = doc(db, 'passKeys', passKey.code);

  if (!passKey.usedByUid) {
    await adminUpdatePassKeyStatus(passKey.code, 'active');
    return;
  }

  const passType = resolvePassKeyType(passKey);
  const userRef = doc(db, 'users', passKey.usedByUid);
  let userExists = false;
  try {
    const userSnap = await getDoc(userRef);
    userExists = userSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${passKey.usedByUid}`);
  }

  const batch = writeBatch(db);
  batch.update(keyRef, { status: 'used' });
  if (userExists) {
    const expiresAt = Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
    if (passType === 'video') {
      batch.update(userRef, {
        videoPlan: 'pro',
        videoExpiresAt: expiresAt,
        videoStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        plan: 'pro',
        proExpiresAt: expiresAt,
        proStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, keyPath);
  }

  if (userExists) {
    await invalidateServerProCache(passKey.usedByUid);
  }
}

export async function adminDeletePassKey(code: string): Promise<void> {
  const path = `passKeys/${code}`;
  try {
    await deleteDoc(doc(db, 'passKeys', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function mapAdminUserDoc(docId: string, raw: Record<string, unknown>): UserProfile {
  return normalizeAdminUserDoc(docId, raw) as unknown as UserProfile;
}

export async function adminListUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const recentQ = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(300));
    const createdQ = query(collection(db, path), orderBy('createdAt', 'desc'), limit(300));
    const allQ = query(collection(db, path), limit(1000));
    const [recentRes, createdRes, allRes] = await Promise.allSettled([
      getDocs(recentQ),
      getDocs(createdQ),
      getDocs(allQ),
    ]);
    const lists: UserProfile[][] = [];
    if (allRes.status === 'fulfilled') {
      lists.push(allRes.value.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>)));
    }
    if (recentRes.status === 'fulfilled') {
      lists.push(recentRes.value.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>)));
    }
    if (createdRes.status === 'fulfilled') {
      lists.push(createdRes.value.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>)));
    }
    if (lists.length === 0) {
      const reason =
        allRes.status === 'rejected'
          ? allRes.reason
          : recentRes.status === 'rejected'
            ? recentRes.reason
            : (createdRes as PromiseRejectedResult).reason;
      throw reason;
    }
    const today = getTodayDhaka();
    return sortAdminUsersList(mergeAdminUserSnapshots(lists, today), 'recent', today);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeAdminUsers(
  onUpdate: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const recentQ = query(collection(db, 'users'), orderBy('updatedAt', 'desc'), limit(300));
  const createdQ = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(300));
  const allQ = query(collection(db, 'users'), limit(1000));
  let recentDocs: UserProfile[] = [];
  let createdDocs: UserProfile[] = [];
  let allDocs: UserProfile[] = [];
  let hasRecent = false;
  let hasCreated = false;
  let hasAll = false;
  let recentFailed = false;
  let createdFailed = false;
  let allFailed = false;

  const emitMerged = () => {
    if (!hasRecent && !hasCreated && !hasAll) return;
    const today = getTodayDhaka();
    const merged = mergeAdminUserSnapshots([allDocs, recentDocs, createdDocs], today);
    onUpdate(sortAdminUsersList(merged, 'recent', today));
  };

  const maybeNotifyError = (err: unknown) => {
    if ((allFailed || !hasAll) && (recentFailed || !hasRecent) && (createdFailed || !hasCreated)) {
      onError?.(err);
    }
  };

  const unsubRecent = onSnapshot(
    recentQ,
    (snap) => {
      recentDocs = snap.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>));
      hasRecent = true;
      recentFailed = false;
      emitMerged();
    },
    (err) => {
      recentFailed = true;
      console.warn('Admin recent users live sync warning:', err);
      maybeNotifyError(err);
    }
  );

  const unsubCreated = onSnapshot(
    createdQ,
    (snap) => {
      createdDocs = snap.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>));
      hasCreated = true;
      createdFailed = false;
      emitMerged();
    },
    (err) => {
      createdFailed = true;
      console.warn('Admin newly created users live sync warning:', err);
      maybeNotifyError(err);
    }
  );

  const unsubAll = onSnapshot(
    allQ,
    (snap) => {
      allDocs = snap.docs.map((d) => mapAdminUserDoc(d.id, d.data() as Record<string, unknown>));
      hasAll = true;
      allFailed = false;
      emitMerged();
    },
    (err) => {
      allFailed = true;
      console.warn('Admin all users live sync warning:', err);
      maybeNotifyError(err);
    }
  );

  return () => {
    unsubRecent();
    unsubCreated();
    unsubAll();
  };
}

export async function adminEnsureUserProfileRecord(
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    const normalizedEmail = (email || '').trim().toLowerCase();
    const safeName = (displayName || normalizedEmail.split('@')[0] || 'Contributor')
      .trim()
      .slice(0, 120);
    await setDoc(ref, {
      uid,
      email: normalizedEmail.length >= 3 ? normalizedEmail : 'unknown@user.local',
      displayName: safeName,
      plan: 'free',
      proExpiresAt: null,
      proStartedAt: null,
      videoPlan: 'free',
      videoExpiresAt: null,
      videoStartedAt: null,
      lastVideoPassKeyCode: null,
      dailyUsageDate: getTodayDhaka(),
      dailyUsageCount: 0,
      dailyMetadataCount: 0,
      dailyPromptCount: 0,
      dailyTrackerCount: 0,
      dailyTrendsCount: 0,
      dailyCheckerCount: 0,
      lastUsageResetAt: serverTimestamp(),
      monthlyVideoMonth: getCurrentMonthDhaka(),
      monthlyVideoCount: 0,
      lastVideoResetAt: serverTimestamp(),
      totalJobsCompleted: 0,
      lastPassKeyCode: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminGrantUserPro(
  uid: string,
  days = 30,
  _existingUser?: Pick<UserProfile, 'plan' | 'proExpiresAt' | 'proStartedAt'>
): Promise<void> {
  const path = `users/${uid}`;
  const expiresAt = Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
  try {
    await updateDoc(doc(db, 'users', uid), {
      plan: 'pro',
      proExpiresAt: expiresAt,
      proStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminRevokeUserPro(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      plan: 'free',
      proExpiresAt: null,
      proStartedAt: null,
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminGrantUserVideoPro(
  uid: string,
  days = PRO_VIDEO_DEFAULT_DAYS,
  _existingUser?: Pick<UserProfile, 'videoPlan' | 'videoExpiresAt' | 'videoStartedAt'>
): Promise<void> {
  const path = `users/${uid}`;
  const expiresAt = Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
  try {
    await updateDoc(doc(db, 'users', uid), {
      videoPlan: 'pro',
      videoExpiresAt: expiresAt,
      videoStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminRevokeUserVideoPro(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      videoPlan: 'free',
      videoExpiresAt: null,
      videoStartedAt: null,
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminResetUserDailyQuota(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyUsageDate: getTodayDhaka(),
      dailyUsageCount: 0,
      dailyMetadataCount: 0,
      dailyPromptCount: 0,
      dailyTrackerCount: 0,
      dailyTrendsCount: 0,
      dailyCheckerCount: 0,
      lastUsageResetAt: serverTimestamp(),
      monthlyVideoMonth: getCurrentMonthDhaka(),
      monthlyVideoCount: 0,
      lastVideoResetAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function deleteUserAdobeTrackerDocs(uid: string): Promise<number> {
  const trackerPath = `users/${uid}/adobeTracker`;
  let deleted = 0;
  try {
    for (let round = 0; round < 10; round++) {
      const q = query(collection(db, 'users', uid, 'adobeTracker'), limit(400));
      const snap = await getDocs(q);
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += snap.size;
      if (snap.size < 400) break;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, trackerPath);
  }
  return deleted;
}

export async function adminClearUserHistory(
  uid: string
): Promise<{ deletedTrackerCount: number }> {
  const path = `users/${uid}`;
  const deletedTrackerCount = await deleteUserAdobeTrackerDocs(uid);
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyUsageDate: getTodayDhaka(),
      dailyUsageCount: 0,
      dailyMetadataCount: 0,
      dailyPromptCount: 0,
      dailyTrackerCount: 0,
      dailyTrendsCount: 0,
      dailyCheckerCount: 0,
      lastUsageResetAt: serverTimestamp(),
      monthlyVideoMonth: getCurrentMonthDhaka(),
      monthlyVideoCount: 0,
      lastVideoResetAt: serverTimestamp(),
      totalJobsCompleted: 0,
      lastPassKeyCode: null,
      lastVideoPassKeyCode: null,
      activityDate: getTodayDhaka(),
      activityMetadataToday: 0,
      activityPromptToday: 0,
      activitySeoToday: 0,
      activityTrackerToday: 0,
      activityMotionToday: 0,
      activityUpscaleToday: 0,
      activityTrendsToday: 0,
      activityCalendarToday: 0,
      activityCheckerToday: 0,
      updatedAt: serverTimestamp(),
    });
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return { deletedTrackerCount };
}

export async function adminDeleteUserAccount(
  uid: string,
  adminUid: string
): Promise<{ deletedTrackerCount: number }> {
  if (!uid || uid === adminUid) {
    throw new Error('নিজের অ্যাডমিন অ্যাকাউন্ট ডিলিট করা যাবে না।');
  }
  const path = `users/${uid}`;
  let deletedTrackerCount = 0;
  try {
    deletedTrackerCount = await deleteUserAdobeTrackerDocs(uid);
  } catch (trackerErr) {
    console.warn('Tracker cleanup skipped during account delete:', trackerErr);
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  // Best-effort cleanup of online presence heartbeat so deleted user is not resurrected by stale presence
  try {
    await deleteDoc(doc(db, 'presence', uid));
  } catch {
    // Non-fatal
  }
  await invalidateServerProCache(uid);
  return { deletedTrackerCount };
}

export async function adminClearInactivePassKeys(codes: string[]): Promise<number> {
  if (codes.length === 0) return 0;
  let deleted = 0;
  try {
    for (let i = 0; i < codes.length; i += 400) {
      const slice = codes.slice(i, i + 400);
      const batch = writeBatch(db);
      slice.forEach((code) => batch.delete(doc(db, 'passKeys', code)));
      await batch.commit();
      deleted += slice.length;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'passKeys');
  }
  return deleted;
}

