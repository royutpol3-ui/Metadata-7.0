import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FREE_QUOTA_SETTINGS } from './quotaSettings';
import {
  buildDailyLimitExhaustedMessage,
  canUserAccessQuotaKind,
  checkClientDailyQuotaPreflight,
  computeTodayActivityTotal,
  evaluateDailyQuotaAllowance,
  evaluateMonthlyVideoAllowance,
  evaluatePostJobProModalTrigger,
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

test('evaluateMonthlyVideoAllowance resets strictly on new Dhaka calendar month and enforces exact admin limit', () => {
  const now = 1_700_000_000_000;
  // Same month at 3/3 -> strictly blocked
  const blocked = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2026-12',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 3,
    lastVideoResetAtMs: now - 5 * 86_400_000,
    videoLimit: 3,
    inFlightCount: 0,
    nowMs: now,
  });
  assert.equal(blocked.shouldResetMonth, false);
  assert.equal(blocked.effectiveUsed, 3);
  assert.equal(blocked.allowed, false);

  // Admin raises limit from 3 to 5 -> immediately allowed on same month!
  const raisedLimit = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2026-12',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 3,
    lastVideoResetAtMs: now - 5 * 86_400_000,
    videoLimit: 5,
    inFlightCount: 0,
    nowMs: now,
  });
  assert.equal(raisedLimit.effectiveUsed, 3);
  assert.equal(raisedLimit.allowed, true);

  // New Dhaka calendar month (Dec 20 -> Jan 1, only 12 days later!) MUST reset immediately!
  const nextMonthShortGap = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 3,
    lastVideoResetAtMs: now - 12 * 86_400_000,
    videoLimit: 3,
    inFlightCount: 0,
    nowMs: now,
  });
  assert.equal(nextMonthShortGap.shouldResetMonth, true);
  assert.equal(nextMonthShortGap.effectiveUsed, 0);
  assert.equal(nextMonthShortGap.allowed, true);

  // Missing/legacy monthlyVideoMonth resets cleanly and grants full limit
  const legacyMissing = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '',
    monthlyVideoCount: 3,
    videoLimit: 3,
    inFlightCount: 0,
  });
  assert.equal(legacyMissing.shouldResetMonth, true);
  assert.equal(legacyMissing.effectiveUsed, 0);
  assert.equal(legacyMissing.allowed, true);

  // Admin sets limit to 0 -> strictly blocked even on a new month
  const limitZero = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2026-12',
    monthlyVideoCount: 0,
    videoLimit: 0,
    inFlightCount: 0,
  });
  assert.equal(limitZero.allowed, false);

  // In-flight concurrent burst protection stops 4th parallel request when limit is 3
  const inFlightBlocked = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2027-01',
    monthlyVideoCount: 2,
    videoLimit: 3,
    inFlightCount: 1,
  });
  assert.equal(inFlightBlocked.allowed, false);

  // Exact 3-video progression: 0 -> allowed, 1 -> allowed, 2 -> allowed, 3 -> blocked
  for (const used of [0, 1, 2]) {
    const step = evaluateMonthlyVideoAllowance({
      currentMonthDhaka: '2027-01',
      monthlyVideoMonth: '2027-01',
      monthlyVideoCount: used,
      videoLimit: 3,
      inFlightCount: 0,
    });
    assert.equal(step.allowed, true);
  }
  const fourth = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2027-01',
    monthlyVideoCount: 3,
    videoLimit: 3,
    inFlightCount: 0,
  });
  assert.equal(fourth.allowed, false);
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

test('checkClientDailyQuotaPreflight blocks exhausted daily free work with plan-update message and allows Pro/Admin/next-day', () => {
  const limits = {
    ...DEFAULT_FREE_QUOTA_SETTINGS,
    freeDailyMetadataLimit: 3,
    freeDailyPromptLimit: 2,
    freeDailyTrackerLimit: 4,
    freeDailyTrendsLimit: 1,
    freeDailyCheckerLimit: 0,
    allowOwnKeyBypassLimits: false,
  };

  // Exhausted free user (even with own API key when strict lock is on) sees plan update message
  const metaBlocked = checkClientDailyQuotaPreflight({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: true,
    limits,
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 3,
  });
  assert.equal(metaBlocked.allowed, false);
  assert.match(metaBlocked.message || '', /ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন/);

  // Zero daily limit (checker=0) blocks immediately with plan update message
  const checkerZero = checkClientDailyQuotaPreflight({
    scope: 'checker',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 0,
  });
  assert.equal(checkerZero.allowed, false);
  assert.match(checkerZero.message || '', /ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন/);

  // User still has remaining daily prompt (1 of 2 used) -> allowed
  const promptRemaining = checkClientDailyQuotaPreflight({
    scope: 'prompt',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 1,
  });
  assert.equal(promptRemaining.allowed, true);
  assert.equal(promptRemaining.message, null);

  // Next Dhaka day resets usage -> allowed even if yesterday was 3/3
  const nextDayAllowed = checkClientDailyQuotaPreflight({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    todayDhaka: '2026-12-31',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 3,
  });
  assert.equal(nextDayAllowed.allowed, true);

  // Metadata Pro or Admin bypasses exhausted daily count
  const proAllowed = checkClientDailyQuotaPreflight({
    scope: 'trends',
    isAdmin: false,
    metadataProActive: true,
    videoProActive: false,
    usingUserKey: false,
    limits,
    todayDhaka: '2026-12-30',
    dailyUsageDate: '2026-12-30',
    currentScopeCount: 99,
  });
  assert.equal(proAllowed.allowed, true);

  // Exact limit-zero vs positive-limit phrasing includes plan update notice
  assert.match(buildDailyLimitExhaustedMessage('tracker', 4), /ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন/);
});

