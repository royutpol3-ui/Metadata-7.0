export const PRO_ONE_MONTH_DAYS = 30;
export const PRO_TWO_MONTH_DAYS = 60;
export const PRO_SIX_MONTH_DAYS = 180;
export const PRO_SIX_MONTH_PRICE_BDT = 445;
export const PRO_VIDEO_DEFAULT_DAYS = 30;
export const PRO_VIDEO_DEFAULT_PRICE_BDT = 290;

export interface PaymentPricingShape {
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
}

export type PassKeyPlanType = 'metadata' | 'video';

export function clampPriceBdt(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || value === '' || value === null || value === undefined) {
    return fallback;
  }
  return Math.max(0, Math.min(100000, Math.round(n)));
}

export function clampDurationDays(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || value === '' || value === null || value === undefined) {
    return fallback;
  }
  return Math.max(1, Math.min(365, Math.round(n)));
}

export function resolveTwoMonthPriceBdt(
  settings: { priceBdt?: number; twoMonthPriceBdt?: number } | null | undefined
): number {
  const oneMonth = clampPriceBdt(settings?.priceBdt, 99);
  return clampPriceBdt(settings?.twoMonthPriceBdt, Math.min(100000, oneMonth * 2));
}

export function resolveTwoMonthDurationDays(
  settings: { twoMonthDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.twoMonthDurationDays, PRO_TWO_MONTH_DAYS);
}

export function resolveSixMonthPriceBdt(
  settings: { priceBdt?: number; sixMonthPriceBdt?: number } | null | undefined
): number {
  const oneMonth = clampPriceBdt(settings?.priceBdt, 99);
  return clampPriceBdt(settings?.sixMonthPriceBdt, Math.min(100000, oneMonth * 6));
}

export function resolveSixMonthDurationDays(
  settings: { sixMonthDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.sixMonthDurationDays, PRO_SIX_MONTH_DAYS);
}

