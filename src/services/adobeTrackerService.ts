import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export type AdobeTrackerStatus = 'pending' | 'reviewing' | 'completed';

export interface AdobeTrackerEntry {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  batchName: string;
  submittedCount: number;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  downloads: number;
  earningsUsd: number;
  status: AdobeTrackerStatus;
  note: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdobeTrackerInput {
  date: string;
  batchName: string;
  submittedCount: number;
  approvedCount: number;
  rejectedCount: number;
  downloads: number;
  earningsUsd: number;
  status?: AdobeTrackerStatus;
  note?: string;
}

function clampInt(value: unknown, max = 1_000_000): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
}

function clampMoney(value: unknown, max = 1_000_000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n * 100) / 100);
}

function sanitizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 10);
}

export function computePendingAndStatus(
  submitted: number,
  approved: number,
  rejected: number,
  explicitStatus?: AdobeTrackerStatus
): { pendingCount: number; status: AdobeTrackerStatus } {
  const pendingCount = Math.max(0, submitted - approved - rejected);
  let status: AdobeTrackerStatus = explicitStatus ?? 'pending';
  if (submitted > 0 && pendingCount === 0) {
    status = 'completed';
  } else if (approved > 0 || rejected > 0) {
    status = explicitStatus === 'completed' ? 'completed' : 'reviewing';
  } else {
    status = 'pending';
  }
  return { pendingCount, status };
}

function buildEntryPayload(input: AdobeTrackerInput) {
  const submittedCount = clampInt(input.submittedCount);
  const approvedCount = clampInt(input.approvedCount);
  const rejectedCount = clampInt(input.rejectedCount);
  const downloads = clampInt(input.downloads);
  const earningsUsd = clampMoney(input.earningsUsd);
  const { pendingCount, status } = computePendingAndStatus(
    submittedCount,
    approvedCount,
    rejectedCount,
    input.status
  );
  const batchName = (input.batchName || '').trim().slice(0, 120) || 'Adobe Stock Batch';
  const note = (input.note || '').trim().slice(0, 300);

  return {
    date: sanitizeDate(input.date),
    batchName,
    submittedCount,
    approvedCount,
    rejectedCount,
    pendingCount,
    downloads,
    earningsUsd,
    status,
    note,
  };
}

function makeEntryId(): string {
  const rand = new Uint8Array(4);
  crypto.getRandomValues(rand);
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `adb_${Date.now()}_${hex}`;
}

export async function listAdobeTrackerEntries(userId: string): Promise<AdobeTrackerEntry[]> {
  const path = `users/${userId}/adobeTracker`;
  try {
    const q = query(collection(db, path), orderBy('date', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdobeTrackerEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createAdobeTrackerEntry(
  userId: string,
  input: AdobeTrackerInput
): Promise<AdobeTrackerEntry> {
  const id = makeEntryId();
  const path = `users/${userId}/adobeTracker/${id}`;
  const clean = buildEntryPayload(input);
  const payload = {
    id,
    userId,
    ...clean,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', userId, 'adobeTracker', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    id,
    userId,
    ...clean,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

export async function updateAdobeTrackerEntry(
  userId: string,
  id: string,
  input: AdobeTrackerInput
): Promise<Omit<AdobeTrackerEntry, 'id' | 'userId' | 'createdAt'>> {
  const path = `users/${userId}/adobeTracker/${id}`;
  const clean = buildEntryPayload(input);
  try {
    await updateDoc(doc(db, 'users', userId, 'adobeTracker', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  return {
    ...clean,
    updatedAt: Timestamp.now(),
  };
}

export async function deleteAdobeTrackerEntry(userId: string, id: string): Promise<void> {
  const path = `users/${userId}/adobeTracker/${id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'adobeTracker', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
