import crypto from 'node:crypto';
import {
  DAILY_SCOPE_FIELDS,
  resolvePlanEntitlements,
  type DailyQuotaScope,
  type QuotaKind,
} from './quotaTracking.ts';

export interface QuotaBaselineSnapshot {
  uid: string;
  scope: QuotaKind;
  totalJobsCompleted: number;
  scopeCount: number;
  periodKey: string; // todayDhaka for daily scopes, currentMonthDhaka for video
  todayDhaka: string;
  currentMonthDhaka: string;
}

export interface QuotaChallengeClaims {
  v: 1;
  uid: string;
  scope: QuotaKind;
  nonce: string;
  exp: number;
  baseline: QuotaBaselineSnapshot;
}

export interface LiveFirestoreUserSnapshot {
  uid: string;
  plan: 'free' | 'pro';
  proExpiresAtMs: number | null;
  videoPlan: 'free' | 'pro';
  videoExpiresAtMs: number | null;
  dailyUsageDate: string;
  dailyMetadataCount: number;
  dailyPromptCount: number;
  dailyTrackerCount: number;
  dailyTrendsCount: number;
  dailyCheckerCount: number;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  totalJobsCompleted: number;
}

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

export function deriveQuotaSealSecret(envOverrides?: {
  sealSecret?: string;
  geminiKey?: string;
  apifyToken?: string;
  vercelDeploymentId?: string;
  projectId?: string;
  databaseId?: string;
}): Buffer {
  const sealSecret = (envOverrides?.sealSecret ?? process.env.QUOTA_SEAL_SECRET ?? '').trim();
  const geminiKey = (envOverrides?.geminiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  const apifyToken = (envOverrides?.apifyToken ?? process.env.APIFY_API_TOKEN ?? '').trim();
  const vercelEntropy = [
    envOverrides?.vercelDeploymentId ??
      process.env.VERCEL_DEPLOYMENT_ID ??
      process.env.VERCEL_GIT_COMMIT_SHA ??
      '',
    process.env.VERCEL_PROJECT_ID ?? '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL ?? '',
    process.env.VERCEL_ENV ?? '',
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('|');
  const projectId = (envOverrides?.projectId ?? '').trim();
  const databaseId = (envOverrides?.databaseId ?? '').trim();
  const projectClusterEntropy =
    projectId && databaseId ? `cluster:${projectId}:${databaseId}` : '';
  const serverEntropy =
    sealSecret ||
    geminiKey ||
    apifyToken ||
    vercelEntropy ||
    projectClusterEntropy ||
    EPHEMERAL_FALLBACK_KEY;
  return crypto
    .createHash('sha256')
    .update(`roy-quota-seal:v1|${serverEntropy}|${projectId}|${databaseId}`)
    .digest();
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64url');
}

function fromBase64Url(str: string): Buffer {
  return Buffer.from(str, 'base64url');
}

export function createQuotaChallengeToken(
  claims: Omit<QuotaChallengeClaims, 'v' | 'nonce' | 'exp'> & { ttlMs?: number; nowMs?: number },
  secretKey: Buffer
): { token: string; claims: QuotaChallengeClaims } {
  const nowMs = claims.nowMs ?? Date.now();
  const ttlMs = Math.max(10_000, Math.min(10 * 60_000, claims.ttlMs ?? 180_000));
  const fullClaims: QuotaChallengeClaims = {
    v: 1,
    uid: claims.uid,
    scope: claims.scope,
    nonce: crypto.randomBytes(12).toString('hex'),
    exp: nowMs + ttlMs,
    baseline: claims.baseline,
  };
  const bodyB64 = toBase64Url(Buffer.from(JSON.stringify(fullClaims), 'utf8'));
  const sigB64 = toBase64Url(crypto.createHmac('sha256', secretKey).update(bodyB64).digest());
  return { token: `${bodyB64}.${sigB64}`, claims: fullClaims };
}

export function verifyQuotaChallengeToken(
  token: string,
  expectedUid: string,
  secretKey: Buffer,
  nowMs: number = Date.now()
): QuotaChallengeClaims | null {
  if (typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= token.length - 1) return null;
  const bodyB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!bodyB64 || !sigB64 || sigB64.includes('.')) return null;

  const expectedSig = crypto.createHmac('sha256', secretKey).update(bodyB64).digest();
  let providedSig: Buffer;
  try {
    providedSig = fromBase64Url(sigB64);
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(bodyB64).toString('utf8')) as QuotaChallengeClaims;
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.uid !== 'string' ||
      parsed.uid !== expectedUid ||
      typeof parsed.nonce !== 'string' ||
      parsed.nonce.length < 8 ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      nowMs > parsed.exp ||
      !parsed.baseline ||
      parsed.baseline.uid !== expectedUid
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sealQuotaPayload(
  payload: unknown,
  claims: QuotaChallengeClaims,
  secretKey: Buffer
): string {
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(`${claims.uid}|${claims.scope}|${claims.nonce}`, 'utf8');
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey, iv);
  cipher.setAAD(aad);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${toBase64Url(iv)}.${toBase64Url(tag)}.${toBase64Url(ciphertext)}`;
}

export function unsealQuotaPayload<T = Record<string, unknown>>(
  sealedPayload: string,
  claims: QuotaChallengeClaims,
  secretKey: Buffer
): T | null {
  if (typeof sealedPayload !== 'string') return null;
  const parts = sealedPayload.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = fromBase64Url(parts[0]);
    const tag = fromBase64Url(parts[1]);
    const ciphertext = fromBase64Url(parts[2]);
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;
    const aad = Buffer.from(`${claims.uid}|${claims.scope}|${claims.nonce}`, 'utf8');
    const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(plaintext.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function verifyFirestoreQuotaIncrement(params: {
  baseline: QuotaBaselineSnapshot;
  liveUser: LiveFirestoreUserSnapshot;
  isAdmin: boolean;
  nowMs?: number;
}): { ok: boolean; reason?: string } {
  const { baseline, liveUser, isAdmin } = params;
  const nowMs = params.nowMs ?? Date.now();
  if (isAdmin) {
    return { ok: true };
  }
  if (liveUser.uid && liveUser.uid !== baseline.uid) {
    return { ok: false, reason: 'UID_MISMATCH' };
  }

  const entitlements = resolvePlanEntitlements({
    plan: liveUser.plan,
    proExpiresAtMs: liveUser.proExpiresAtMs,
    videoPlan: liveUser.videoPlan,
    videoExpiresAtMs: liveUser.videoExpiresAtMs,
    nowMs,
  });
  const entitledPro =
    baseline.scope === 'video' ? entitlements.videoProActive : entitlements.hasAnyProActive;
  if (entitledPro) {
    return { ok: true };
  }

  if (liveUser.totalJobsCompleted <= baseline.totalJobsCompleted) {
    return { ok: false, reason: 'TOTAL_NOT_INCREMENTED' };
  }

  if (baseline.scope === 'video') {
    if (liveUser.monthlyVideoMonth !== baseline.currentMonthDhaka) {
      return { ok: false, reason: 'MONTH_MISMATCH' };
    }
    const minRequired =
      baseline.periodKey === baseline.currentMonthDhaka ? baseline.scopeCount + 1 : 1;
    if (liveUser.monthlyVideoCount < minRequired) {
      return { ok: false, reason: 'VIDEO_COUNT_NOT_INCREMENTED' };
    }
    return { ok: true };
  }

  const dailyScope: DailyQuotaScope = baseline.scope;
  const fieldName = DAILY_SCOPE_FIELDS[dailyScope];
  if (liveUser.dailyUsageDate !== baseline.todayDhaka) {
    return { ok: false, reason: 'DAY_MISMATCH' };
  }
  const liveCount = Number(liveUser[fieldName] ?? 0);
  const minRequired =
    baseline.periodKey === baseline.todayDhaka ? baseline.scopeCount + 1 : 1;
  if (liveCount < minRequired) {
    return { ok: false, reason: 'DAILY_COUNT_NOT_INCREMENTED' };
  }
  return { ok: true };
}
