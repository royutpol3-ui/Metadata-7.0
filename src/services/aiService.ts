import { auth } from './firebase';
import {
  isDailyQuotaErrorText,
  parseRetryDelayMs,
  shouldRetryStatus,
} from '../utils/batchUtils';
import type {
  NicheAssetType,
  NichePromptItem,
  TrendAssetFilter,
  TrendSourceLink,
  TrendWindowDays,
  TrendingNicheItem,
} from '../utils/trendingNiches';
import {
  buildLocalNichePrompts,
  buildLocalTrendingNiches,
} from '../utils/localFallback';
import type { AiVisionScanResult, CheckerAssetType } from '../utils/rejectionChecker';
import type { PlatformId } from '../types/metadata';
import {
  QuotaExceededError,
  resolveClientCommittedQuotaIfRequired,
} from './quotaClientService';
import {
  ensureCopyrightSafePrompt,
  enhanceStockPrompt,
} from '../utils/promptSafety';

export { QuotaExceededError };

function isAiServerUnavailable(res: Response, payload: { code?: string }): boolean {
  if (
    payload.code === 'QUOTA_RECORD_FAILED' ||
    payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED' ||
    payload.code === 'QUOTA_COMMIT_NOT_VERIFIED'
  ) {
    return false;
  }
  return (
    res.status === 404 ||
    res.status === 503 ||
    payload.code === 'API_KEY_INVALID' ||
    payload.code === 'SERVER_KEY_MISSING'
  );
}

const USER_GEMINI_KEY_STORAGE = 'roy-metadata-pro:user-gemini-key:v1';
const USER_GEMINI_BACKUP_KEY_STORAGE = 'roy-metadata-pro:user-gemini-key-backup:v1';

export interface AiServerStatus {
  ok: boolean;
  aiConfigured: boolean;
  model: string;
  dailyFreeLimit: number;
  dailyLimits?: {
    metadata: number;
    prompt: number;
    tracker: number;
    trends: number;
    checker?: number;
  };
  features?: {
    metadata: boolean;
    seo: boolean;
    tracker: boolean;
    motion: boolean;
    upscale: boolean;
    trends: boolean;
    calendar: boolean;
    checker: boolean;
  };
  allowOwnKeyBypassLimits?: boolean;
  monthlyFreeVideoLimit?: number;
  maxBatchSize?: number;
  todayDhaka: string;
  currentMonthDhaka?: string;
}

export interface GeneratedMetadata {
  title: string;
  description: string;
  keywords: string[];
  adobeCategoryId: number;
  adobeCategoryName: string;
  shutterstockCategory: string;
  shutterstockSecondaryCategory: string;
  freepikCategory: string;
  isIllustration: boolean;
}

export interface QuotaUpdate {
  dailyUsageDate: string;
  dailyUsageCount: number;
  dailyMetadataCount?: number;
  dailyPromptCount?: number;
  dailyTrackerCount?: number;
  dailyTrendsCount?: number;
  dailyCheckerCount?: number;
  monthlyVideoMonth?: string;
  monthlyVideoCount?: number;
  monthlyVideoLimit?: number;
  activityDate?: string;
  lastToolUsed?: string;
  totalJobsCompleted: number;
  limit: number;
  scope?: 'metadata' | 'prompt' | 'tracker' | 'trends' | 'checker' | 'video';
  unlimited: boolean;
}

function readStorageKey(storageKey: string): string {
  try {
    return (window.localStorage.getItem(storageKey) || '').trim();
  } catch {
    return '';
  }
}

