import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface UserReview {
  uid: string;
  authorName: string;
  authorPhotoUrl: string | null;
  rating: number;
  comment: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReviewsSummary {
  total: number;
  average: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export const REVIEW_MAX_COMMENT = 500;
export const REVIEW_MAX_NAME = 80;
export const PUBLIC_REVIEWS_LIMIT = 50;

function sanitizePhotoUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://') || trimmed.length > 500) return null;
  return trimmed;
}

function normalizeReviewDoc(id: string, raw: Partial<UserReview>): UserReview {
  const safeRating =
    typeof raw.rating === 'number' && Number.isFinite(raw.rating)
      ? Math.max(1, Math.min(5, Math.round(raw.rating)))
      : 5;
  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : id,
    authorName:
      typeof raw.authorName === 'string' && raw.authorName.trim()
        ? raw.authorName.trim().slice(0, REVIEW_MAX_NAME)
        : 'Contributor',
    authorPhotoUrl: sanitizePhotoUrl(raw.authorPhotoUrl),
    rating: safeRating,
    comment:
      typeof raw.comment === 'string'
        ? raw.comment.slice(0, REVIEW_MAX_COMMENT)
        : '',
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

export function computeReviewsSummary(reviews: UserReview[]): ReviewsSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  if (reviews.length === 0) {
    return { total: 0, average: 0, distribution };
  }
  let sum = 0;
  for (const r of reviews) {
    const clamped = Math.max(1, Math.min(5, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    sum += clamped;
  }
  return {
    total: reviews.length,
    average: Number((sum / reviews.length).toFixed(1)),
    distribution,
  };
}

export function subscribePublicReviews(
  onUpdate: (reviews: UserReview[]) => void,
  maxItems = PUBLIC_REVIEWS_LIMIT
): () => void {
  const capped = Math.max(1, Math.min(60, Math.round(maxItems)));
  const q = query(
    collection(db, 'reviews'),
    orderBy('updatedAt', 'desc'),
    limit(capped)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeReviewDoc(d.id, d.data() as Partial<UserReview>)
      );
      onUpdate(list);
    },
    (err) => {
      console.warn('Reviews listener error:', err);
      onUpdate([]);
    }
  );
}

export async function fetchPublicReviews(
  maxItems = PUBLIC_REVIEWS_LIMIT
): Promise<UserReview[]> {
  const capped = Math.max(1, Math.min(60, Math.round(maxItems)));
  const q = query(
    collection(db, 'reviews'),
    orderBy('updatedAt', 'desc'),
    limit(capped)
  );
  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      normalizeReviewDoc(d.id, d.data() as Partial<UserReview>)
    );
  } catch (err) {
    console.warn('Failed to fetch public reviews:', err);
    return [];
  }
}

export async function saveUserReview(input: {
  uid: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  rating: number;
  comment: string;
}): Promise<void> {
  const path = `reviews/${input.uid}`;
  const ref = doc(db, 'reviews', input.uid);
  const safeName = input.authorName.trim().slice(0, REVIEW_MAX_NAME) || 'Contributor';
  const safePhoto = sanitizePhotoUrl(input.authorPhotoUrl);
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const safeComment = input.comment.trim().slice(0, REVIEW_MAX_COMMENT);

  let existsAlready = false;
  try {
    const snap = await getDoc(ref);
    existsAlready = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (existsAlready) {
      await updateDoc(ref, {
        authorName: safeName,
        authorPhotoUrl: safePhoto,
        rating: safeRating,
        comment: safeComment,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: input.uid,
        authorName: safeName,
        authorPhotoUrl: safePhoto,
        rating: safeRating,
        comment: safeComment,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteUserReview(targetUid: string): Promise<void> {
  const path = `reviews/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'reviews', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function formatReviewDate(ts: Timestamp | null | undefined): string {
  if (!ts) return 'এখনই';
  try {
    return new Date(ts.toMillis()).toLocaleDateString('bn-BD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Dhaka',
    });
  } catch {
    return '';
  }
}
