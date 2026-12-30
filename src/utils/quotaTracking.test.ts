import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FREE_QUOTA_SETTINGS } from './quotaSettings';
import {
  canUserAccessQuotaKind,
  computeTodayActivityTotal,
  evaluateDailyQuotaAllowance,
  evaluateMonthlyVideoAllowance,
  getLiveDailyScopeLimit,
  isFeatureEnabledForKind,
  resolvePlanEntitlements,
} from './quotaTracking';

test('resolvePlanEntitlements accurately grants full access to Video Pro and Meta Pro', () => {
  const now = 1_700_000_000_000;
  const metaOnly = resolvePlanEntitlements({
    plan: 'pro',
    proExpiresAtMs: now + 86_400_000,
    videoPlan: 'free',
    videoExpiresAtMs: null,
    nowMs: now,
  });
  assert.equal(metaOnly.metadataProActive, true);
  assert.equal(metaOnly.videoProActive, false);
  assert.equal(metaOnly.hasAnyProActive, true);

  const videoOnly = resolvePlanEntitlements({
    plan: 'free',
    proExpiresAtMs: null,
    videoPlan: 'pro',
    videoExpiresAtMs: now + 86_400_000,
    nowMs: now,
  });
  assert.equal(videoOnly.metadataProActive, false);
  assert.equal(videoOnly.videoProActive, true);
  assert.equal(videoOnly.hasAnyProActive, true);

  const expired = resolvePlanEntitlements({
    plan: 'pro',
    proExpiresAtMs: now - 1000,
    videoPlan: 'pro',
    videoExpiresAtMs: now - 1000,
    nowMs: now,
  });
  assert.equal(expired.hasAnyProActive, false);
});

test('canUserAccessQuotaKind honors Control Center toggles, BYOK switch, and Video Pro all-access', () => {
  const strictLimits = { ...DEFAULT_FREE_QUOTA_SETTINGS, allowOwnKeyBypassLimits: false };

  // Video Pro user gets full access to metadata, prompt, tracker, trends, checker, AND video
  const videoProMeta = canUserAccessQuotaKind({
    quotaKind: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: true,
    usingUserKey: true,
    limits: strictLimits,
  });
  assert.equal(videoProMeta.isEntitledPro, true);
  assert.equal(videoProMeta.canBypassLimits, true);

  // Meta Pro user does NOT get unlimited video
  const metaProVideo = canUserAccessQuotaKind({
    quotaKind: 'video',
    isAdmin: false,
    metadataProActive: true,
    videoProActive: false,
    usingUserKey: true,
    limits: strictLimits,
  });
  assert.equal(metaProVideo.isEntitledPro, false);
  assert.equal(metaProVideo.canBypassLimits, false);

  // Free user with own key CANNOT bypass when strict lock is active (allowOwnKeyBypassLimits=false)
  const freeStrict = canUserAccessQuotaKind({
    quotaKind: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: true,
    limits: strictLimits,
  });
  assert.equal(freeStrict.isEntitledPro, false);
  assert.equal(freeStrict.canBypassLimits, false);

  // Free user with own key CAN bypass metadata (never video) when allowOwnKeyBypassLimits=true
  const relaxedLimits = { ...DEFAULT_FREE_QUOTA_SETTINGS, allowOwnKeyBypassLimits: true };
  const freeBypassMeta = canUserAccessQuotaKind({
    quotaKind: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: true,
    limits: relaxedLimits,
  });
  assert.equal(freeBypassMeta.isEntitledPro, false);
  assert.equal(freeBypassMeta.canBypassLimits, true);

  const freeBypassVideo = canUserAccessQuotaKind({
    quotaKind: 'video',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: true,
    limits: relaxedLimits,
  });
  assert.equal(freeBypassVideo.canBypassLimits, false);

  // Control Center feature toggle off blocks non-admin
  const disabledChecker = isFeatureEnabledForKind(
    { ...DEFAULT_FREE_QUOTA_SETTINGS, featureCheckerEnabled: false },
    'checker'
  );
  assert.equal(disabledChecker, false);
});

test('evaluateDailyQuotaAllowance resets automatically at Dhaka midnight and honors Control Center limit', () => {
  const sameDayExhausted = evaluateDailyQuotaAllowance({
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 5,
    scopeLimit: 5,
    inFlightCount: 0,
  });
  assert.equal(sameDayExhausted.shouldResetDay, false);
  assert.equal(sameDayExhausted.effectiveUsed, 5);
  assert.equal(sameDayExhausted.allowed, false);

  // Admin raises limit to 10 in Control Center -> immediately allowed!
  const sameDayRaised = evaluateDailyQuotaAllowance({
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 5,
    scopeLimit: 10,
    inFlightCount: 0,
  });
  assert.equal(sameDayRaised.allowed, true);

  // Next day -> auto resets to 0 used even if yesterday was 5/5!
  const nextDayReset = evaluateDailyQuotaAllowance({
    todayDhaka: '2026-12-31',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 5,
    scopeLimit: 5,
    inFlightCount: 0,
  });
  assert.equal(nextDayReset.shouldResetDay, true);
  assert.equal(nextDayReset.effectiveUsed, 0);
  assert.equal(nextDayReset.allowed, true);

  // Admin sets limit to 0 -> blocked even on new day!
  const limitZero = evaluateDailyQuotaAllowance({
    todayDhaka: '2026-12-31',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 0,
    scopeLimit: 0,
    inFlightCount: 0,
  });
  assert.equal(limitZero.allowed, false);
});

test('evaluateMonthlyVideoAllowance enforces Control Center monthly limit and resets after 27d+ on new month', () => {
  const now = 1_700_000_000_000;
  const blocked = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2026-12',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 3,
    lastVideoResetAtMs: now - 5 * 86_400_000,
    videoLimit: 3,
    inFlightCount: 0,
    nowMs: now,
  });
  assert.equal(blocked.allowed, false);

  const nextMonthReady = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 3,
    lastVideoResetAtMs: now - 28 * 86_400_000,
    videoLimit: 3,
    inFlightCount: 0,
    nowMs: now,
  });
  assert.equal(nextMonthReady.shouldResetMonth, true);
  assert.equal(nextMonthReady.effectiveUsed, 0);
  assert.equal(nextMonthReady.allowed, true);
});

test('computeTodayActivityTotal reflects all completed jobs including Offline SEO, Upscale, Calendar, and AI tools', () => {
  const total = computeTodayActivityTotal({
    activityDate: '2026-12-30',
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    dailyUsageCount: 2,
    activities: {
      metadata: 2,
      seo: 3,
      upscale: 1,
      checker: 2,
    },
  });
  assert.equal(total, 8);

  const staleDay = computeTodayActivityTotal({
    activityDate: '2026-12-29',
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-29',
    dailyUsageCount: 5,
    activities: { metadata: 5 },
  });
  assert.equal(staleDay, 0);

  assert.equal(getLiveDailyScopeLimit({ ...DEFAULT_FREE_QUOTA_SETTINGS, freeDailyCheckerLimit: 12 }, 'checker'), 12);
});