function writeStorageKey(storageKey: string, rawKey: string): string {
  const cleaned = rawKey.trim();
  try {
    if (cleaned) {
      window.localStorage.setItem(storageKey, cleaned);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore private-mode storage errors
  }
  return cleaned;
}

export function getUserPrimaryGeminiApiKey(): string {
  return readStorageKey(USER_GEMINI_KEY_STORAGE);
}

export function getUserGeminiBackupApiKey(): string {
  return readStorageKey(USER_GEMINI_BACKUP_KEY_STORAGE);
}

/** Returns the active primary key, or falls back to the backup key if primary is empty. */
export function getUserGeminiApiKey(): string {
  const primary = getUserPrimaryGeminiApiKey();
  if (primary.length >= 20) return primary;
  const backup = getUserGeminiBackupApiKey();
  if (backup.length >= 20) return backup;
  return primary || backup;
}

export function getUserGeminiApiKeys(): {
  primary: string;
  backup: string;
  activeKeys: string[];
} {
  const primary = getUserPrimaryGeminiApiKey();
  const backup = getUserGeminiBackupApiKey();
  const activeKeys: string[] = [];
  if (primary.length >= 20) activeKeys.push(primary);
  if (backup.length >= 20 && backup !== primary) activeKeys.push(backup);
  return { primary, backup, activeKeys };
}

export function setUserGeminiApiKey(rawKey: string): string {
  return writeStorageKey(USER_GEMINI_KEY_STORAGE, rawKey);
}

export function setUserGeminiBackupApiKey(rawKey: string): string {
  return writeStorageKey(USER_GEMINI_BACKUP_KEY_STORAGE, rawKey);
}

export function clearUserGeminiApiKey(): void {
  writeStorageKey(USER_GEMINI_KEY_STORAGE, '');
}

export function clearUserGeminiBackupApiKey(): void {
  writeStorageKey(USER_GEMINI_BACKUP_KEY_STORAGE, '');
}

function buildAiHeaders(
  token: string,
  userApiKey?: string,
  opts?: { singleKeyOnly?: boolean }
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (opts?.singleKeyOnly) {
    const key = (userApiKey ?? '').trim();
    if (key) {
      headers['x-user-gemini-key'] = key;
    }
    return headers;
  }
  const stored = getUserGeminiApiKeys();
  const explicitPrimary = (userApiKey ?? '').trim();
  const primary = explicitPrimary.length >= 20 ? explicitPrimary : stored.activeKeys[0] || '';
  const backup =
    stored.backup.length >= 20 && stored.backup !== primary
      ? stored.backup
      : stored.primary.length >= 20 && stored.primary !== primary
        ? stored.primary
        : '';
  if (primary) {
    headers['x-user-gemini-key'] = primary;
  }
  if (backup) {
    headers['x-user-gemini-key-backup'] = backup;
  }
  return headers;
}

export async function checkAiServerStatus(): Promise<AiServerStatus | null> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return null;
    return (await res.json()) as AiServerStatus;
  } catch {
    return null;
  }
}

export async function getAuthBearerToken(opts?: { forceRefresh?: boolean }): Promise<string> {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('অনুগ্রহ করে প্রথমে Google/ইমেইল দিয়ে লগইন করুন।');
  }
  if (!user.emailVerified) {
    throw new Error('অনুগ্রহ করে ভেরিফাইড Google/ইমেইল অ্যাকাউন্ট দিয়ে লগইন করুন।');
  }
  return user.getIdToken(Boolean(opts?.forceRefresh));
}

