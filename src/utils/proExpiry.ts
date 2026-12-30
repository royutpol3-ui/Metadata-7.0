const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export interface DetailedProCountdown {
  isActive: boolean;
  isExpired: boolean;
  hasStartDate: boolean;
  startDateLabel: string | null;
  expiryDateLabel: string;
  expiryDateTimeLabel: string;
  totalDays: number | null;
  elapsedDays: number | null;
  remainingDays: number;
  remainingHours: number;
  remainingMinutes: number;
  remainingSummaryBn: string;
  progressPercent: number | null;
}

function formatDhakaDate(ms: number): string {
  return new Date(ms).toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Dhaka',
  });
}

function formatDhakaDateTime(ms: number): string {
  return new Date(ms).toLocaleString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  });
}

export function computeDetailedProCountdown(
  startedAtMs: number | null | undefined,
  expiresAtMs: number | null | undefined,
  nowMs: number = Date.now()
): DetailedProCountdown | null {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return null;
  }

  const remainingMs = expiresAtMs - nowMs;
  const isActive = remainingMs > 0;
  const isExpired = !isActive;

  const remainingDays = isActive ? Math.ceil(remainingMs / DAY_MS) : 0;
  const wholeDays = isActive ? Math.floor(remainingMs / DAY_MS) : 0;
  const remAfterDays = isActive ? remainingMs % DAY_MS : 0;
  const remainingHours = isActive ? Math.floor(remAfterDays / HOUR_MS) : 0;
  const remainingMinutes = isActive ? Math.max(0, Math.floor((remAfterDays % HOUR_MS) / MINUTE_MS)) : 0;

  let remainingSummaryBn = 'মেয়াদ শেষ';
  if (isActive) {
    if (remainingMs < DAY_MS) {
      if (remainingHours >= 1) {
        remainingSummaryBn =
          remainingMinutes > 0
            ? `${remainingHours} ঘণ্টা ${remainingMinutes} মিনিট বাকি`
            : `${remainingHours} ঘণ্টা বাকি`;
      } else {
        const mins = Math.max(1, Math.ceil(remainingMs / MINUTE_MS));
        remainingSummaryBn = `${mins} মিনিট বাকি`;
      }
    } else if (wholeDays >= 1 && remainingHours > 0) {
      remainingSummaryBn = `${wholeDays} দিন ${remainingHours} ঘণ্টা বাকি`;
    } else {
      remainingSummaryBn = `${remainingDays} দিন বাকি`;
    }
  }

  const expiryDateLabel = formatDhakaDate(expiresAtMs);
  const expiryDateTimeLabel = formatDhakaDateTime(expiresAtMs);

  const hasValidStart =
    typeof startedAtMs === 'number' &&
    Number.isFinite(startedAtMs) &&
    startedAtMs > 0 &&
    startedAtMs < expiresAtMs;

  if (!hasValidStart) {
    return {
      isActive,
      isExpired,
      hasStartDate: false,
      startDateLabel: null,
      expiryDateLabel,
      expiryDateTimeLabel,
      totalDays: null,
      elapsedDays: null,
      remainingDays,
      remainingHours,
      remainingMinutes,
      remainingSummaryBn,
      progressPercent: isExpired ? 100 : null,
    };
  }

  const startMs = startedAtMs;
  const totalDays = Math.max(1, Math.round((expiresAtMs - startMs) / DAY_MS));
  const rawElapsed = Math.floor(Math.max(0, nowMs - startMs) / DAY_MS) + 1;
  const elapsedDays = isActive ? Math.min(totalDays, Math.max(1, rawElapsed)) : totalDays;
  const progressPercent = isActive
    ? Math.min(100, Math.max(0, Math.round(((nowMs - startMs) / Math.max(1, expiresAtMs - startMs)) * 100)))
    : 100;

  return {
    isActive,
    isExpired,
    hasStartDate: true,
    startDateLabel: formatDhakaDate(startMs),
    expiryDateLabel,
    expiryDateTimeLabel,
    totalDays,
    elapsedDays,
    remainingDays,
    remainingHours,
    remainingMinutes,
    remainingSummaryBn,
    progressPercent,
  };
}

export function detectExpiredPlansToDowngrade(params: {
  plan: 'free' | 'pro';
  proExpiresAtMs: number | null;
  videoPlan?: 'free' | 'pro';
  videoExpiresAtMs: number | null;
  nowMs?: number;
}): {
  downgradePro: boolean;
  downgradeVideo: boolean;
  anyExpired: boolean;
} {
  const now = params.nowMs ?? Date.now();
  const downgradePro =
    params.plan === 'pro' &&
    (params.proExpiresAtMs === null || params.proExpiresAtMs <= now);
  const downgradeVideo =
    params.videoPlan === 'pro' &&
    (params.videoExpiresAtMs === null || params.videoExpiresAtMs <= now);
  return {
    downgradePro,
    downgradeVideo,
    anyExpired: downgradePro || downgradeVideo,
  };
}

export function getNextProExpiryTimestampMs(params: {
  plan: 'free' | 'pro';
  proExpiresAtMs: number | null;
  videoPlan?: 'free' | 'pro';
  videoExpiresAtMs: number | null;
  nowMs?: number;
}): number | null {
  const now = params.nowMs ?? Date.now();
  const candidates: number[] = [];
  if (params.plan === 'pro' && params.proExpiresAtMs !== null && params.proExpiresAtMs > now) {
    candidates.push(params.proExpiresAtMs);
  }
  if (
    params.videoPlan === 'pro' &&
    params.videoExpiresAtMs !== null &&
    params.videoExpiresAtMs > now
  ) {
    candidates.push(params.videoExpiresAtMs);
  }
  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}
