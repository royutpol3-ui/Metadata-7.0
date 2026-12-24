import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkArray,
  computeSafeConcurrency,
  isDailyQuotaErrorText,
  parseRetryDelayMs,
  runWithConcurrency,
  shouldRetryStatus,
} from './batchUtils.ts';

test('chunkArray splits lists into bounded batches', () => {
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5, 6, 7], 3), [[1, 2, 3], [4, 5, 6], [7]]);
  assert.deepEqual(chunkArray([], 5), []);
  assert.deepEqual(chunkArray([1, 2], 5), [[1, 2]]);
});

test('shouldRetryStatus skips daily-quota 429s and non-transient errors', () => {
  assert.equal(shouldRetryStatus(429), true);
  assert.equal(
    shouldRetryStatus(429, 'Rate limit exceeded (limit: 20 requests per day on Free Tier).'),
    false
  );
  assert.equal(isDailyQuotaErrorText('Please retry in 18h36m1s'), true);
  assert.equal(shouldRetryStatus(503), true);
  assert.equal(shouldRetryStatus(400), false);
  assert.equal(shouldRetryStatus(401), false);
  assert.equal(shouldRetryStatus(402), false);
  assert.equal(shouldRetryStatus(413), false);
});

test('parseRetryDelayMs honors Retry-After and caps exponential backoff', () => {
  assert.equal(parseRetryDelayMs(1, { retryAfterHeader: '2' }), 2000);
  assert.equal(parseRetryDelayMs(1, { retryAfterHeader: '99', maxMs: 5000 }), 5000);
  assert.equal(parseRetryDelayMs(1, { baseMs: 500, jitter: 0 }), 500);
  assert.equal(parseRetryDelayMs(3, { baseMs: 500, jitter: 0 }), 2000);
  assert.equal(parseRetryDelayMs(10, { baseMs: 500, maxMs: 5000, jitter: 0 }), 5000);
});

test('computeSafeConcurrency caps free users safely and allows parallelism for Pro/Admin', () => {
  assert.equal(computeSafeConcurrency(true, 0, 4), 4);
  assert.equal(computeSafeConcurrency(false, 5), 2);
  assert.equal(computeSafeConcurrency(false, 1), 1);
  assert.equal(computeSafeConcurrency(false, 0), 1);
});

test('runWithConcurrency runs items in parallel, isolates failures, and stops cleanly', async () => {
  let active = 0;
  let peak = 0;
  const progressCounts: number[] = [];

  const summary = await runWithConcurrency({
    items: [1, 2, 3, 4, 5, 6],
    concurrency: 3,
    onProgress: (completed) => progressCounts.push(completed),
    worker: async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 15));
      active -= 1;
      if (item === 4) throw new Error('boom');
      return item === 2 ? 'error' : 'ok';
    },
  });

  assert.equal(peak > 1 && peak <= 3, true);
  assert.equal(summary.completed, 6);
  assert.equal(summary.succeeded, 4);
  assert.equal(summary.failed, 2);
  assert.equal(summary.stopped, false);
  assert.deepEqual(progressCounts, [1, 2, 3, 4, 5, 6]);
});