export async function verifyUserGeminiApiKey(
  rawKey: string
): Promise<{ ok: boolean; latencyMs: number; message: string; model?: string }> {
  const cleaned = rawKey.trim();
  if (cleaned.length < 20) {
    return {
      ok: false,
      latencyMs: 0,
      message: 'সঠিক Google Gemini API Key লিখুন (কমপক্ষে ২০ অক্ষর)।',
    };
  }
  const token = await getAuthBearerToken();
  const res = await fetch('/api/ai/verify-key', {
    method: 'POST',
    headers: buildAiHeaders(token, cleaned, { singleKeyOnly: true }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    latencyMs?: number;
    message?: string;
    model?: string;
  };
  if (!res.ok || !payload.ok) {
    return {
      ok: false,
      latencyMs: 0,
      message: payload.message || 'API Key টি যাচাই করা যায়নি। আবার পরীক্ষা করুন।',
    };
  }
  return {
    ok: true,
    latencyMs: payload.latencyMs ?? 0,
    model: payload.model,
    message: payload.message || 'আপনার Google API Key সফলভাবে সংযুক্ত হয়েছে!',
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const comma = dataUrl.indexOf(',');
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(new Error('ইমেজ কনভার্ট করা যায়নি।'));
    reader.readAsDataURL(blob);
  });
}

export async function compressImageBlobToBase64(
  blob: Blob,
  maxDim = 512,
  quality = 0.7
): Promise<{ base64: string; mimeType: 'image/jpeg'; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('ইমেজ পড়া যায়নি।'));
      el.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || 512;
    const naturalHeight = img.naturalHeight || 384;
    let w = naturalWidth;
    let h = naturalHeight;
    if (w > maxDim || h > maxDim) {
      if (w > h) {
        h = Math.max(1, Math.round((h * maxDim) / w));
        w = maxDim;
      } else {
        w = Math.max(1, Math.round((w * maxDim) / h));
        h = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (!jpegBlob) {
      const fallback = canvas.toDataURL('image/jpeg', quality);
      return {
        base64: fallback.split(',')[1] || '',
        mimeType: 'image/jpeg',
        width: naturalWidth,
        height: naturalHeight,
      };
    }
    const base64 = await blobToBase64(jpegBlob);
    return { base64, mimeType: 'image/jpeg', width: naturalWidth, height: naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractVideoFramePreview(
  file: File
): Promise<{
  previewUrl: string | null;
  frameBlob: Blob | null;
  width: number | null;
  height: number | null;
  durationSec: number;
}> {
  const videoUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const result = await new Promise<{
      frameBlob: Blob | null;
      width: number | null;
      height: number | null;
      durationSec: number;
    }>((resolve) => {
      const timeout = window.setTimeout(() => {
        resolve({ frameBlob: null, width: null, height: null, durationSec: 0 });
      }, 5000);

      video.onloadedmetadata = () => {
        const targetTime =
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.min(1.5, video.duration * 0.25)
            : 0;
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(timeout);
          resolve({
            frameBlob: null,
            width: video.videoWidth || null,
            height: video.videoHeight || null,
            durationSec: Math.round(video.duration || 0),
          });
        }
      };

      let didFallbackSeek = false;
      const sampleFrameBrightness = (ctx: CanvasRenderingContext2D, w: number, h: number): number => {
        try {
          const sample = ctx.getImageData(0, 0, Math.min(32, w), Math.min(32, h)).data;
          let total = 0;
          const pixels = sample.length / 4;
          for (let i = 0; i < sample.length; i += 4) {
            total += sample[i] * 0.299 + sample[i + 1] * 0.587 + sample[i + 2] * 0.114;
          }
          return pixels > 0 ? total / pixels : 128;
        } catch {
          return 128;
        }
      };

      video.onseeked = () => {
        const w = Math.min(768, video.videoWidth || 768);
        const ratio = video.videoWidth > 0 ? video.videoHeight / video.videoWidth : 9 / 16;
        const h = Math.max(1, Math.round(w * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timeout);
          resolve({
            frameBlob: null,
            width: video.videoWidth || null,
            height: video.videoHeight || null,
            durationSec: Math.round(video.duration || 0),
          });
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);

        // If intro frame is near-black (fade-in), seek once to midpoint for a clearer frame
        if (
          !didFallbackSeek &&
          Number.isFinite(video.duration) &&
          video.duration > 1.2 &&
          sampleFrameBrightness(ctx, w, h) < 12
        ) {
          didFallbackSeek = true;
          try {
            video.currentTime = video.duration * 0.5;
            return;
          } catch {
            // Fall through to current frame
          }
        }

        window.clearTimeout(timeout);
        canvas.toBlob(
          (blob) => {
            resolve({
              frameBlob: blob,
              width: video.videoWidth || null,
              height: video.videoHeight || null,
              durationSec: Math.round(video.duration || 0),
            });
          },
          'image/jpeg',
          0.8
        );
      };

      video.onerror = () => {
        window.clearTimeout(timeout);
        resolve({ frameBlob: null, width: null, height: null, durationSec: 0 });
      };

      video.src = videoUrl;
    });

    const previewUrl = result.frameBlob ? URL.createObjectURL(result.frameBlob) : null;
    return {
      previewUrl,
      frameBlob: result.frameBlob,
      width: result.width,
      height: result.height,
      durationSec: result.durationSec,
    };
  } finally {
    URL.revokeObjectURL(videoUrl);
  }
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchJsonWithRetry(
  url: string,
  init: RequestInit,
  options?: { maxAttempts?: number; timeoutMs?: number; externalSignal?: AbortSignal }
): Promise<{ res: Response; text: string }> {
  const maxAttempts = options?.maxAttempts ?? 2;
  const timeoutMs = options?.timeoutMs ?? 32_000;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options?.externalSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), timeoutMs);
    const onExternalAbort = () => controller.abort('user-abort');
    options?.externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      const text = await res.text();
      window.clearTimeout(timeoutId);
      options?.externalSignal?.removeEventListener('abort', onExternalAbort);

      // Never retry daily quota errors — return immediately with clear message!
      if (isDailyQuotaErrorText(text)) {
        return { res, text };
      }

      if (shouldRetryStatus(res.status, text) && attempt < maxAttempts) {
        const delay = parseRetryDelayMs(attempt, {
          retryAfterHeader: res.headers.get('retry-after'),
          baseMs: res.status === 429 ? 1200 : 600,
          maxMs: 3500,
        });
        await sleep(delay, options?.externalSignal);
        continue;
      }

      return { res, text };
    } catch (err) {
      window.clearTimeout(timeoutId);
      options?.externalSignal?.removeEventListener('abort', onExternalAbort);
      if (options?.externalSignal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      lastError = err;
      if (attempt >= maxAttempts) {
        throw err;
      }
      await sleep(parseRetryDelayMs(attempt, { baseMs: 650, maxMs: 2500 }), options?.externalSignal);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('নেটওয়ার্ক সমস্যা হয়েছে।');
}

function parseJsonPayload<T>(rawText: string): T {
  try {
    return JSON.parse(rawText) as T;
  } catch {
    return {} as T;
  }
}

export async function generateAiMetadata(params: {
  imageBlob?: Blob | null;
  filename: string;
  assetType: 'photo' | 'vector' | 'video';
  maxTitleLength: number;
  keywordCount: number;
  platform: string;
  styleHint?: string;
  bannedKeywords?: string;
  idToken?: string;
  userApiKey?: string;
  signal?: AbortSignal;
}): Promise<{ metadata: GeneratedMetadata; quota: QuotaUpdate | null }> {
  const token = params.idToken || (await getAuthBearerToken());

  let imageBase64: string | undefined;
  let mimeType: string | undefined;
  if (params.imageBlob) {
    try {
      const compressed = await compressImageBlobToBase64(params.imageBlob, 1024, 0.86);
      if (compressed.base64.length < 3_800_000) {
        imageBase64 = compressed.base64;
        mimeType = compressed.mimeType;
      }
    } catch {
      // Proceed gracefully without image if unreadable
    }
  }

  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchJsonWithRetry(
      '/api/ai/metadata',
      {
        method: 'POST',
        headers: buildAiHeaders(token, params.userApiKey),
        body: JSON.stringify({
          imageBase64,
          mimeType,
          filename: params.filename,
          assetType: params.assetType,
          maxTitleLength: params.maxTitleLength,
          keywordCount: params.keywordCount,
          platform: params.platform,
          styleHint: params.styleHint || '',
          bannedKeywords: params.bannedKeywords || '',
        }),
      },
      { maxAttempts: 2, timeoutMs: 32_000, externalSignal: params.signal }
    ));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error('নেটওয়ার্ক বা সার্ভার টাইমআউট হয়েছে। আবার চেষ্টা করুন।');
  }

  let payload = parseJsonPayload<{
    code?: string;
    message?: string;
    metadata?: GeneratedMetadata;
    quota?: QuotaUpdate | null;
  }>(text);

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (res.status === 413) {
    throw new Error('ফাইলের আকার বেশি বড়। ছোট ছবি দিয়ে চেষ্টা করুন।');
  }

  if (res.ok && payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    payload = await resolveClientCommittedQuotaIfRequired(payload, token);
  }

  if (!res.ok || !payload.metadata) {
    if (payload.code === 'API_KEY_INVALID' || payload.code === 'SERVER_KEY_MISSING') {
      throw new Error(
        payload.message ||
          'AI সার্ভারের Google API Key কাজ করছে না বা মেয়াদোত্তীর্ণ। উপরের "নিজের Google API Key" অপশনে সঠিক Key দিন অথবা Vercel/AI Studio-তে নতুন GEMINI_API_KEY সেট করুন।'
      );
    }
    throw new Error(payload.message || 'AI মেটাডেটা তৈরি করা যায়নি। আবার চেষ্টা করুন।');
  }

  return { metadata: payload.metadata, quota: payload.quota ?? null };
}

