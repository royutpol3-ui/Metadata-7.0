import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyQuotaCommitWrite,
  buildLegacyProfileRepairWrite,
  buildUnknownKeyCleanupWrite,
  buildVideoQuotaCommitWrite,
  diagnoseUserDocForRules,
  expandCommitWrites,
  extractSafeFirestoreCommitError,
  readFirestoreNonNegInt,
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
    dailyMetadataCount: { integerValue: '2' },
    lastUsageResetAt: { timestampValue: '2027-01-01T00:00:00Z' },
    monthlyVideoMonth: { stringValue: '2027-01' },
    monthlyVideoCount: { integerValue: '0' },
    activityDate: { stringValue: '2027-01-01' },
    activityMotionToday: { integerValue: '0' },
    lastToolUsed: { stringValue: 'motion' },
    lastToolUsedAt: { timestampValue: '2027-01-01T00:00:00Z' },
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

test('buildLegacyProfileRepairWrite repairs malformed required and optional fields without lowering valid counts', () => {
  const legacy = {
    uid: { stringValue: 'u1' },
    email: { stringValue: 'artist@example.com' },
    displayName: { stringValue: 'A'.repeat(150) },
    plan: { stringValue: 'pro' },
    proExpiresAt: { timestampValue: '2027-02-01T00:00:00Z' },
    videoPlan: { nullValue: null },
    videoExpiresAt: { stringValue: 'bad-ts' },
    dailyUsageDate: { stringValue: 'bad-date' },
    dailyUsageCount: { integerValue: '4' },
    dailyMetadataCount: { nullValue: null },
    dailyPromptCount: { doubleValue: 2.0 },
    monthlyVideoMonth: { stringValue: '2026-1' },
    monthlyVideoCount: { doubleValue: 1.5 },
    activityDate: { stringValue: '' },
    activityMotionToday: { nullValue: null },
    lastToolUsed: { stringValue: 'unknown_tool' },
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
  const f = write!.update!.fields!;
  assert.equal(f.displayName?.stringValue?.length, 120);
  assert.equal(f.videoPlan?.stringValue, 'free');
  assert.equal(f.videoExpiresAt?.nullValue, null);
  assert.equal(f.dailyUsageDate?.stringValue, '2027-01-01');
  assert.equal(f.dailyMetadataCount?.integerValue, '0');
  assert.equal(f.dailyPromptCount?.integerValue, '2');
  assert.equal(f.monthlyVideoMonth?.stringValue, '2027-01');
  assert.equal(f.monthlyVideoCount?.integerValue, '2');
  assert.equal(f.activityDate?.stringValue, '2027-01-01');
  assert.equal(f.activityMotionToday?.integerValue, '0');
  assert.equal(f.lastToolUsed?.stringValue, 'metadata');
  assert.equal(f.totalJobsCompleted?.integerValue, '0');
  assert.equal(f.lastPassKeyCode?.nullValue, null);
  assert.equal(f.lastVideoPassKeyCode?.nullValue, null);
  // Must NEVER overwrite valid plan, proExpiresAt, or dailyUsageCount
  assert.equal('plan' in f, false);
  assert.equal('proExpiresAt' in f, false);
  assert.equal('dailyUsageCount' in f, false);
  const transformPaths = (write?.updateTransforms ?? []).map((t) => t.fieldPath);
  assert.ok(transformPaths.includes('lastUsageResetAt'));
  assert.ok(transformPaths.includes('createdAt'));
  assert.ok(transformPaths.includes('updatedAt'));
});

test('buildDailyQuotaCommitWrite uses exact integer values with updateTime precondition', () => {
  const sameDay = buildDailyQuotaCommitWrite({
    docName: DOC,
    scope: 'tracker',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewDay: false,
    includeActivity: true,
    currentDailyUsageCount: 2,
    currentScopeCount: 0,
    currentTotalJobsCompleted: 10,
    currentActivityCount: 0,
    docUpdateTime: '2027-01-01T10:00:00Z',
  });
  assert.equal(sameDay.update?.fields?.dailyUsageCount?.integerValue, '3');
  assert.equal(sameDay.update?.fields?.dailyTrackerCount?.integerValue, '1');
  assert.equal(sameDay.update?.fields?.totalJobsCompleted?.integerValue, '11');
  assert.equal(sameDay.update?.fields?.activityTrackerToday?.integerValue, '1');
  assert.equal(sameDay.currentDocument?.updateTime, '2027-01-01T10:00:00Z');
  assert.deepEqual(
    (sameDay.updateTransforms ?? []).map((t) => t.fieldPath),
    ['lastToolUsedAt', 'updatedAt']
  );

  const twoWrite = expandCommitWrites(sameDay, true);
  assert.equal(twoWrite.length, 2);
  assert.equal(twoWrite[0].updateTransforms, undefined);
  assert.equal(twoWrite[0].currentDocument?.updateTime, '2027-01-01T10:00:00Z');
  assert.equal(twoWrite[1].transform?.document, DOC);
  assert.equal(twoWrite[1].transform?.fieldTransforms.length, 2);

  const newDay = buildDailyQuotaCommitWrite({
    docName: DOC,
    scope: 'checker',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2026-12-31',
    isNewDay: true,
    includeActivity: false,
    currentDailyUsageCount: 5,
    currentScopeCount: 1,
    currentTotalJobsCompleted: 20,
    docUpdateTime: '2026-12-31T20:00:00Z',
  });
  assert.equal(newDay.update?.fields?.dailyUsageDate?.stringValue, '2027-01-01');
  assert.equal(newDay.update?.fields?.dailyUsageCount?.integerValue, '1');
  assert.equal(newDay.update?.fields?.dailyCheckerCount?.integerValue, '1');
  assert.equal(newDay.update?.fields?.dailyMetadataCount?.integerValue, '0');
  assert.equal(newDay.update?.fields?.totalJobsCompleted?.integerValue, '21');
  assert.deepEqual(
    (newDay.updateTransforms ?? []).map((t) => t.fieldPath),
    ['lastUsageResetAt', 'updatedAt']
  );
});

test('buildVideoQuotaCommitWrite uses exact integer values for same-month and new-month rollover', () => {
  const sameMonth = buildVideoQuotaCommitWrite({
    docName: DOC,
    currentMonthDhaka: '2027-01',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2027-01-01',
    isNewMonth: false,
    includeActivity: true,
    currentMonthlyVideoCount: 0,
    currentTotalJobsCompleted: 5,
    currentActivityCount: 0,
    docUpdateTime: '2027-01-01T08:00:00Z',
  });
  assert.equal(sameMonth.update?.fields?.monthlyVideoCount?.integerValue, '1');
  assert.equal(sameMonth.update?.fields?.totalJobsCompleted?.integerValue, '6');
  assert.equal(sameMonth.update?.fields?.activityMotionToday?.integerValue, '1');
  assert.equal(sameMonth.currentDocument?.updateTime, '2027-01-01T08:00:00Z');
  assert.deepEqual(
    (sameMonth.updateTransforms ?? []).map((t) => t.fieldPath),
    ['lastToolUsedAt', 'updatedAt']
  );

  const newMonthNoAct = buildVideoQuotaCommitWrite({
    docName: DOC,
    currentMonthDhaka: '2027-01',
    todayDhaka: '2027-01-01',
    currentActivityDate: '2026-12-31',
    isNewMonth: true,
    includeActivity: false,
    currentMonthlyVideoCount: 5,
    currentTotalJobsCompleted: 12,
    docUpdateTime: '2026-12-31T22:00:00Z',
  });
  assert.equal(newMonthNoAct.update?.fields?.monthlyVideoMonth?.stringValue, '2027-01');
  assert.equal(newMonthNoAct.update?.fields?.monthlyVideoCount?.integerValue, '1');
  assert.equal(newMonthNoAct.update?.fields?.totalJobsCompleted?.integerValue, '13');
  assert.deepEqual(
    (newMonthNoAct.updateTransforms ?? []).map((t) => t.fieldPath),
    ['lastVideoResetAt', 'updatedAt']
  );
  const twoWrite = expandCommitWrites(newMonthNoAct, true);
  assert.equal(twoWrite.length, 2);
  assert.equal(twoWrite[1].transform?.fieldTransforms.length, 2);
});

test('extractSafeFirestoreCommitError strips PII and surfaces only safe status/reason', () => {
  assert.equal(
    extractSafeFirestoreCommitError(
      new Error(
        'FIRESTORE_COMMIT_FAILED:403:{"error":{"code":403,"message":"Missing or insufficient permissions for user@gmail.com","status":"PERMISSION_DENIED"}}'
      )
    ),
    'DB_403_PERMISSION_DENIED'
  );
  assert.equal(
    extractSafeFirestoreCommitError(new Error('FIRESTORE_COMMIT_FAILED:400:INVALID_ARGUMENT secret=xyz')),
    'DB_400_INVALID_ARGUMENT'
  );
  assert.equal(extractSafeFirestoreCommitError(new Error('network blip')), 'DB_COMMIT_ERR');
  assert.equal(
    extractSafeFirestoreCommitError(
      new Error('FIRESTORE_COMMIT_FAILED:403:{"status":"PERMISSION_DENIED"} [EXTRA_KEY,NO_UID]')
    ),
    'DB_403_PERMISSION_DENIED_EXTRA_KEY_NO_UID'
  );
  assert.equal(
    extractSafeFirestoreCommitError(
      new Error('FIRESTORE_COMMIT_FAILED:403:{"status":"PERMISSION_DENIED"} [BAD_EMAIL_SECRET]')
    ),
    'DB_403_PERMISSION_DENIED'
  );
  assert.equal(readFirestoreNonNegInt({ doubleValue: 3.9 }), 3);
  assert.equal(readFirestoreNonNegInt({ integerValue: '7' }), 7);
  assert.equal(readFirestoreNonNegInt({ nullValue: null }), 0);
});

test('diagnoseUserDocForRules and buildLegacyProfileRepairWrite handle missing uid/email and extra keys', () => {
  const broken = {
    displayName: { stringValue: 'Legacy' },
    plan: { stringValue: 'free' },
    proExpiresAt: { nullValue: null },
    dailyUsageDate: { stringValue: '2027-01-01' },
    dailyUsageCount: { integerValue: '0' },
    lastUsageResetAt: { timestampValue: '2027-01-01T00:00:00Z' },
    totalJobsCompleted: { integerValue: '0' },
    lastPassKeyCode: { nullValue: null },
    createdAt: { timestampValue: '2027-01-01T00:00:00Z' },
    unknownOldField: { stringValue: 'secret' },
  };
  assert.equal(diagnoseUserDocForRules(broken), 'EXTRA_KEY,MISS_REQ,NO_UID');
  const repair = buildLegacyProfileRepairWrite({
    docName: DOC,
    rawFields: broken,
    uid: 'u1',
    email: 'User@Example.com',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  });
  assert.equal(repair?.update?.fields?.uid?.stringValue, 'u1');
  assert.equal(repair?.update?.fields?.email?.stringValue, 'user@example.com');
  assert.ok(repair?.updateMask?.fieldPaths.includes('unknownOldField'));
  assert.equal('unknownOldField' in (repair?.update?.fields ?? {}), false);
});

test('buildUnknownKeyCleanupWrite removes only unknown keys and formats special names', () => {
  const healthy = {
    uid: { stringValue: 'u1' },
    email: { stringValue: 'user@example.com' },
    displayName: { stringValue: 'User' },
  };
  assert.equal(buildUnknownKeyCleanupWrite({ docName: DOC, rawFields: healthy }), null);

  const legacy = {
    ...healthy,
    photoURL: { stringValue: 'https://example.com/a.png' },
    'legacy-key': { stringValue: 'old' },
  };
  const cleanup = buildUnknownKeyCleanupWrite({ docName: DOC, rawFields: legacy });
  assert.ok(cleanup);
  assert.deepEqual(cleanup?.updateMask?.fieldPaths, ['photoURL', '`legacy-key`']);
  assert.deepEqual(cleanup?.update?.fields, {});
  assert.deepEqual(cleanup?.updateTransforms, [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]);
});

test('buildLegacyProfileRepairWrite repairs malformed uid/email and diagnoseUserDocForRules catches all rule defects', () => {
  const malformedIdentity = {
    uid: { stringValue: 'bad uid!' },
    email: { stringValue: '' },
    displayName: { stringValue: 'A'.repeat(130) },
    plan: { stringValue: 'vip' },
    proExpiresAt: { stringValue: 'nope' },
    dailyUsageDate: { stringValue: '2027-01-01' },
    dailyUsageCount: { integerValue: '0' },
    dailyMetadataCount: { stringValue: 'oops' },
    lastUsageResetAt: { timestampValue: '2027-01-01T00:00:00Z' },
    totalJobsCompleted: { integerValue: '0' },
    lastPassKeyCode: { stringValue: 'x' },
    activityDate: { stringValue: 'bad' },
    lastToolUsed: { stringValue: 'bad_tool' },
    activityMotionToday: { integerValue: '-5' },
    createdAt: { timestampValue: '2027-01-01T00:00:00Z' },
    updatedAt: { timestampValue: '2027-01-01T00:00:00Z' },
  };
  const repair = buildLegacyProfileRepairWrite({
    docName: DOC,
    rawFields: malformedIdentity,
    uid: 'valid_uid_123',
    email: 'Owner@Example.com',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  });
  assert.equal(repair?.update?.fields?.uid?.stringValue, 'valid_uid_123');
  assert.equal(repair?.update?.fields?.email?.stringValue, 'owner@example.com');

  assert.equal(
    diagnoseUserDocForRules({ ...malformedIdentity, uid: { stringValue: 'other_uid' } }, 'valid_uid_123'),
    'UID_MISMATCH,NO_EMAIL,BAD_NAME'
  );
  assert.equal(
    diagnoseUserDocForRules({
      uid: { stringValue: 'u1' },
      email: { stringValue: 'u@example.com' },
      displayName: { stringValue: 'Ok' },
      plan: { stringValue: 'free' },
      proExpiresAt: { nullValue: null },
      dailyUsageDate: { stringValue: '2027-01-01' },
      dailyUsageCount: { integerValue: '0' },
      dailyTrackerCount: { doubleValue: 1.5 },
      lastUsageResetAt: { timestampValue: '2027-01-01T00:00:00Z' },
      totalJobsCompleted: { integerValue: '0' },
      lastPassKeyCode: { stringValue: 'bad' },
      activityDate: { stringValue: '2027-01-01' },
      lastToolUsed: { stringValue: 'nope' },
      createdAt: { timestampValue: '2027-01-01T00:00:00Z' },
      updatedAt: { timestampValue: '2027-01-01T00:00:00Z' },
    }),
    'BAD_SCNT,BAD_KEY,BAD_TOOL'
  );
  assert.equal(
    extractSafeFirestoreCommitError(
      new Error('FIRESTORE_COMMIT_FAILED:403:{"status":"PERMISSION_DENIED"} [MISS_REQ,UID_MISMATCH,BAD_SCNT]')
    ),
    'DB_403_PERMISSION_DENIED_MISS_REQ_UID_MISMATCH_BAD_SCNT'
  );
  assert.equal(
    extractSafeFirestoreCommitError(
      new Error('FIRESTORE_COMMIT_FAILED:403:{"status":"PERMISSION_DENIED"} [REPAIR_403]')
    ),
    'DB_403_PERMISSION_DENIED_REPAIR_403'
  );
});
