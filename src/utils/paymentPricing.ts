export const PRO_ONE_MONTH_DAYS = 30;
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
  videoPriceBdt?: number;
  videoDurationDays?: number;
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

export function resolveVideoPriceBdt(settings: { videoPriceBdt?: number } | null | undefined): number {
  return clampPriceBdt(settings?.videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
}

export function resolveVideoDurationDays(
  settings: { videoDurationDays?: number } | null | undefined
): number {
  return clampDurationDays(settings?.videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);
}

export function normalizePaymentPricing<T extends PaymentPricingShape>(
  raw: Partial<T> | null | undefined,
  defaults: T
): T {
  const src: Partial<T> = raw ?? {};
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
    priceBdt: clampPriceBdt(src.priceBdt, defaults.priceBdt),
    durationDays: clampDurationDays(src.durationDays, defaults.durationDays),
    videoPriceBdt: clampPriceBdt(
      src.videoPriceBdt,
      defaults.videoPriceBdt ?? PRO_VIDEO_DEFAULT_PRICE_BDT
    ),
    videoDurationDays: clampDurationDays(
      src.videoDurationDays,
      defaults.videoDurationDays ?? PRO_VIDEO_DEFAULT_DAYS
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
  message = 'হ্যালো! Roy Metadata Pro নিয়ে আমার একটু সাহায্য দরকার।'
): string | null {
  const digits =
    normalizeWhatsAppDigits(settings?.whatsappNumber) ||
    extractWhatsAppFromNote(settings?.contactNote);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