export interface BatchMetadataItemInput {
  id: string;
  imageBlob?: Blob | null;
  filename: string;
  assetType: 'photo' | 'vector' | 'video';
}

export interface BatchMetadataItemResult {
  id: string;
  ok: boolean;
  metadata?: GeneratedMetadata;
  message?: string;
}

export async function generateAiMetadataBatch(params: {
  items: BatchMetadataItemInput[];
  maxTitleLength: number;
  keywordCount: number;
  styleHint?: string;
  bannedKeywords?: string;
  idToken?: string;
  userApiKey?: string;
  signal?: AbortSignal;
}): Promise<{ results: BatchMetadataItemResult[]; quota: QuotaUpdate | null }> {
  const token = params.idToken || (await getAuthBearerToken());

  // Compress all items in the batch concurrently to crisp 896px JPEGs for accurate tagging
  const prepared = await Promise.all(
    params.items.map(async (it) => {
      let imageBase64: string | undefined;
      let mimeType: string | undefined;
      if (it.imageBlob) {
        try {
          const compressed = await compressImageBlobToBase64(it.imageBlob, 896, 0.82);
          if (compressed.base64.length < 3_500_000) {
            imageBase64 = compressed.base64;
            mimeType = compressed.mimeType;
          }
        } catch {
          // Fallback to filename hint for unreadable image
        }
      }
      return {
        id: it.id,
        filename: it.filename,
        assetType: it.assetType,
        imageBase64,
        mimeType,
      };
    })
  );

  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchJsonWithRetry(
      '/api/ai/metadata-batch',
      {
        method: 'POST',
        headers: buildAiHeaders(token, params.userApiKey),
        body: JSON.stringify({
          items: prepared,
          maxTitleLength: params.maxTitleLength,
          keywordCount: params.keywordCount,
          styleHint: params.styleHint || '',
          bannedKeywords: params.bannedKeywords || '',
        }),
      },
      { maxAttempts: 2, timeoutMs: 36_000, externalSignal: params.signal }
    ));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error('ব্যাচ প্রসেসিংয়ে টাইমআউট বা নেটওয়ার্ক সমস্যা হয়েছে।');
  }

  let payload = parseJsonPayload<{
    code?: string;
    message?: string;
    results?: BatchMetadataItemResult[];
    quota?: QuotaUpdate | null;
  }>(text);

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (res.ok && payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    payload = await resolveClientCommittedQuotaIfRequired(payload, token);
  }

  if (!res.ok || !Array.isArray(payload.results)) {
    if (payload.code === 'API_KEY_INVALID' || payload.code === 'SERVER_KEY_MISSING') {
      throw new Error(
        payload.message ||
          'AI সার্ভারের Google API Key কাজ করছে না বা মেয়াদোত্তীর্ণ। উপরের "নিজের Google API Key" অপশনে সঠিক Key দিন অথবা Vercel/AI Studio-তে নতুন GEMINI_API_KEY সেট করুন।'
      );
    }
    throw new Error(payload.message || 'ব্যাচ AI মেটাডেটা তৈরি করা যায়নি।');
  }

  return { results: payload.results, quota: payload.quota ?? null };
}

