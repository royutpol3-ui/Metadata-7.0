import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyQuotaCommitWrite,
  buildLegacyProfileRepairWrite,
  buildVideoQuotaCommitWrite,
} from './quotaCommit.ts';

const DOC = 'projects/p/databases/d/documents/users/u1';

test('buildLegacyProfileRepairWrite returns null for a healthy user document', () => {
  const healthy = {
    uid: { stringValue: 'u1' },
    email: { stringValue: 'user@example.com' },
    displayName: { stringValue: 'Test User' },
    plan: { stringValue: 'free' },
    proExpiresAt: { nullValue: null },
    dailyUsageDate: { stringValue: '2027-01-01' },
    dailyUsageCount: { integerValue: '2' },
    lastUsageResetAt: { timestampValue: '2027-01-01T00:00:00Z' },
    monthlyVideoMonth: { stringValue: '2027-01' },
    monthlyVideoCount: { integerValue: '0' },
    activityDate: { stringValue: '2027-01-01' },
    totalJobsCompleted: { integerValue: '10' },
    lastPassKeyCode: { nullValue: null },
    createdAt: { timestampValue: '2026-12-01T00:00:00Z' },
    updatedAt: { timestampValue: '2027-01-01T00:00:00Z' },
  };
  assert.equal(
    buildLegacyProfileRepairWrite({
      docName: DOC,
      rawFields: healthy,
      email: 'user@example.com',
      todayDhaka: '2027-01-01',
      currentMonthDhaka: '2027-01',
    }),
    null
  );
});

test('buildLegacyProfileRepairWrite repairs missing/malformed legacy fields without touching valid plan or counts', () => {
  const legacy = {
    uid: { stringValue: 'u1' },
    email: { stringValue: 'artist@example.com' },
    displayName: { stringValue: 'A'.repeat(150) },
    plan: { stringValue: 'pro' },
    proExpiresAt: { timestampValue: '2027-02-01T00:00:00Z' },
    dailyUsageDate: { stringValue: 'bad-date' },
    dailyUsageCount: { integerValue: '4' },
    monthlyVideoMonth: { stringValue: '2026-1' },
    monthlyVideoCount: { integerValue: '2' },
    activityDate: { stringValue: '' },
    totalJobsCompleted: { integerValue: '-3' },
    lastPassKeyCode: { stringValue: '' },
    lastVideoPassKeyCode: { stringValue: 'bad' },
  };

  const write = buildLegacyProfileRepairWrite({
    docName: DOC,
    rawFields: legacy,
    email: 'artist@example.com',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  });

  assert.ok(write?.update?.fields);
  assert.ok(write?.updateMask?.fieldPaths);
  const f = write!.update!.fields!;
  assert.equal(f.displayName?.stringValue?.length, 120);
  assert.equal(f.dailyUsageDate?.stringValue, '2027-01-01');
  assert.equal(f.monthlyVideoMonth?.stringValue, '2027-01');
  assert.equal(f.activityDate?.stringValue, '2027-01-01');
  assert.equal(f.totalJobsCompleted?.integerValue, '0');
  assert.equal(f.lastPassKeyCode?.nullValue, null);
  assert.equal(f.lastVideoPassKeyCode?.nullValue, null);
  // Must NEVER overwrite valid plan, proExpiresAt, dailyUsageCount, or monthlyVideoCount
  assert.equal('plan' in f, false);
  assert.equal('proExpiresAt' in f, false);
  assert.equal('dailyUsageCount' in f, false);
  assert.equal('monthlyVideoCount' in f, false);
  // Missing timestamps repaired via REQUEST_TIME
  const transformPaths = (write?.updateTransforms ?? []).map((t) => t.fieldPath);
  assert.ok(transformPaths.includes('lastUsageResetAt'));
  assert.ok(transformPaths.includes('createdAt'));
  assert.ok(transformPaths.includes('updatedAt'));
});

