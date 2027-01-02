export type PresenceTabKey =
  | 'metadata'
  | 'prompt'
  | 'seo'
  | 'tracker'
  | 'motion'
  | 'upscale'
  | 'trends'
  | 'calendar'
  | 'checker'
  | 'pricing'
  | 'idle';

export type PresenceStatus = 'online' | 'working';

export interface UserPresenceRecord {
  uid: string;
  email: string;
  displayName: string;
  currentTab: PresenceTabKey;
  status: PresenceStatus;
  lastSeenAtMs: number;
}

export const PRESENCE_ONLINE_WINDOW_MS = 3 * 60 * 1000;
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 90 * 1000;

export const PRESENCE_TAB_KEYS: readonly PresenceTabKey[] = [
  'metadata',
  'prompt',
  'seo',
  'tracker',
  'motion',
  'upscale',
  'trends',
  'calendar',
  'checker',
  'pricing',
  'idle',
] as const;

export const PRESENCE_TAB_LABELS: Record<PresenceTabKey, string> = {
  metadata: 'মেটাডেটা',
  prompt: 'প্রম্পট',
  seo: 'অফলাইন SEO',
  tracker: 'ট্র্যাকার',
  motion: 'মোশন ভিডিও',
  upscale: 'AI আপস্কেল',
  trends: 'ট্রেন্ডিং নিস',
  calendar: 'ইভেন্ট ক্যালেন্ডার',
  checker: 'রিজেকশন চেকার',
  pricing: 'প্রাইসিং',
  idle: 'ড্যাশবোর্ড',
};

export function sanitizePresenceTab(raw: unknown): PresenceTabKey {
  if (typeof raw === 'string' && PRESENCE_TAB_KEYS.includes(raw as PresenceTabKey)) {
    return raw as PresenceTabKey;
  }
  return 'idle';
}

export function sanitizePresenceStatus(raw: unknown): PresenceStatus {
  return raw === 'working' ? 'working' : 'online';
}

export function isPresenceOnline(
  entry: Pick<UserPresenceRecord, 'lastSeenAtMs'> | null | undefined,
  nowMs: number,
  windowMs: number = PRESENCE_ONLINE_WINDOW_MS
): boolean {
  if (!entry || !Number.isFinite(entry.lastSeenAtMs) || entry.lastSeenAtMs <= 0) {
    return false;
  }
  const age = nowMs - entry.lastSeenAtMs;
  return age <= windowMs;
}

export function formatPresenceAgo(lastSeenAtMs: number, nowMs: number): string {
  if (!Number.isFinite(lastSeenAtMs) || lastSeenAtMs <= 0) return 'অজানা';
  const diffSec = Math.max(0, Math.floor((nowMs - lastSeenAtMs) / 1000));
  if (diffSec < 15) return 'এইমাত্র';
  if (diffSec < 60) return `${diffSec} সে. আগে`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} মি. আগে`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} ঘণ্টা আগে`;
}

export function buildPresenceMap(
  entries: readonly UserPresenceRecord[]
): Map<string, UserPresenceRecord> {
  const map = new Map<string, UserPresenceRecord>();
  for (const entry of entries) {
    if (!entry.uid) continue;
    const prev = map.get(entry.uid);
    if (!prev || entry.lastSeenAtMs >= prev.lastSeenAtMs) {
      map.set(entry.uid, entry);
    }
  }
  return map;
}

export function getActiveOnlineUsers(
  entries: readonly UserPresenceRecord[],
  nowMs: number,
  windowMs: number = PRESENCE_ONLINE_WINDOW_MS
): UserPresenceRecord[] {
  const deduped = Array.from(buildPresenceMap(entries).values());
  return deduped
    .filter((entry) => isPresenceOnline(entry, nowMs, windowMs))
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'working' ? -1 : 1;
      }
      return b.lastSeenAtMs - a.lastSeenAtMs;
    });
}
