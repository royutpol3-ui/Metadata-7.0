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

  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid;
  const scope = payload.scope;
  const challengeToken = typeof payload.challengeToken === 'string' ? payload.challengeToken : '';
  const sealedPayload = typeof payload.sealedPayload === 'string' ? payload.sealedPayload : '';

  if (!uid || !currentUser || !currentUser.emailVerified || !scope || !VALID_SCOPES.has(scope) || !challengeToken || !sealedPayload) {
    console.error('[QuotaSync] Invalid auth or challenge state for client quota commit:', {
      hasUser: Boolean(currentUser),
      emailVerified: Boolean(currentUser?.emailVerified),
      scope,
      hasChallenge: Boolean(challengeToken),
      hasSealed: Boolean(sealedPayload),
    });
    throw new SealedQuotaClaimError(
      'INVALID_QUOTA_CHALLENGE',
      payload.message || 'ফ্রি কোটা যাচাই করা যায়নি। অনুগ্রহ করে লগইন চেক করে আবার চেষ্টা করুন।'
    );
  }

  let commitRes = await commitClientQuotaUsage(uid, scope, {
    todayDhaka: payload.todayDhaka,
    currentMonthDhaka: payload.currentMonthDhaka,
  });

  if (!commitRes.ok && commitRes.code === 'CLIENT_COMMIT_FAILED') {
    console.warn('[QuotaSync] Transient client commit failure; forcing ID token refresh and retrying once:', {
      uid,
      scope,
      code: commitRes.code,
      detail: commitRes.detail,
    });
    await new Promise((r) => window.setTimeout(r, 250));
    try {
      await currentUser.getIdToken(true);
    } catch {
      // Ignore refresh failure and let retry report final state
    }
    commitRes = await commitClientQuotaUsage(uid, scope, {
      todayDhaka: payload.todayDhaka,
      currentMonthDhaka: payload.currentMonthDhaka,
    });
  }

  if (!commitRes.ok) {
    if (commitRes.code === 'QUOTA_EXCEEDED') {
      throw new QuotaExceededError(commitRes.message);
    }
    console.error('[QuotaSync] Client quota commit failed:', {
      uid,
      scope,
      code: commitRes.code,
      detail: commitRes.detail,
      message: commitRes.message,
    });
    const detailSuffix =
      commitRes.detail && commitRes.detail !== 'unknown'
        ? ` [${commitRes.detail.toUpperCase()}]`
        : '';
    throw new SealedQuotaClaimError(commitRes.code, `${commitRes.message}${detailSuffix}`);
  }

  let activeToken = idToken;
  const callClaim = async (tokenToUse: string) =>
    fetch('/api/ai/claim-sealed-quota', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenToUse}`,
      },
      body: JSON.stringify({ challengeToken, sealedPayload }),
    });

  let claimRes: Response | null = null;
  let lastClaimErr: unknown = null;
  const retryDelays = [0, 350, 750];
  for (let i = 0; i < retryDelays.length; i += 1) {
    if (retryDelays[i] > 0) {
      await new Promise((r) => window.setTimeout(r, retryDelays[i]));
      try {
        activeToken = await currentUser.getIdToken(true);
      } catch {
        // Fall back to existing token
      }
    }
    try {
      const candidate = await callClaim(activeToken);
      if (
        (candidate.status === 401 ||
          candidate.status === 403 ||
          candidate.status === 502 ||
          candidate.status === 503) &&
        i < retryDelays.length - 1
      ) {
        continue;
      }
      claimRes = candidate;
      break;
    } catch (fetchErr) {
      lastClaimErr = fetchErr;
      if (i >= retryDelays.length - 1) {
        break;
      }
    }
  }

  if (!claimRes) {
    console.error('[QuotaSync] Network failure calling /api/ai/claim-sealed-quota:', lastClaimErr);
    throw new SealedQuotaClaimError(
      'NETWORK_ERROR',
      'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। পেজটি রিলোড না করেই আবার চেষ্টা করুন।'
    );
  }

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
    console.error('[QuotaSync] Claim sealed quota rejected:', {
      uid,
      scope,
      status: claimRes.status,
      code,
      detail: claimData.detail,
      message: claimData.message,
    });
    throw new SealedQuotaClaimError(
      code,
      `${claimData.message || 'ফ্রি কোটা আপডেট যাচাই করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।'}${suffix}`
    );
  }

  return claimData;
}
