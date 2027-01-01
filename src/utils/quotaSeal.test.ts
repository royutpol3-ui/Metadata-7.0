import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createQuotaChallengeToken,
  deriveQuotaSealSecret,
  sealQuotaPayload,
  unsealQuotaPayload,
  verifyFirestoreQuotaIncrement,
  verifyQuotaChallengeToken,
  type LiveFirestoreUserSnapshot,
  type QuotaBaselineSnapshot,
} from './quotaSeal.ts';

const TEST_SECRET = deriveQuotaSealSecret({
  sealSecret: 'unit-test-seal-secret-value',
  projectId: 'pelagic-generator-lc43l',
  databaseId: 'ai-studio-db',
});

function makeLiveUser(overrides: Partial<LiveFirestoreUserSnapshot> = {}): LiveFirestoreUserSnapshot {
  return {
    uid: 'user_abc_123',
    plan: 'free',
    proExpiresAtMs: null,
    videoPlan: 'free',
    videoExpiresAtMs: null,
    dailyUsageDate: '2027-01-01',
    dailyMetadataCount: 0,
    dailyPromptCount: 0,
    dailyTrackerCount: 0,
    dailyTrendsCount: 0,
    dailyCheckerCount: 0,
    monthlyVideoMonth: '2027-01',
    monthlyVideoCount: 0,
    totalJobsCompleted: 5,
    ...overrides,
  };
}

test('challenge token and AES-GCM sealed payload round-trip strictly for matching UID', () => {
  const baseline: QuotaBaselineSnapshot = {
    uid: 'user_abc_123',
    scope: 'video',
    totalJobsCompleted: 5,
    scopeCount: 0,
    periodKey: '2027-01',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  };
  const now = 1_800_000_000_000;
  const { token, claims } = createQuotaChallengeToken(
    { uid: 'user_abc_123', scope: 'video', baseline, nowMs: now, ttlMs: 120_000 },
    TEST_SECRET
  );
  const sealed = sealQuotaPayload({ ok: true, scene: { title: 'Gold Tunnel' } }, claims, TEST_SECRET);

  const verified = verifyQuotaChallengeToken(token, 'user_abc_123', TEST_SECRET, now + 5000);
  assert.ok(verified);
  const opened = unsealQuotaPayload<{ ok: boolean; scene: { title: string } }>(
    sealed,
    verified,
    TEST_SECRET
  );
  assert.deepEqual(opened, { ok: true, scene: { title: 'Gold Tunnel' } });

  // Rejects another user, expired tokens, and tampered tokens
  assert.equal(verifyQuotaChallengeToken(token, 'other_user', TEST_SECRET, now + 5000), null);
  assert.equal(verifyQuotaChallengeToken(token, 'user_abc_123', TEST_SECRET, now + 125_000), null);
  assert.equal(verifyQuotaChallengeToken(token.slice(0, -2) + 'xx', 'user_abc_123', TEST_SECRET, now + 1000), null);

  // Tampered ciphertext fails GCM authentication
  const tamperedSealed = sealed.slice(0, -3) + 'abc';
  assert.equal(unsealQuotaPayload(tamperedSealed, verified, TEST_SECRET), null);
});

test('verifyFirestoreQuotaIncrement enforces real video quota increase', () => {
  const baseline: QuotaBaselineSnapshot = {
    uid: 'user_abc_123',
    scope: 'video',
    totalJobsCompleted: 5,
    scopeCount: 1,
    periodKey: '2027-01',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  };

  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline,
      liveUser: makeLiveUser({ monthlyVideoCount: 1, totalJobsCompleted: 5 }),
      isAdmin: false,
    }).ok,
    false
  );

  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline,
      liveUser: makeLiveUser({ monthlyVideoCount: 1, totalJobsCompleted: 6 }),
      isAdmin: false,
    }).ok,
    false
  );

  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline,
      liveUser: makeLiveUser({ monthlyVideoCount: 2, totalJobsCompleted: 6 }),
      isAdmin: false,
    }).ok,
    true
  );
});

