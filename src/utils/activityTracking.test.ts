import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveUserActivitySummary,
  detectLegacyProfileRepairNeeds,
  sortAdminUsersList,
  toEpochMillisSafe,
} from './activityTracking';

test('toEpochMillisSafe handles Firestore Timestamps, plain seconds objects, numbers, and nulls', () => {
  assert.equal(toEpochMillisSafe(null), null);
  assert.equal(toEpochMillisSafe(undefined), null);
  assert.equal(toEpochMillisSafe(1_700_000_000_123), 1_700_000_000_123);
  assert.equal(toEpochMillisSafe({ toMillis: () => 1_700_000_000_456 }), 1_700_000_000_456);
  assert.equal(toEpochMillisSafe({ seconds: 1_700_000_000, nanoseconds: 500_000_000 }), 1_700_000_000_500);
});

test('computeEffectiveUserActivitySummary merges live tool counters and daily quota fallbacks cleanly', () => {
  const today = '2026-12-30';
  const summary = computeEffectiveUserActivitySummary(
    {
      activityDate: today,
      dailyUsageDate: today,
      dailyUsageCount: 4,
      dailyMetadataCount: 3,
      dailyTrackerCount: 1,
      activityMetadataToday: 5,
      activitySeoToday: 2,
      activityMotionToday: 1,
      totalJobsCompleted: 8,
      lastToolUsed: 'seo',
      lastToolUsedAt: { toMillis: () => 1_700_000_005_000 },
      updatedAt: { toMillis: () => 1_700_000_002_000 },
    },
    today
  );

  assert.equal(summary.metadata, 5);
  assert.equal(summary.tracker, 1);
  assert.equal(summary.seo, 2);
  assert.equal(summary.motion, 1);
  assert.equal(summary.todayTotal, 9);
  assert.equal(summary.lifetimeTotal, 9);
  assert.equal(summary.isActiveToday, true);
  assert.equal(summary.latestActivityMs, 1_700_000_005_000);
});

test('computeEffectiveUserActivitySummary stays accurate on day rollover and legacy docs without activityDate', () => {
  const today = '2026-12-31';
  const rollover = computeEffectiveUserActivitySummary(
    {
      activityDate: '2026-12-30',
      activityMetadataToday: 10,
      dailyUsageDate: '2026-12-30',
      dailyUsageCount: 10,
      dailyMetadataCount: 10,
      totalJobsCompleted: 25,
      lastToolUsed: 'metadata',
    },
    today
  );
  assert.equal(rollover.todayTotal, 0);
  assert.equal(rollover.lifetimeTotal, 25);
  assert.equal(rollover.isActiveToday, false);

  const legacyDailyOnly = computeEffectiveUserActivitySummary(
    {
      dailyUsageDate: today,
      dailyUsageCount: 3,
      dailyMetadataCount: 2,
      dailyPromptCount: 1,
      totalJobsCompleted: 3,
    },
    today
  );
  assert.equal(legacyDailyOnly.metadata, 2);
  assert.equal(legacyDailyOnly.prompt, 1);
  assert.equal(legacyDailyOnly.todayTotal, 3);
  assert.equal(legacyDailyOnly.isActiveToday, true);
});

test('detectLegacyProfileRepairNeeds identifies missing required user document fields', () => {
  const needs = detectLegacyProfileRepairNeeds({
    uid: 'u1',
    email: 'test@example.com',
    displayName: 'Test',
    plan: 'free',
    dailyUsageDate: '2026-12-30',
    dailyUsageCount: 1,
    totalJobsCompleted: null,
  });

  assert.deepEqual(needs, [
    'proExpiresAt',
    'lastUsageResetAt',
    'totalJobsCompleted',
    'lastPassKeyCode',
    'createdAt',
    'updatedAt',
  ]);

  const healthy = detectLegacyProfileRepairNeeds({
    uid: 'u1',
    email: 'test@example.com',
    displayName: 'Test',
    plan: 'free',
    proExpiresAt: null,
    dailyUsageDate: '2026-12-30',
    dailyUsageCount: 0,
    lastUsageResetAt: { seconds: 1_700_000_000 },
    totalJobsCompleted: 0,
    lastPassKeyCode: null,
    createdAt: { seconds: 1_700_000_000 },
    updatedAt: { seconds: 1_700_000_000 },
  });
  assert.deepEqual(healthy, []);
});

test('sortAdminUsersList orders active users with missing updatedAt safely alongside live users', () => {
  const today = '2026-12-30';
  const list = [
    {
      uid: 'legacy',
      displayName: 'Legacy User',
      totalJobsCompleted: 2,
      createdAt: { toMillis: () => 1_700_000_000_000 },
    },
    {
      uid: 'active',
      displayName: 'Active User',
      totalJobsCompleted: 12,
      lastToolUsedAt: { toMillis: () => 1_700_000_050_000 },
      updatedAt: { toMillis: () => 1_700_000_050_000 },
    },
  ];
  const byRecent = sortAdminUsersList(list, 'recent', today);
  assert.equal(byRecent[0].uid, 'active');
  assert.equal(byRecent[1].uid, 'legacy');

  const byJobs = sortAdminUsersList(list, 'jobs', today);
  assert.equal(byJobs[0].uid, 'active');
});
