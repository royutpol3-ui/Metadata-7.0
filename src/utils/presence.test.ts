import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPresenceMap,
  formatPresenceAgo,
  getActiveOnlineUsers,
  isPresenceOnline,
  PRESENCE_ONLINE_WINDOW_MS,
  sanitizePresenceStatus,
  sanitizePresenceTab,
  type UserPresenceRecord,
} from './presence';

test('sanitizePresenceTab and sanitizePresenceStatus return safe defaults for unknown values', () => {
  assert.equal(sanitizePresenceTab('motion'), 'motion');
  assert.equal(sanitizePresenceTab('metadata'), 'metadata');
  assert.equal(sanitizePresenceTab('unknown-tab'), 'idle');
  assert.equal(sanitizePresenceTab(null), 'idle');
  assert.equal(sanitizePresenceStatus('working'), 'working');
  assert.equal(sanitizePresenceStatus('online'), 'online');
  assert.equal(sanitizePresenceStatus('busy'), 'online');
});

test('isPresenceOnline honors the 3-minute online window and ignores stale entries', () => {
  const now = 1_750_000_000_000;
  assert.equal(isPresenceOnline({ lastSeenAtMs: now - 10_000 }, now), true);
  assert.equal(isPresenceOnline({ lastSeenAtMs: now - PRESENCE_ONLINE_WINDOW_MS }, now), true);
  assert.equal(isPresenceOnline({ lastSeenAtMs: now - PRESENCE_ONLINE_WINDOW_MS - 1 }, now), false);
  assert.equal(isPresenceOnline({ lastSeenAtMs: 0 }, now), false);
  assert.equal(isPresenceOnline(null, now), false);
});

test('getActiveOnlineUsers deduplicates by uid, drops offline users, and puts working users first', () => {
  const now = 1_750_000_000_000;
  const rows: UserPresenceRecord[] = [
    {
      uid: 'u1',
      email: 'old@example.com',
      displayName: 'Old',
      currentTab: 'idle',
      status: 'online',
      lastSeenAtMs: now - 600_000,
    },
    {
      uid: 'u2',
      email: 'online@example.com',
      displayName: 'Online',
      currentTab: 'metadata',
      status: 'online',
      lastSeenAtMs: now - 15_000,
    },
    {
      uid: 'u3',
      email: 'worker@example.com',
      displayName: 'Worker',
      currentTab: 'motion',
      status: 'working',
      lastSeenAtMs: now - 50_000,
    },
    {
      uid: 'u2',
      email: 'online@example.com',
      displayName: 'Online Updated',
      currentTab: 'prompt',
      status: 'online',
      lastSeenAtMs: now - 5_000,
    },
  ];
  const map = buildPresenceMap(rows);
  assert.equal(map.get('u2')?.currentTab, 'prompt');

  const active = getActiveOnlineUsers(rows, now);
  assert.deepEqual(
    active.map((u) => u.uid),
    ['u3', 'u2']
  );
  assert.equal(active[0].status, 'working');
  assert.equal(active[1].currentTab, 'prompt');
});

test('formatPresenceAgo outputs concise Bengali labels', () => {
  const now = 1_750_000_000_000;
  assert.equal(formatPresenceAgo(now - 4_000, now), 'এইমাত্র');
  assert.equal(formatPresenceAgo(now - 35_000, now), '35 সে. আগে');
  assert.equal(formatPresenceAgo(now - 120_000, now), '2 মি. আগে');
  assert.equal(formatPresenceAgo(now - 3_600_000, now), '1 ঘণ্টা আগে');
});