test('verifyFirestoreQuotaIncrement handles new-month and new-day rollovers', () => {
  const newMonthBaseline: QuotaBaselineSnapshot = {
    uid: 'user_abc_123',
    scope: 'video',
    totalJobsCompleted: 9,
    scopeCount: 5,
    periodKey: '2026-12',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  };
  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline: newMonthBaseline,
      liveUser: makeLiveUser({
        monthlyVideoMonth: '2027-01',
        monthlyVideoCount: 1,
        totalJobsCompleted: 10,
      }),
      isAdmin: false,
    }).ok,
    true
  );

  const newDayBaseline: QuotaBaselineSnapshot = {
    uid: 'user_abc_123',
    scope: 'tracker',
    totalJobsCompleted: 4,
    scopeCount: 1,
    periodKey: '2026-12-31',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  };
  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline: newDayBaseline,
      liveUser: makeLiveUser({
        dailyUsageDate: '2027-01-01',
        dailyTrackerCount: 1,
        totalJobsCompleted: 5,
      }),
      isAdmin: false,
    }).ok,
    true
  );
  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline: newDayBaseline,
      liveUser: makeLiveUser({
        dailyUsageDate: '2026-12-31',
        dailyTrackerCount: 2,
        totalJobsCompleted: 5,
      }),
      isAdmin: false,
    }).ok,
    false
  );
});

test('verifyFirestoreQuotaIncrement allows entitled Pro users without counter increment', () => {
  const baseline: QuotaBaselineSnapshot = {
    uid: 'user_abc_123',
    scope: 'metadata',
    totalJobsCompleted: 5,
    scopeCount: 10,
    periodKey: '2027-01-01',
    todayDhaka: '2027-01-01',
    currentMonthDhaka: '2027-01',
  };
  assert.equal(
    verifyFirestoreQuotaIncrement({
      baseline,
      liveUser: makeLiveUser({
        plan: 'pro',
        proExpiresAtMs: Date.now() + 86_400_000,
        totalJobsCompleted: 5,
      }),
      isAdmin: false,
    }).ok,
    true
  );
});

test('deriveQuotaSealSecret stays deterministic across lambdas in BYOK-only Vercel deployments', () => {
  const keyA = deriveQuotaSealSecret({
    sealSecret: '',
    geminiKey: '',
    apifyToken: '',
    vercelDeploymentId: 'dpl_test_123456',
    projectId: 'pelagic-generator-lc43l',
    databaseId: 'ai-studio-db',
  });
  const keyB = deriveQuotaSealSecret({
    sealSecret: '',
    geminiKey: '',
    apifyToken: '',
    vercelDeploymentId: 'dpl_test_123456',
    projectId: 'pelagic-generator-lc43l',
    databaseId: 'ai-studio-db',
  });
  const keyDifferentDeploy = deriveQuotaSealSecret({
    sealSecret: '',
    geminiKey: '',
    apifyToken: '',
    vercelDeploymentId: 'dpl_other_999999',
    projectId: 'pelagic-generator-lc43l',
    databaseId: 'ai-studio-db',
  });
  assert.ok(keyA.equals(keyB));
  assert.ok(!keyA.equals(keyDifferentDeploy));

  const clusterA = deriveQuotaSealSecret({
    sealSecret: '',
    geminiKey: '',
    apifyToken: '',
    vercelDeploymentId: '',
    projectId: 'pelagic-generator-lc43l',
    databaseId: 'ai-studio-db',
  });
  const clusterB = deriveQuotaSealSecret({
    sealSecret: '',
    geminiKey: '',
    apifyToken: '',
    vercelDeploymentId: '',
    projectId: 'pelagic-generator-lc43l',
    databaseId: 'ai-studio-db',
  });
  assert.ok(clusterA.equals(clusterB));
});