export async function generateAiPrompt(params: {
  imageBlob: Blob;
  filename?: string;
  aspectRatio: string;
  detailLevel: 'detailed' | 'concise' | 'vector';
  userApiKey?: string;
}): Promise<{
  prompts: { googleFlow: string; adobeFirefly: string };
  quota: QuotaUpdate | null;
}> {
  let token = await getAuthBearerToken();
  const compressed = await compressImageBlobToBase64(params.imageBlob, 1024, 0.88);

  const sendPromptRequest = async (bearerToken: string) =>
    fetchJsonWithRetry(
      '/api/ai/prompt',
      {
        method: 'POST',
        headers: buildAiHeaders(bearerToken, params.userApiKey),
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          imageWidth: compressed.width,
          imageHeight: compressed.height,
          aspectRatio: params.aspectRatio,
          detailLevel: params.detailLevel,
        }),
      },
      { maxAttempts: 2, timeoutMs: 36_000 }
    );

  let res: Response;
  let text: string;
  try {
    ({ res, text } = await sendPromptRequest(token));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new Error('ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }

  let payload = parseJsonPayload<{
    code?: string;
    detail?: string;
    message?: string;
    prompts?: { googleFlow: string; adobeFirefly: string };
    quota?: QuotaUpdate | null;
  }>(text);

  // Refresh Firebase ID token automatically once if session expired mid-flight
  if (res.status === 401 && (payload.code === 'INVALID_TOKEN' || payload.code === 'AUTH_REQUIRED')) {
    console.warn('[PromptGen] Bearer token rejected, refreshing Firebase ID token and retrying...');
    token = await getAuthBearerToken({ forceRefresh: true });
    try {
      ({ res, text } = await sendPromptRequest(token));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new Error('ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
    payload = parseJsonPayload(text);
  }

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (res.ok && payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    payload = await resolveClientCommittedQuotaIfRequired(payload, token);
  }

  if (!res.ok || !payload.prompts) {
    console.error('[PromptGen] /api/ai/prompt failed:', {
      status: res.status,
      code: payload.code,
      detail: payload.detail,
      message: payload.message,
    });
    if (payload.code === 'API_KEY_INVALID' || payload.code === 'SERVER_KEY_MISSING') {
      throw new Error(
        payload.message ||
          'AI সার্ভারের Google API Key কাজ করছে না বা মেয়াদোত্তীর্ণ। তাই ভুল প্রম্পট না দিয়ে থামানো হয়েছে। উপরের "নিজের Google API Key" অপশনে সঠিক Key দিন অথবা Vercel/AI Studio-তে নতুন GEMINI_API_KEY সেট করুন।'
      );
    }
    throw new Error(payload.message || 'প্রম্পট তৈরি করা যায়নি। আবার চেষ্টা করুন।');
  }

  const safePrompts = {
    googleFlow: payload.prompts.googleFlow
      ? ensureCopyrightSafePrompt(payload.prompts.googleFlow, 1200)
      : '',
    adobeFirefly: payload.prompts.adobeFirefly
      ? ensureCopyrightSafePrompt(payload.prompts.adobeFirefly, 1200)
      : '',
  };

  return { prompts: safePrompts, quota: payload.quota ?? null };
}

export interface TrendingNichesResponse {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic: string;
  forecastStart?: string;
  forecastEnd?: string;
  analyzedAt: string;
  marketSummary: string;
  niches: TrendingNicheItem[];
  sources: TrendSourceLink[];
  model?: string;
  cached?: boolean;
  quota: QuotaUpdate | null;
}

export async function fetchTrendingStockNiches(params: {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic?: string;
  forceRefresh?: boolean;
  userApiKey?: string;
  signal?: AbortSignal;
}): Promise<TrendingNichesResponse> {
  const token = await getAuthBearerToken();
  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchJsonWithRetry(
      '/api/ai/trending-niches',
      {
        method: 'POST',
        headers: buildAiHeaders(token, params.userApiKey),
        body: JSON.stringify({
          windowDays: params.windowDays,
          assetFilter: params.assetFilter,
          focusTopic: params.focusTopic || '',
          forceRefresh: Boolean(params.forceRefresh),
        }),
      },
      { maxAttempts: 2, timeoutMs: 38_000, externalSignal: params.signal }
    ));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const local = buildLocalTrendingNiches({
      windowDays: params.windowDays,
      assetFilter: params.assetFilter,
      focusTopic: params.focusTopic,
    });
    return {
      ...local,
      niches: local.niches.slice(0, 5),
      sources: [],
      cached: false,
      quota: null,
    };
  }

  const payload = parseJsonPayload<
    Partial<TrendingNichesResponse> & { code?: string; message?: string }
  >(text);

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (!res.ok || !Array.isArray(payload.niches)) {
    if (isAiServerUnavailable(res, payload)) {
      const local = buildLocalTrendingNiches({
        windowDays: params.windowDays,
        assetFilter: params.assetFilter,
        focusTopic: params.focusTopic,
      });
      return {
        ...local,
        niches: local.niches.slice(0, 5),
        sources: [],
        cached: false,
        quota: null,
      };
    }
    throw new Error(payload.message || 'ট্রেন্ডিং নিস এনালাইসিস করা যায়নি। আবার চেষ্টা করুন।');
  }

  return {
    windowDays: payload.windowDays ?? params.windowDays,
    assetFilter: payload.assetFilter ?? params.assetFilter,
    focusTopic: payload.focusTopic ?? (params.focusTopic || ''),
    forecastStart: payload.forecastStart,
    forecastEnd: payload.forecastEnd,
    analyzedAt: payload.analyzedAt ?? new Date().toISOString(),
    marketSummary: payload.marketSummary ?? '',
    niches: payload.niches.slice(0, 5),
    sources: Array.isArray(payload.sources) ? payload.sources : [],
    model: payload.model,
    cached: payload.cached,
    quota: payload.quota ?? null,
  };
}

export async function generateNichePrompts(params: {
  nicheName: string;
  nicheCategory?: string;
  marketSignal?: string;
  keywords?: string[];
  windowDays: TrendWindowDays;
  assetType: NicheAssetType;
  previousTitles?: string[];
  variationNonce?: number;
  userSeed?: string;
  userApiKey?: string;
  signal?: AbortSignal;
}): Promise<{ prompts: NichePromptItem[]; quota: QuotaUpdate | null }> {
  const token = await getAuthBearerToken();
  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchJsonWithRetry(
      '/api/ai/niche-prompts',
      {
        method: 'POST',
        headers: buildAiHeaders(token, params.userApiKey),
        body: JSON.stringify({
          nicheName: params.nicheName,
          nicheCategory: params.nicheCategory || '',
          marketSignal: params.marketSignal || '',
          keywords: params.keywords || [],
          windowDays: params.windowDays,
          assetType: params.assetType,
          previousTitles: params.previousTitles || [],
          variationNonce: params.variationNonce ?? Date.now(),
        }),
      },
      { maxAttempts: 2, timeoutMs: 24_000, externalSignal: params.signal }
    ));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const localPrompts = buildLocalNichePrompts({
      nicheName: params.nicheName,
      keywords: params.keywords,
      assetType: params.assetType,
      previousTitles: params.previousTitles,
      variationNonce: params.variationNonce,
      userSeed: params.userSeed,
    });
    return { prompts: localPrompts, quota: null };
  }

  let payload = parseJsonPayload<{
    code?: string;
    message?: string;
    prompts?: NichePromptItem[];
    quota?: QuotaUpdate | null;
  }>(text);

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (res.ok && payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    payload = await resolveClientCommittedQuotaIfRequired(payload, token);
  }

  if (!res.ok || !Array.isArray(payload.prompts)) {
    if (isAiServerUnavailable(res, payload)) {
      const localPrompts = buildLocalNichePrompts({
        nicheName: params.nicheName,
        keywords: params.keywords,
        assetType: params.assetType,
        previousTitles: params.previousTitles,
        variationNonce: params.variationNonce,
        userSeed: params.userSeed,
      });
      return { prompts: localPrompts, quota: null };
    }
    throw new Error(payload.message || 'নিসের প্রম্পট তৈরি করা যায়নি। আবার চেষ্টা করুন।');
  }

  const safePrompts = payload.prompts.map((item) => ({
    ...item,
    prompt: enhanceStockPrompt(item.prompt, item.assetType || params.assetType, {
      addQuality: true,
      maxLength: 920,
    }),
  }));

  return { prompts: safePrompts, quota: payload.quota ?? null };
}

