import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type ActivityProfileLike,
  buildLiveActivityFeedItems,
  computeEffectiveUserActivitySummary,
  detectClientProfileRepairSpec,
  detectLegacyProfileRepairNeeds,
  mergeAdminUserSnapshots,
  normalizeAdminUserDoc,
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

test('detectLegacyProfileRepairNeeds identifies missing required and malformed optional user fields', () => {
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

  const malformedOptional = detectLegacyProfileRepairNeeds({
    uid: 'u2',
    email: 'test2@example.com',
    displayName: 'A'.repeat(130),
    plan: 'free',
    proExpiresAt: null,
    dailyUsageDate: '2026-12-30',
    dailyUsageCount: 0,
    lastUsageResetAt: { seconds: 1_700_000_000 },
    totalJobsCompleted: 0,
    lastPassKeyCode: '',
    lastVideoPassKeyCode: '',
    monthlyVideoMonth: '',
    activityDate: '',
    createdAt: { seconds: 1_700_000_000 },
    updatedAt: { seconds: 1_700_000_000 },
  });
  assert.deepEqual(malformedOptional, [
    'displayName',
    'lastPassKeyCode',
    'lastVideoPassKeyCode',
    'monthlyVideoMonth',
    'activityDate',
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

test('mergeAdminUserSnapshots combines primary and recent queries keeping the freshest snapshot per uid', () => {
  const today = '2026-12-31';
  type MergeTestUser = ActivityProfileLike & { uid?: string; displayName?: string; totalJobsCompleted?: number };
  const batchA: MergeTestUser[] = [
    {
      uid: 'u1',
      displayName: 'Older U1',
      totalJobsCompleted: 3,
      activityDate: today,
      activityMetadataToday: 3,
      updatedAt: 1000,
    },
    {
      uid: 'u2',
      displayName: 'User 2',
      totalJobsCompleted: 1,
      updatedAt: 900,
    },
  ];
  const batchB: MergeTestUser[] = [
    {
      uid: 'u1',
      displayName: 'Live U1',
      totalJobsCompleted: 4,
      activityDate: today,
      activityMetadataToday: 4,
      lastToolUsedAt: 2500,
      updatedAt: 2500,
    },
    {
      uid: 'u999',
      displayName: 'Late UID User',
      totalJobsCompleted: 5,
      activityDate: today,
      activityMotionToday: 2,
      lastToolUsedAt: 3000,
      updatedAt: 3000,
    },
  ];
  const merged = mergeAdminUserSnapshots([batchA, batchB], today);

  assert.equal(merged.length, 3);
  const u1 = merged.find((u) => u.uid === 'u1');
  assert.equal(u1?.totalJobsCompleted, 4);
  const u999 = merged.find((u) => u.uid === 'u999');
  assert.equal(u999?.displayName, 'Late UID User');
});

test('buildLiveActivityFeedItems builds descending live feed ordered by latest work', () => {
  const today = '2026-12-31';
  const nowMs = 2_000_000_000_000;
  const feed = buildLiveActivityFeedItems(
    [
      {
        uid: 'u-inactive',
        displayName: 'Inactive',
        email: 'i@example.com',
        activityDate: '2026-12-20',
        totalJobsCompleted: 10,
        updatedAt: nowMs - 10 * 24 * 60 * 60 * 1000,
      },
      {
        uid: 'u-older',
        displayName: 'Older Today',
        email: 'o@example.com',
        activityDate: today,
        activityPromptToday: 2,
        lastToolUsed: 'prompt',
        lastToolUsedAt: nowMs - 300_000,
        totalJobsCompleted: 12,
      },
      {
        uid: 'u-now',
        displayName: 'Just Worked',
        email: 'n@example.com',
        activityDate: today,
        activityMotionToday: 1,
        lastToolUsed: 'motion',
        lastToolUsedAt: nowMs - 10_000,
        totalJobsCompleted: 6,
      },
    ],
    today,
    nowMs,
    5
  );

  assert.equal(feed.length, 2);
  assert.equal(feed[0].uid, 'u-now');
  assert.equal(feed[0].tool, 'motion');
  assert.equal(feed[0].isJustNow, true);
  assert.equal(feed[1].uid, 'u-older');
  assert.equal(feed[1].isJustNow, false);
});

test('detectClientProfileRepairSpec catches unknown keys, bad identity, float counters, and malformed optional timestamps', () => {
  const broken = detectClientProfileRepairSpec(
    {
      uid: 'bad uid!',
      email: '',
      displayName: 'Ok',
      plan: 'free',
      proExpiresAt: null,
      videoPlan: 'vip',
      videoExpiresAt: 'bad-ts',
      dailyUsageDate: '2027-01-01',
      dailyUsageCount: 1,
      dailyMetadataCount: 2.3,
      monthlyVideoCount: -1,
      lastUsageResetAt: { seconds: 1_700_000_000 },
      totalJobsCompleted: 5,
      lastPassKeyCode: null,
      lastToolUsed: 'bad',
      activityMotionToday: 1.2,
      createdAt: { seconds: 1_700_000_000 },
      legacyExtraKey: 'should-delete',
    },
    'u_fixed_123'
  );

  assert.equal(broken.needsRepair, true);
  assert.deepEqual(broken.unknownKeys, ['legacyExtraKey']);
  assert.equal(broken.setFields.uid, 'uid');
  assert.equal(broken.setFields.email, 'email');
  assert.equal(broken.setFields.videoPlan, 'videoPlan');
  assert.equal(broken.setFields.videoExpiresAt, 'null');
  assert.equal(broken.setFields.lastToolUsed, 'lastToolUsed');
  assert.equal(broken.numericRepairs.dailyMetadataCount, 3);
  assert.equal(broken.numericRepairs.monthlyVideoCount, 0);
  assert.equal(broken.numericRepairs.activityMotionToday, 2);

  const healthy = detectClientProfileRepairSpec(
    {
      uid: 'u1',
      email: 'test@example.com',
      displayName: 'Test',
      plan: 'free',
      proExpiresAt: null,
      dailyUsageDate: '2027-01-01',
      dailyUsageCount: 0,
      lastUsageResetAt: { seconds: 1_700_000_000 },
      totalJobsCompleted: 0,
      lastPassKeyCode: null,
      createdAt: { seconds: 1_700_000_000 },
    },
    'u1'
  );
  assert.equal(healthy.needsRepair, false);
});

test('normalizeAdminUserDoc preserves valid fields and fills missing uid/email/displayName safely', () => {
  const missingUid = normalizeAdminUserDoc('doc_abc', {
    email: 'creator@example.com',
  });
  assert.equal(missingUid.uid, 'doc_abc');
  assert.equal(missingUid.email, 'creator@example.com');
  assert.equal(missingUid.displayName, 'creator');

  const emptyDoc = normalizeAdminUserDoc('doc_empty', {});
  assert.equal(emptyDoc.uid, 'doc_empty');
  assert.equal(emptyDoc.email, '');
  assert.equal(emptyDoc.displayName, 'Unnamed User');

  const merged = mergeAdminUserSnapshots([[missingUid, emptyDoc]], '2026-12-31');
  assert.equal(merged.length, 2);

  const existing = normalizeAdminUserDoc('ignored_id', {
    uid: 'real_uid',
    email: 'user@example.com',
    displayName: 'Real Name',
    plan: 'pro',
  });
  assert.equal(existing.uid, 'real_uid');
  assert.equal(existing.displayName, 'Real Name');
  assert.equal(existing.plan, 'pro');
});

test('sortAdminUsersList newest mode puts brand-new signups without tool usage at the very top', () => {
  const today = '2027-01-02';
  const sorted = sortAdminUsersList(
    [
      {
        uid: 'old-active',
        displayName: 'Old Active',
        createdAt: 1_000,
        updatedAt: 9_000,
        lastToolUsedAt: 9_000,
      },
      {
        uid: 'just-joined',
        displayName: 'Just Joined',
        createdAt: 10_000,
        updatedAt: 10_000,
      },
    ],
    'newest',
    today
  );
  assert.equal(sorted[0].uid, 'just-joined');
  assert.equal(sorted[1].uid, 'old-active');
});
