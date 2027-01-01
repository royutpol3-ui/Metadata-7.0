import {
  collection,
  deleteDoc,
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
import { evaluateMonthlyVideoAllowance } from '../utils/quotaTracking';
import {
  computeDetailedProCountdown,
  detectExpiredPlansToDowngrade,
  type DetailedProCountdown,
} from '../utils/proExpiry';
import {
  computeEffectiveUserActivitySummary,
  detectLegacyProfileRepairNeeds,
  mergeAdminUserSnapshots,
  sortAdminUsersList,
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
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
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
  uid: string,
  profile: UserProfile | null,
  tool: ActivityToolKey,
  delta = 1
): Promise<boolean> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return false;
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

export async function recordLocalVideoUsage(
  uid: string,
  _profile: UserProfile,
  quotaLimits?: FreeQuotaSettingsShape
): Promise<{
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  totalJobsCompleted: number;
} | null> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return null;
  const currentMonth = getCurrentMonthDhaka();
  const today = getTodayDhaka();
  const userRef = doc(db, 'users', uid);
  const quotasRef = doc(db, 'settings', 'quotas');

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, quotasSnap] = await Promise.all([tx.get(userRef), tx.get(quotasRef)]);
      if (!userSnap.exists()) return null;
      const live = userSnap.data() as UserProfile;

      let videoLimit = quotaLimits?.freeMonthlyVideoLimit ?? MONTHLY_FREE_VIDEO_LIMIT;
      if (quotasSnap.exists()) {
        const qData = quotasSnap.data() as {
          freeMonthlyVideoLimit?: unknown;
          featureMotionEnabled?: unknown;
        };
        if (qData.featureMotionEnabled === false) {
          return null;
        }
        if (typeof qData.freeMonthlyVideoLimit === 'number' && Number.isFinite(qData.freeMonthlyVideoLimit)) {
          videoLimit = clampQuotaLimit(qData.freeMonthlyVideoLimit, videoLimit);
        }
      }

      const safeInt = (v: unknown): number => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
      };
      const prevTotal = safeInt(live.totalJobsCompleted);
      const nextTotal = prevTotal + 1;
      const prevMotionToday = safeInt(live.activityMotionToday);

      const effectiveActivityToday =
        live.activityDate && live.activityDate > today ? live.activityDate : today;
      const activityUpdate: Record<string, unknown> =
        live.activityDate === effectiveActivityToday
          ? {
              activityDate: effectiveActivityToday,
              lastToolUsed: 'motion',
              lastToolUsedAt: serverTimestamp(),
              activityMotionToday: prevMotionToday + 1,
            }
          : {
              activityDate: effectiveActivityToday,
              lastToolUsed: 'motion',
              lastToolUsedAt: serverTimestamp(),
              activityMetadataToday: 0,
              activityPromptToday: 0,
              activitySeoToday: 0,
              activityTrackerToday: 0,
              activityMotionToday: 1,
              activityUpscaleToday: 0,
              activityTrendsToday: 0,
              activityCalendarToday: 0,
              activityCheckerToday: 0,
            };

      const isVideoPro =
        live.videoPlan === 'pro' &&
        Boolean(live.videoExpiresAt && live.videoExpiresAt.toMillis() > Date.now());
      if (isVideoPro) {
        tx.update(userRef, {
          totalJobsCompleted: nextTotal,
          ...activityUpdate,
          updatedAt: serverTimestamp(),
        });
        return {
          monthlyVideoMonth: live.monthlyVideoMonth || currentMonth,
          monthlyVideoCount: safeInt(live.monthlyVideoCount),
          totalJobsCompleted: nextTotal,
        };
      }

      const videoEval = evaluateMonthlyVideoAllowance({
        currentMonthDhaka: currentMonth,
        monthlyVideoMonth: live.monthlyVideoMonth ?? '',
        monthlyVideoCount: safeInt(live.monthlyVideoCount),
        videoLimit,
        inFlightCount: 0,
      });
      const shouldReset = videoEval.shouldResetMonth;
      const effectiveUsed = videoEval.effectiveUsed;
      if (!videoEval.allowed) {
        return null;
      }

      if (shouldReset) {
        tx.update(userRef, {
          monthlyVideoMonth: currentMonth,
          monthlyVideoCount: 1,
          lastVideoResetAt: serverTimestamp(),
          totalJobsCompleted: nextTotal,
          ...activityUpdate,
          updatedAt: serverTimestamp(),
        });
        return {
          monthlyVideoMonth: currentMonth,
          monthlyVideoCount: 1,
          totalJobsCompleted: nextTotal,
        };
      }

      const nextVideoCount = effectiveUsed + 1;
      tx.update(userRef, {
        monthlyVideoMonth: live.monthlyVideoMonth!,
        monthlyVideoCount: nextVideoCount,
        totalJobsCompleted: nextTotal,
        ...activityUpdate,
        updatedAt: serverTimestamp(),
      });
      return {
        monthlyVideoMonth: live.monthlyVideoMonth!,
        monthlyVideoCount: nextVideoCount,
        totalJobsCompleted: nextTotal,
      };
    });
  } catch (err) {
    console.warn('Local video usage update failed:', err);
    return null;
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    const repairFields = detectLegacyProfileRepairNeeds(existing);
    if (repairFields.length > 0) {
      const repairPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      for (const f of repairFields) {
        if (f === 'displayName') {
          repairPatch.displayName = (user.displayName || user.email?.split('@')[0] || 'Contributor').slice(0, 120);
        } else if (f === 'plan') {
          repairPatch.plan = 'free';
        } else if (f === 'proExpiresAt' || f === 'lastPassKeyCode' || f === 'lastVideoPassKeyCode') {
          repairPatch[f] = null;
        } else if (f === 'dailyUsageDate') {
          repairPatch.dailyUsageDate = getTodayDhaka();
        } else if (f === 'monthlyVideoMonth') {
          repairPatch.monthlyVideoMonth = getCurrentMonthDhaka();
        } else if (f === 'activityDate') {
          repairPatch.activityDate = getTodayDhaka();
        } else if (f === 'dailyUsageCount' || f === 'totalJobsCompleted') {
          repairPatch[f] = 0;
        } else if (f === 'lastUsageResetAt' || f === 'createdAt') {
          repairPatch[f] = serverTimestamp();
        }
      }
      try {
        await updateDoc(ref, repairPatch);
        const repairedSnap = await getDoc(ref);
        if (repairedSnap.exists()) {
          return repairedSnap.data() as UserProfile;
        }
      } catch {
        // Return existing doc cleanly if repair is unnecessary or already applied concurrently
      }
    }
    return existing;
  }

  const today = getTodayDhaka();
  const newProfile = {
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    displayName: (user.displayName || user.email?.split('@')[0] || 'Contributor').slice(0, 120),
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
    monthlyVideoMonth: getCurrentMonthDhaka(),
    monthlyVideoCount: 0,
    lastVideoResetAt: serverTimestamp(),
    totalJobsCompleted: 0,
    lastPassKeyCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, newProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  try {
    const created = await getDoc(ref);
    if (!created.exists()) {
      throw new Error('প্রোফাইল তৈরি করার পর পাওয়া যায়নি।');
    }
    return created.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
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

export async function adminListUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const recentQ = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(300));
    const allQ = query(collection(db, path), limit(1000));
    const [recentRes, allRes] = await Promise.allSettled([getDocs(recentQ), getDocs(allQ)]);
    const lists: UserProfile[][] = [];
    if (recentRes.status === 'fulfilled') {
      lists.push(recentRes.value.docs.map((d) => d.data() as UserProfile));
    }
    if (allRes.status === 'fulfilled') {
      lists.push(allRes.value.docs.map((d) => d.data() as UserProfile));
    }
    if (lists.length === 0) {
      const reason = recentRes.status === 'rejected' ? recentRes.reason : (allRes as PromiseRejectedResult).reason;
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
  const allQ = query(collection(db, 'users'), limit(1000));
  let recentDocs: UserProfile[] = [];
  let allDocs: UserProfile[] = [];
  let hasRecent = false;
  let hasAll = false;
  let recentFailed = false;
  let allFailed = false;

  const emitMerged = () => {
    if (!hasRecent && !hasAll) return;
    const today = getTodayDhaka();
    const merged = mergeAdminUserSnapshots([allDocs, recentDocs], today);
    onUpdate(sortAdminUsersList(merged, 'recent', today));
  };

  const unsubRecent = onSnapshot(
    recentQ,
    (snap) => {
      recentDocs = snap.docs.map((d) => d.data() as UserProfile);
      hasRecent = true;
      recentFailed = false;
      emitMerged();
    },
    (err) => {
      recentFailed = true;
      console.warn('Admin recent users live sync warning:', err);
      if (allFailed || !hasAll) {
        onError?.(err);
      }
    }
  );

  const unsubAll = onSnapshot(
    allQ,
    (snap) => {
      allDocs = snap.docs.map((d) => d.data() as UserProfile);
      hasAll = true;
      allFailed = false;
      emitMerged();
    },
    (err) => {
      allFailed = true;
      console.warn('Admin all users live sync warning:', err);
      if (recentFailed || !hasRecent) {
        onError?.(err);
      }
    }
  );

  return () => {
    unsubRecent();
    unsubAll();
  };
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
  const deletedTrackerCount = await deleteUserAdobeTrackerDocs(uid);
  try {
    await deleteDoc(doc(db, 'users', uid));
    await invalidateServerProCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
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