export async function runAiRejectionVisualScan(params: {
  imageBlob: Blob;
  title: string;
  keywords: string;
  platform: PlatformId;
  assetType: CheckerAssetType;
  containsGenerativeAI: boolean;
  forcePrompt?: boolean;
  userApiKey?: string;
}): Promise<{ scan: AiVisionScanResult; quota: QuotaUpdate | null }> {
  const token = await getAuthBearerToken();
  const compressed = await compressImageBlobToBase64(params.imageBlob, 768, 0.78);

  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchJsonWithRetry(
      '/api/ai/rejection-scan',
      {
        method: 'POST',
        headers: buildAiHeaders(token, params.userApiKey),
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          title: params.title,
          keywords: params.keywords,
          platform: params.platform,
          assetType: params.assetType,
          containsGenerativeAI: params.containsGenerativeAI,
          forcePrompt: Boolean(params.forcePrompt),
        }),
      },
      { maxAttempts: 2, timeoutMs: 36_000 }
    ));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new Error('ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }

  let payload = parseJsonPayload<{
    code?: string;
    message?: string;
    scan?: AiVisionScanResult;
    quota?: QuotaUpdate | null;
  }>(text);

  if (res.status === 402 || payload.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      payload.message || 'ফ্রী লিমিট শেষ — প্ল্যান আপডেট করুন!'
    );
  }

  if (res.ok && payload.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    payload = await resolveClientCommittedQuotaIfRequired(payload, token);
  }

  if (!res.ok || !payload.scan) {
    throw new Error(payload.message || 'AI ভিজ্যুয়াল স্ক্যান করা যায়নি। আবার চেষ্টা করুন।');
  }

  const safeScan = payload.scan.alternativePrompt
    ? {
        ...payload.scan,
        alternativePrompt: ensureCopyrightSafePrompt(payload.scan.alternativePrompt, 1400),
      }
    : payload.scan;

  return { scan: safeScan, quota: payload.quota ?? null };
}
