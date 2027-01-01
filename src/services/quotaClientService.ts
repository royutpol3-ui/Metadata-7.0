import { auth } from './firebase';
import { commitClientQuotaUsage } from './accountService';
import type { QuotaKind } from '../utils/quotaTracking';

export class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

export class SealedQuotaClaimError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SealedQuotaClaimError';
    this.code = code;
  }
}

export interface SealedQuotaEnvelope {
  ok?: boolean;
  code?: string;
  scope?: QuotaKind;
  todayDhaka?: string;
  currentMonthDhaka?: string;
  challengeToken?: string;
  sealedPayload?: string;
  message?: string;
}

const VALID_SCOPES = new Set<QuotaKind>([
  'metadata',
  'prompt',
  'tracker',
  'trends',
  'checker',
  'video',
]);

/**
 * Resolves a `QUOTA_CLIENT_COMMIT_REQUIRED` response seamlessly via the Firebase Web SDK
 * (`commitClientQuotaUsage`) + cryptographic proof exchange (`/api/ai/claim-sealed-quota`).
 * On the normal fast path, returns `payload` immediately without any extra round-trip.
 */
export async function resolveClientCommittedQuotaIfRequired<T extends object>(
  payload: T & SealedQuotaEnvelope,
  idToken: string
): Promise<T> {
  if (payload.code !== 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    return payload;
  }

  const uid = auth.currentUser?.uid;
  const scope = payload.scope;
  const challengeToken = typeof payload.challengeToken === 'string' ? payload.challengeToken : '';
  const sealedPayload = typeof payload.sealedPayload === 'string' ? payload.sealedPayload : '';

  if (!uid || !scope || !VALID_SCOPES.has(scope) || !challengeToken || !sealedPayload) {
    throw new SealedQuotaClaimError(
      'INVALID_QUOTA_CHALLENGE',
      payload.message || 'ফ্রি কোটা যাচাই করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'
    );
  }

  const commitRes = await commitClientQuotaUsage(uid, scope, {
    todayDhaka: payload.todayDhaka,
    currentMonthDhaka: payload.currentMonthDhaka,
  });

  if (!commitRes.ok) {
    if (commitRes.code === 'QUOTA_EXCEEDED') {
      throw new QuotaExceededError(commitRes.message);
    }
    throw new SealedQuotaClaimError(commitRes.code, commitRes.message);
  }

  const claimRes = await fetch('/api/ai/claim-sealed-quota', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ challengeToken, sealedPayload }),
  });

  const claimData = (await claimRes.json().catch(() => ({}))) as T & {
    code?: string;
    detail?: string;
    message?: string;
  };

  if (claimRes.status === 402 || claimData.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(claimData.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!');
  }

  if (!claimRes.ok) {
    const code = claimData.code || 'QUOTA_COMMIT_NOT_VERIFIED';
    const suffix = claimData.detail ? ` [${claimData.detail}]` : '';
    throw new SealedQuotaClaimError(
      code,
      `${claimData.message || 'ফ্রি কোটা আপডেট যাচাই করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'}${suffix}`
    );
  }

  return claimData;
}
