import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDetailedProCountdown,
  detectExpiredPlansToDowngrade,
  getNextProExpiryTimestampMs,
} from './proExpiry';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

test('computeDetailedProCountdown returns accurate remaining days and progress for 30-day active Pro', () => {
  const now = Date.UTC(2026, 11, 10, 6, 0, 0);
  const startedAt = now - 5 * DAY_MS;
  const expiresAt = startedAt + 30 * DAY_MS;

  const info = computeDetailedProCountdown(startedAt, expiresAt, now);
  assert.ok(info);
  assert.equal(info.isActive, true);
  assert.equal(info.isExpired, false);
  assert.equal(info.totalDays, 30);
  assert.equal(info.elapsedDays, 6);
  assert.equal(info.remainingDays, 25);
  assert.equal(info.remainingSummaryBn, '25 দিন বাকি');
  assert.equal(info.progressPercent, 17);
});

test('computeDetailedProCountdown shows hours and minutes when less than 24 hours remain', () => {
  const now = Date.UTC(2026, 11, 30, 6, 0, 0);
  const startedAt = now - 29 * DAY_MS - 18 * HOUR_MS;
  const expiresAt = now + 5 * HOUR_MS + 20 * MINUTE_MS;

  const info = computeDetailedProCountdown(startedAt, expiresAt, now);
  assert.ok(info);
  assert.equal(info.isActive, true);
  assert.equal(info.remainingDays, 1);
  assert.equal(info.remainingHours, 5);
  assert.equal(info.remainingMinutes, 20);
  assert.equal(info.remainingSummaryBn, '5 ঘণ্টা 20 মিনিট বাকি');
});

test('computeDetailedProCountdown marks plan expired cleanly at exact expiry boundary', () => {
  const expiry = Date.UTC(2026, 11, 30, 12, 0, 0);
  const startedAt = expiry - 30 * DAY_MS;

  const info = computeDetailedProCountdown(startedAt, expiry, expiry);
  assert.ok(info);
  assert.equal(info.isActive, false);
  assert.equal(info.isExpired, true);
  assert.equal(info.remainingDays, 0);
  assert.equal(info.progressPercent, 100);
  assert.equal(info.remainingSummaryBn, 'মেয়াদ শেষ');
});

test('detectExpiredPlansToDowngrade catches expired Pro or Video Pro without touching active plans', () => {
  const now = 1_798_600_000_000;
  assert.deepEqual(
    detectExpiredPlansToDowngrade({
      plan: 'pro',
      proExpiresAtMs: now - 1000,
      videoPlan: 'pro',
      videoExpiresAtMs: now + 5 * DAY_MS,
      nowMs: now,
    }),
    { downgradePro: true, downgradeVideo: false, anyExpired: true }
  );

  assert.deepEqual(
    detectExpiredPlansToDowngrade({
      plan: 'pro',
      proExpiresAtMs: now + 10 * DAY_MS,
      videoPlan: 'free',
      videoExpiresAtMs: now - 5 * DAY_MS,
      nowMs: now,
    }),
    { downgradePro: false, downgradeVideo: false, anyExpired: false }
  );
});

test('getNextProExpiryTimestampMs picks the soonest active future expiry timestamp', () => {
  const now = 1_798_600_000_000;
  assert.equal(
    getNextProExpiryTimestampMs({
      plan: 'pro',
      proExpiresAtMs: now + 10 * DAY_MS,
      videoPlan: 'pro',
      videoExpiresAtMs: now + 2 * DAY_MS,
      nowMs: now,
    }),
    now + 2 * DAY_MS
  );

  assert.equal(
    getNextProExpiryTimestampMs({
      plan: 'pro',
      proExpiresAtMs: now - 500,
      videoPlan: 'free',
      videoExpiresAtMs: null,
      nowMs: now,
    }),
    null
  );
});