test('malformed legacy date and month strings trigger safe rollover instead of blocking free users', () => {
  const badDay = evaluateDailyQuotaAllowance({
    todayDhaka: '2027-01-01',
    dailyUsageDate: '2027-1-5',
    currentScopeCount: 5,
    scopeLimit: 5,
    inFlightCount: 0,
  });
  assert.equal(badDay.shouldResetDay, true);
  assert.equal(badDay.effectiveUsed, 0);
  assert.equal(badDay.allowed, true);

  const badMonth = evaluateMonthlyVideoAllowance({
    currentMonthDhaka: '2027-01',
    monthlyVideoMonth: '2027-1',
    monthlyVideoCount: 5,
    videoLimit: 5,
    inFlightCount: 0,
  });
  assert.equal(badMonth.shouldResetMonth, true);
  assert.equal(badMonth.effectiveUsed, 0);
  assert.equal(badMonth.allowed, true);
});

test('evaluatePostJobProModalTrigger auto-opens Pro modal at 10 completed jobs or quota exhaustion, never for Admin/Pro', () => {
  const limits = { ...DEFAULT_FREE_QUOTA_SETTINGS, freeDailyMetadataLimit: 15, freeDailyPromptLimit: 5 };

  // Below 10 jobs and below scope limit -> do not open
  const beforeTen = evaluatePostJobProModalTrigger({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 8,
    nextTotalJobs: 9,
    nextTodayActivityTotal: 9,
    scopeUsedAfter: 9,
    alreadyShownMilestoneToday: false,
  });
  assert.equal(beforeTen.shouldOpen, false);

  // Hitting 10th job -> auto-show Pro modal once today
  const tenthJob = evaluatePostJobProModalTrigger({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 9,
    nextTotalJobs: 10,
    nextTodayActivityTotal: 10,
    scopeUsedAfter: 10,
    alreadyShownMilestoneToday: false,
  });
  assert.equal(tenthJob.shouldOpen, true);
  assert.equal(tenthJob.reason, 'milestone_10');
  assert.equal(tenthJob.targetPlan, '1m');
  assert.equal(tenthJob.markMilestoneShownToday, true);

  // Job #11 on the same day after milestone already shown and still under 15 -> do not nag repeatedly
  const eleventhJob = evaluatePostJobProModalTrigger({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 10,
    nextTotalJobs: 11,
    nextTodayActivityTotal: 11,
    scopeUsedAfter: 11,
    alreadyShownMilestoneToday: true,
  });
  assert.equal(eleventhJob.shouldOpen, false);

  // Reaching scope limit (5/5 prompt) -> opens Pro modal cleanly
  const exhaustedPrompt = evaluatePostJobProModalTrigger({
    scope: 'prompt',
    isAdmin: false,
    metadataProActive: false,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 4,
    nextTotalJobs: 5,
    nextTodayActivityTotal: 5,
    scopeUsedAfter: 5,
    alreadyShownMilestoneToday: false,
  });
  assert.equal(exhaustedPrompt.shouldOpen, true);
  assert.equal(exhaustedPrompt.reason, 'quota_exhausted');
  assert.equal(exhaustedPrompt.targetPlan, '1m');

  // Video exhaustion opens Video Pro tab even if user has Metadata Pro
  const exhaustedVideo = evaluatePostJobProModalTrigger({
    scope: 'video',
    isAdmin: false,
    metadataProActive: true,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 10,
    nextTotalJobs: 11,
    nextTodayActivityTotal: 11,
    monthlyVideoCountAfter: 3,
    alreadyShownMilestoneToday: true,
  });
  assert.equal(exhaustedVideo.shouldOpen, true);
  assert.equal(exhaustedVideo.targetPlan, 'video');

  // Admin or active Pro never triggers auto Pro modal
  const proUser = evaluatePostJobProModalTrigger({
    scope: 'metadata',
    isAdmin: false,
    metadataProActive: true,
    videoProActive: false,
    usingUserKey: false,
    limits,
    prevTotalJobs: 9,
    nextTotalJobs: 10,
    nextTodayActivityTotal: 10,
    scopeUsedAfter: 10,
    alreadyShownMilestoneToday: false,
  });
  assert.equal(proUser.shouldOpen, false);
});