export function resolveVideoPriceBdt(settings: { videoPriceBdt?: number } | null | undefined): number {
  return clampPriceBdt(settings?.videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
}

export function resolveVideoDurationDays(
  settings: { videoDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);
}

export function resolveVideoTwoMonthPriceBdt(
  settings: { videoPriceBdt?: number; videoTwoMonthPriceBdt?: number } | null | undefined
): number {
  const oneMonth = resolveVideoPriceBdt(settings);
  return clampPriceBdt(settings?.videoTwoMonthPriceBdt, Math.min(100000, oneMonth * 2));
}

export function resolveVideoTwoMonthDurationDays(
  settings: { videoTwoMonthDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.videoTwoMonthDurationDays, PRO_TWO_MONTH_DAYS);
}

export function resolveVideoSixMonthPriceBdt(
  settings: { videoPriceBdt?: number; videoSixMonthPriceBdt?: number } | null | undefined
): number {
  const oneMonth = resolveVideoPriceBdt(settings);
  return clampPriceBdt(settings?.videoSixMonthPriceBdt, Math.min(100000, oneMonth * 6));
}

export function resolveVideoSixMonthDurationDays(
  settings: { videoSixMonthDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.videoSixMonthDurationDays, PRO_SIX_MONTH_DAYS);
}

export function calcMultiMonthSavings(
  oneMonthPrice: number,
  bundlePrice: number,
  months: number
): { amount: number; percent: number; isCheaper: boolean; isMoreExpensive: boolean; extra: number } {
  const safeMonths = Math.max(1, Math.round(months));
  const baseline = Math.max(0, Math.round(oneMonthPrice) * safeMonths);
  const actual = Math.max(0, Math.round(bundlePrice));
  const diff = baseline - actual;
  if (diff > 0) {
    return {
      amount: diff,
      percent: baseline > 0 ? Math.round((diff / baseline) * 100) : 0,
      isCheaper: true,
      isMoreExpensive: false,
      extra: 0,
    };
  }
  return {
    amount: 0,
    percent: 0,
    isCheaper: false,
    isMoreExpensive: diff < 0,
    extra: diff < 0 ? Math.abs(diff) : 0,
  };
}

export function calcTwoMonthSavings(
  oneMonthPrice: number,
  twoMonthPrice: number
): { amount: number; percent: number; isCheaper: boolean; isMoreExpensive: boolean; extra: number } {
  return calcMultiMonthSavings(oneMonthPrice, twoMonthPrice, 2);
}

export function normalizePaymentPricing<T extends PaymentPricingShape>(
  raw: Partial<T> | null | undefined,
  defaults: T
): T {
  const src: Partial<T> = raw ?? {};
  const priceBdt = clampPriceBdt(src.priceBdt, defaults.priceBdt);
  const videoPriceBdt = clampPriceBdt(
    src.videoPriceBdt,
    defaults.videoPriceBdt ?? PRO_VIDEO_DEFAULT_PRICE_BDT
  );
  const fallbackTwoMonth =
    src.twoMonthPriceBdt !== undefined
      ? defaults.twoMonthPriceBdt ?? Math.min(100000, priceBdt * 2)
      : Math.min(100000, priceBdt * 2);
  const fallbackSixMonth =
    src.sixMonthPriceBdt !== undefined
      ? defaults.sixMonthPriceBdt ?? Math.min(100000, priceBdt * 6)
      : Math.min(100000, priceBdt * 6);
  const fallbackVideoTwoMonth =
    src.videoTwoMonthPriceBdt !== undefined
      ? defaults.videoTwoMonthPriceBdt ?? Math.min(100000, videoPriceBdt * 2)
      : Math.min(100000, videoPriceBdt * 2);
  const fallbackVideoSixMonth =
    src.videoSixMonthPriceBdt !== undefined
      ? defaults.videoSixMonthPriceBdt ?? Math.min(100000, videoPriceBdt * 6)
      : Math.min(100000, videoPriceBdt * 6);

  return {
    ...defaults,
    ...src,
    bkashNumber:
      typeof src.bkashNumber === 'string'
        ? src.bkashNumber.trim().slice(0, 40)
        : defaults.bkashNumber,
    nagadNumber:
      typeof src.nagadNumber === 'string'
        ? src.nagadNumber.trim().slice(0, 40)
        : defaults.nagadNumber,
    rocketNumber:
      typeof src.rocketNumber === 'string'
        ? src.rocketNumber.trim().slice(0, 40)
        : defaults.rocketNumber,
    priceBdt,
    durationDays: clampDurationDays(src.durationDays, defaults.durationDays),
    twoMonthPriceBdt: clampPriceBdt(src.twoMonthPriceBdt, fallbackTwoMonth),
    twoMonthDurationDays: clampDurationDays(
      src.twoMonthDurationDays,
      defaults.twoMonthDurationDays ?? PRO_TWO_MONTH_DAYS
    ),
    sixMonthPriceBdt: clampPriceBdt(src.sixMonthPriceBdt, fallbackSixMonth),
    sixMonthDurationDays: clampDurationDays(
      src.sixMonthDurationDays,
      defaults.sixMonthDurationDays ?? PRO_SIX_MONTH_DAYS
    ),
    videoPriceBdt,
    videoDurationDays: clampDurationDays(
      src.videoDurationDays,
      defaults.videoDurationDays ?? PRO_VIDEO_DEFAULT_DAYS
    ),
    videoTwoMonthPriceBdt: clampPriceBdt(src.videoTwoMonthPriceBdt, fallbackVideoTwoMonth),
    videoTwoMonthDurationDays: clampDurationDays(
      src.videoTwoMonthDurationDays,
      defaults.videoTwoMonthDurationDays ?? PRO_TWO_MONTH_DAYS
    ),
    videoSixMonthPriceBdt: clampPriceBdt(src.videoSixMonthPriceBdt, fallbackVideoSixMonth),
    videoSixMonthDurationDays: clampDurationDays(
      src.videoSixMonthDurationDays,
      defaults.videoSixMonthDurationDays ?? PRO_SIX_MONTH_DAYS
    ),
    contactNote:
      typeof src.contactNote === 'string'
        ? src.contactNote.trim().slice(0, 300)
        : defaults.contactNote,
    whatsappNumber:
      typeof src.whatsappNumber === 'string'
        ? src.whatsappNumber.trim().slice(0, 40)
        : (defaults.whatsappNumber ?? ''),
  };
}

export function isLikelyVideoPassKey(
  priceBdt: number,
  durationDays: number,
  regularPriceBdt: number
): boolean {
  return priceBdt > regularPriceBdt && durationDays < PRO_SIX_MONTH_DAYS;
}

export function resolvePassKeyType(key: {
  passType?: string | null;
}): PassKeyPlanType {
  return key.passType === 'video' ? 'video' : 'metadata';
}

export function normalizeWhatsAppDigits(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return '';
  // Skip placeholder numbers like 01XXXXXXXXX (already yields <10 digits)
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  return digits;
}

export function extractWhatsAppFromNote(note: string | null | undefined): string {
  if (!note || typeof note !== 'string') return '';
  const match = note.match(/(?:\+?880?1|01)[3-9][0-9\s\-]{7,10}/);
  return match ? normalizeWhatsAppDigits(match[0]) : '';
}

export function buildWhatsAppHelpUrl(
  settings: { whatsappNumber?: string; contactNote?: string } | null | undefined,
  message = 'হ্যালো! MetaLOOM নিয়ে আমার একটু সাহায্য দরকার।'
): string | null {
  const digits =
    normalizeWhatsAppDigits(settings?.whatsappNumber) ||
    extractWhatsAppFromNote(settings?.contactNote);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
