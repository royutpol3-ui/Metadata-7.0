import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { toEpochMillisSafe } from '../utils/activityTracking';
import {
  type PresenceStatus,
  type PresenceTabKey,
  sanitizePresenceStatus,
  sanitizePresenceTab,
  type UserPresenceRecord,
} from '../utils/presence';

function mapPresenceDoc(docId: string, raw: Record<string, unknown>): UserPresenceRecord {
  const rawUid = typeof raw.uid === 'string' ? raw.uid.trim() : '';
  const uid = rawUid || String(docId || '').trim();
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const rawName = typeof raw.displayName === 'string' ? raw.displayName.trim() : '';
  const fallbackName = email.includes('@') ? email.split('@')[0] : email || 'Contributor';
  return {
    uid,
    email,
    displayName: (rawName || fallbackName).slice(0, 120),
    currentTab: sanitizePresenceTab(raw.currentTab),
    status: sanitizePresenceStatus(raw.status),
    lastSeenAtMs: toEpochMillisSafe(raw.lastSeenAt) ?? 0,
  };
}

export async function upsertMyPresence(
  user: Pick<User, 'uid' | 'email' | 'displayName'>,
  currentTab: PresenceTabKey,
  status: PresenceStatus
): Promise<void> {
  if (!user?.uid) return;
  const email = (user.email || '').trim().toLowerCase().slice(0, 200);
  const displayName = (user.displayName || email.split('@')[0] || 'Contributor')
    .trim()
    .slice(0, 120);
  try {
    await setDoc(doc(db, 'presence', user.uid), {
      uid: user.uid,
      email,
      displayName,
      currentTab: sanitizePresenceTab(currentTab),
      status: sanitizePresenceStatus(status),
      lastSeenAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal: presence heartbeat must never interrupt the user's workflow
    console.warn('Presence heartbeat skipped:', err);
  }
}

export async function removeMyPresence(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'presence', uid));
  } catch {
    // Best-effort cleanup on sign-out
  }
}

export function subscribeOnlinePresence(
  onUpdate: (entries: UserPresenceRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'presence'), orderBy('lastSeenAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapPresenceDoc(d.id, d.data() as Record<string, unknown>))
        .filter((item) => Boolean(item.uid));
      onUpdate(items);
    },
    (err) => {
      console.warn('Admin presence live sync warning:', err);
      onError?.(err);
    }
  );
}