test('buildDailyQuotaCommitWrite builds valid same-day, new-day, and transform-only fallback payloads', () => {
  const sameDayWithAct = buildDailyQuotaCommitWrite({
    docName: DOC,
    scope: 'tracker',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewDay: false,
    includeActivity: true,
  });
  assert.deepEqual(sameDayWithAct.updateMask?.fieldPaths, ['activityDate', 'lastToolUsed']);
  assert.equal(sameDayWithAct.updateTransforms?.length, 6);
  assert.equal(sameDayWithAct.updateTransforms?.[0]?.fieldPath, 'dailyUsageCount');
  assert.equal(sameDayWithAct.updateTransforms?.[1]?.fieldPath, 'dailyTrackerCount');
  assert.equal(sameDayWithAct.updateTransforms?.[2]?.fieldPath, 'totalJobsCompleted');

  const sameDayFallback = buildDailyQuotaCommitWrite({
    docName: DOC,
    scope: 'metadata',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewDay: false,
    includeActivity: false,
  });
  assert.equal(sameDayFallback.update, undefined);
  assert.equal(sameDayFallback.transform?.document, DOC);
  assert.equal(sameDayFallback.transform?.fieldTransforms.length, 4);

  const newDay = buildDailyQuotaCommitWrite({
    docName: DOC,
    scope: 'checker',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2026-12-31',
    isNewDay: true,
    includeActivity: true,
  });
  const nf = newDay.update!.fields!;
  assert.equal(nf.dailyUsageDate?.stringValue, '2027-01-01');
  assert.equal(nf.dailyUsageCount?.integerValue, '1');
  assert.equal(nf.dailyMetadataCount?.integerValue, '0');
  assert.equal(nf.dailyPromptCount?.integerValue, '0');
  assert.equal(nf.dailyTrackerCount?.integerValue, '0');
  assert.equal(nf.dailyTrendsCount?.integerValue, '0');
  assert.equal(nf.dailyCheckerCount?.integerValue, '1');
  assert.equal(nf.activityCheckerToday?.integerValue, '1');
  assert.equal(nf.activityMotionToday?.integerValue, '0');
  assert.equal(newDay.updateTransforms?.[0]?.fieldPath, 'totalJobsCompleted');
  assert.equal(newDay.updateTransforms?.[1]?.fieldPath, 'lastUsageResetAt');
});

test('buildVideoQuotaCommitWrite builds valid same-month, new-month rollover, and transform-only fallback payloads', () => {
  const sameMonthWithAct = buildVideoQuotaCommitWrite({
    docName: DOC,
    currentMonthDhaka: '2027-01',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewMonth: false,
    includeActivity: true,
  });
  assert.equal(sameMonthWithAct.updateTransforms?.[0]?.fieldPath, 'monthlyVideoCount');
  assert.equal(sameMonthWithAct.updateTransforms?.[1]?.fieldPath, 'totalJobsCompleted');

  const sameMonthFallback = buildVideoQuotaCommitWrite({
    docName: DOC,
    currentMonthDhaka: '2027-01',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewMonth: false,
    includeActivity: false,
  });
  assert.equal(sameMonthFallback.update, undefined);
  assert.equal(sameMonthFallback.transform?.document, DOC);
  assert.deepEqual(
    sameMonthFallback.transform?.fieldTransforms.map((t) => t.fieldPath),
    ['monthlyVideoCount', 'totalJobsCompleted', 'updatedAt']
  );

  const newMonthFallback = buildVideoQuotaCommitWrite({
    docName: DOC,
    currentMonthDhaka: '2027-01',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2026-12-31',
    isNewMonth: true,
    includeActivity: false,
  });
  assert.deepEqual(newMonthFallback.updateMask?.fieldPaths, ['monthlyVideoMonth', 'monthlyVideoCount']);
  assert.equal(newMonthFallback.update?.fields?.monthlyVideoMonth?.stringValue, '2027-01');
  assert.equal(newMonthFallback.update?.fields?.monthlyVideoCount?.integerValue, '1');
  assert.equal(newMonthFallback.updateTransforms?.[0]?.fieldPath, 'totalJobsCompleted');
  assert.equal(newMonthFallback.updateTransforms?.[1]?.fieldPath, 'lastVideoResetAt');
});
