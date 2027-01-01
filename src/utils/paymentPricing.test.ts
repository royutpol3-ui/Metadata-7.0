import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildWhatsAppHelpUrl,
  calcMultiMonthSavings,
  clampDurationDays,
  clampPriceBdt,
  extractWhatsAppFromNote,
  isLikelyVideoPassKey,
  normalizePaymentPricing,
  normalizeWhatsAppDigits,
  type PaymentPricingShape,
  PRO_ONE_MONTH_DAYS,
  PRO_SIX_MONTH_DAYS,
  PRO_VIDEO_DEFAULT_DAYS,
  PRO_VIDEO_DEFAULT_PRICE_BDT,
  resolvePassKeyType,
  resolveSixMonthDurationDays,
  resolveSixMonthPriceBdt,
  resolveVideoDurationDays,
  resolveVideoPriceBdt,
  resolveVideoSixMonthDurationDays,
  resolveVideoSixMonthPriceBdt,
} from './paymentPricing';

const DEFAULTS: PaymentPricingShape = {
  bkashNumber: '01XXXXXXXXX',
  nagadNumber: '01XXXXXXXXX',
  rocketNumber: '01XXXXXXXXX',
  priceBdt: 99,
  durationDays: PRO_ONE_MONTH_DAYS,
  videoPriceBdt: PRO_VIDEO_DEFAULT_PRICE_BDT,
  videoDurationDays: PRO_VIDEO_DEFAULT_DAYS,
  contactNote: 'note',
  whatsappNumber: '',
};

describe('paymentPricing helpers', () => {
  it('keeps existing Pro defaults and populates missing Video Pro fields', () => {
    const normalized = normalizePaymentPricing(
      {
        bkashNumber: ' 01700000000 ',
        priceBdt: 99,
        durationDays: 30,
      },
      DEFAULTS
    );
    assert.equal(normalized.bkashNumber, '01700000000');
    assert.equal(normalized.priceBdt, 99);
    assert.equal(normalized.durationDays, 30);
    assert.equal(normalized.sixMonthPriceBdt, 99 * 6);
    assert.equal(normalized.sixMonthDurationDays, PRO_SIX_MONTH_DAYS);
    assert.equal(normalized.videoPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT);
    assert.equal(normalized.videoDurationDays, PRO_VIDEO_DEFAULT_DAYS);
    assert.equal(normalized.videoSixMonthPriceBdt, PRO_VIDEO_DEFAULT_PRICE_BDT * 6);
    assert.equal(normalized.videoSixMonthDurationDays, PRO_SIX_MONTH_DAYS);
    assert.equal(normalized.whatsappNumber, '');
  });

  it('preserves owner-configured higher Video Pro price and duration', () => {
    const normalized = normalizePaymentPricing(
      {
        priceBdt: 99,
        durationDays: 30,
        videoPriceBdt: 350,
        videoDurationDays: 45,
        whatsappNumber: '01712345678',
      },
      DEFAULTS
    );
    assert.equal(normalized.priceBdt, 99);
    assert.equal(resolveVideoPriceBdt(normalized), 350);
    assert.equal(resolveVideoDurationDays(normalized), 45);
    assert.equal(normalized.whatsappNumber, '01712345678');
  });

  it('resolves and saves 6-month Video Pro (Super Pro) pricing and multi-month savings', () => {
    const fallback = normalizePaymentPricing({ videoPriceBdt: 300 }, DEFAULTS);
    assert.equal(resolveVideoSixMonthPriceBdt(fallback), 1800);
    assert.equal(resolveVideoSixMonthDurationDays(fallback), PRO_SIX_MONTH_DAYS);

    const custom = normalizePaymentPricing(
      {
        videoPriceBdt: 300,
        videoSixMonthPriceBdt: 1500,
        videoSixMonthDurationDays: 185,
      },
      DEFAULTS
    );
    assert.equal(resolveVideoSixMonthPriceBdt(custom), 1500);
    assert.equal(resolveVideoSixMonthDurationDays(custom), 185);

    const savings = calcMultiMonthSavings(300, 1500, 6);
    assert.equal(savings.isCheaper, true);
    assert.equal(savings.amount, 300);
    assert.equal(savings.percent, 17);

    const moreExpensive = calcMultiMonthSavings(300, 2000, 6);
    assert.equal(moreExpensive.isCheaper, false);
    assert.equal(moreExpensive.isMoreExpensive, true);
    assert.equal(moreExpensive.extra, 200);
  });

  it('resolves and saves 6-month Metadata Pro pricing and duration', () => {
    const fallback = normalizePaymentPricing({ priceBdt: 100 }, DEFAULTS);
    assert.equal(resolveSixMonthPriceBdt(fallback), 600);
    assert.equal(resolveSixMonthDurationDays(fallback), PRO_SIX_MONTH_DAYS);

    const custom = normalizePaymentPricing(
      {
        priceBdt: 100,
        sixMonthPriceBdt: 445,
        sixMonthDurationDays: 180,
      },
      DEFAULTS
    );
    assert.equal(resolveSixMonthPriceBdt(custom), 445);
    assert.equal(resolveSixMonthDurationDays(custom), 180);

    const savings = calcMultiMonthSavings(100, 445, 6);
    assert.equal(savings.isCheaper, true);
    assert.equal(savings.amount, 155);
  });

  it('clamps invalid or out-of-range prices and durations safely', () => {
    assert.equal(clampPriceBdt(-50, 99), 0);
    assert.equal(clampPriceBdt(999999, 99), 100000);
    assert.equal(clampPriceBdt('', 290), 290);
    assert.equal(clampPriceBdt('abc', 290), 290);
    assert.equal(clampDurationDays(0, 30), 1);
    assert.equal(clampDurationDays(500, 30), 365);
    assert.equal(clampDurationDays('', 30), 30);
  });

  it('distinguishes Video Pro pass-keys from regular 1m and 6m Pro pass-keys', () => {
    assert.equal(isLikelyVideoPassKey(99, 30, 99), false);
    assert.equal(isLikelyVideoPassKey(445, PRO_SIX_MONTH_DAYS, 99), false);
    assert.equal(isLikelyVideoPassKey(290, 30, 99), true);
    assert.equal(isLikelyVideoPassKey(350, 45, 99), true);
    assert.equal(resolvePassKeyType({ passType: 'video' }), 'video');
    assert.equal(resolvePassKeyType({ passType: 'metadata' }), 'metadata');
    assert.equal(resolvePassKeyType({}), 'metadata');
  });

  it('normalizes BD WhatsApp numbers and builds safe wa.me links', () => {
    assert.equal(normalizeWhatsAppDigits('01712-345678'), '8801712345678');
    assert.equal(normalizeWhatsAppDigits('+880 1712 345678'), '8801712345678');
    assert.equal(normalizeWhatsAppDigits('01XXXXXXXXX'), '');
    assert.equal(extractWhatsAppFromNote('সাপোর্ট: 01711-223344'), '8801711223344');
    const url = buildWhatsAppHelpUrl({ whatsappNumber: '01712345678' }, 'Test help');
    assert.ok(url?.startsWith('https://wa.me/8801712345678?text='));
    assert.equal(buildWhatsAppHelpUrl({ whatsappNumber: '', contactNote: 'no phone' }), null);
  });
});
