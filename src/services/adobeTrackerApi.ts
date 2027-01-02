import { getAuthBearerToken, type QuotaUpdate } from './aiService';
import {
  QuotaExceededError,
  resolveClientCommittedQuotaIfRequired,
  SealedQuotaClaimError,
} from './quotaClientService';
import {
  getAdobeImageFilename,
  type LiveAdobeAsset,
  type ParsedAdobeQuery,
  type TrackerAiFilter,
  type TrackerContentType,
  type TrackerSearchMode,
  type TrackerSortBy,
} from '../utils/adobeTrackerParser';

const APIFY_TOKEN_STORAGE_KEY = 'roy-metadata-pro:apify-token:v1';
const APIFY_ACTOR_STORAGE_KEY = 'roy-metadata-pro:apify-actor:v1';
export const DEFAULT_APIFY_ACTOR_ID = 'apimy~adobe-stock-scraper';

export interface ApifyAccountStatus {
  ok: boolean;
  configured: boolean;
  usingServerKey?: boolean;
  username?: string;
  planName?: string;
  maxMonthlyUsageUsd?: number | null;
  usedUsd?: number | null;
  remainingUsd?: number | null;
  message?: string;
}

export interface LiveAdobeSearchResponse {
  ok: boolean;
  query: ParsedAdobeQuery;
  actorId: string;
  assets: LiveAdobeAsset[];
  summary: {
    totalAssets: number;
    downloadsAvailableCount: number;
    totalDownloads: number;
    totalViews: number;
    avgDownloads: number;
    topDownloads: number;
    aiCount: number;
    humanCount: number;
  };
  meta?: {
    requestedLimit: number;
    rawCount: number;
    dedupedCount: number;
    creatorMismatchCount: number;
    filteredOutCount: number;
    downloadsMissingCount: number;
  };
  quota?: QuotaUpdate | null;
}

export function getSavedApifyToken(): string {
  try {
    return window.localStorage.getItem(APIFY_TOKEN_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveApifyToken(token: string): void {
  try {
    const clean = token.trim();
    if (clean) {
      window.localStorage.setItem(APIFY_TOKEN_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(APIFY_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedApifyActor(): string {
  try {
    return window.localStorage.getItem(APIFY_ACTOR_STORAGE_KEY)?.trim() || DEFAULT_APIFY_ACTOR_ID;
  } catch {
    return DEFAULT_APIFY_ACTOR_ID;
  }
}

export function saveApifyActor(actorId: string): void {
  try {
    const clean = actorId.trim().replace('/', '~');
    window.localStorage.setItem(APIFY_ACTOR_STORAGE_KEY, clean || DEFAULT_APIFY_ACTOR_ID);
  } catch {
    // Ignore
  }
}

export async function checkApifyStatus(tokenOverride?: string): Promise<ApifyAccountStatus> {
  const bearer = await getAuthBearerToken();
  const token = (tokenOverride ?? getSavedApifyToken()).trim();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
  };
  if (token) headers['x-apify-token'] = token;

  const res = await fetch('/api/adobe-tracker/apify-status', {
    method: 'POST',
    headers,
    body: '{}',
  });
  const data = (await res.json().catch(() => ({}))) as ApifyAccountStatus;
  if (!res.ok) {
    return {
      ok: false,
      configured: false,
      message: data.message || 'Apify টোকেন যাচাই করা যায়নি।',
    };
  }
  return data;
}

export class AdobeTrackerApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'AdobeTrackerApiError';
    this.code = code;
  }
}

export async function searchLiveAdobeAssets(params: {
  query: string;
  mode: TrackerSearchMode;
  sortBy: TrackerSortBy;
  contentType: TrackerContentType;
  aiFilter: TrackerAiFilter;
  limit: number;
  actorId?: string;
  signal?: AbortSignal;
}): Promise<LiveAdobeSearchResponse> {
  const bearer = await getAuthBearerToken();
  const token = getSavedApifyToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
  };
  if (token) headers['x-apify-token'] = token;

  let res: Response;
  try {
    res = await fetch('/api/adobe-tracker/search', {
      method: 'POST',
      headers,
      signal: params.signal,
      body: JSON.stringify({
        query: params.query,
        mode: params.mode,
        sortBy: params.sortBy,
        contentType: params.contentType,
        aiFilter: params.aiFilter,
        limit: params.limit,
        actorId: params.actorId || getSavedApifyActor(),
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new AdobeTrackerApiError(
      'NETWORK_ERROR',
      'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
    );
  }

  let data = (await res.json().catch(() => ({}))) as LiveAdobeSearchResponse & {
    code?: string;
    message?: string;
  };
  if (res.ok && data.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    try {
      data = await resolveClientCommittedQuotaIfRequired(data, bearer);
    } catch (claimErr) {
      if (claimErr instanceof QuotaExceededError) {
        throw new AdobeTrackerApiError('QUOTA_EXCEEDED', claimErr.message);
      }
      if (claimErr instanceof SealedQuotaClaimError) {
        throw new AdobeTrackerApiError(claimErr.code, claimErr.message);
      }
      throw new AdobeTrackerApiError(
        'QUOTA_RECORD_FAILED',
        claimErr instanceof Error ? claimErr.message : 'ট্র্যাকার কোটা আপডেট করা যায়নি।'
      );
    }
  }
  if (!res.ok) {
    throw new AdobeTrackerApiError(
      data.code || 'SEARCH_FAILED',
      data.message || `লাইভ ডাটা লোড করা যায়নি (HTTP ${res.status})।`
    );
  }
  return data;
}

export async function downloadAdobeAssetImage(
  thumbnailUrl: string,
  asset: Pick<LiveAdobeAsset, 'id' | 'title'>
): Promise<string> {
  const cleanUrl = thumbnailUrl.trim();
  if (!cleanUrl) throw new AdobeTrackerApiError('MISSING_IMAGE_URL', 'এই অ্যাসেটের কোনো ইমেজ প্রিভিউ নেই।');

  const bearer = await getAuthBearerToken();
  const proxyUrl = `/api/adobe-tracker/image-download?url=${encodeURIComponent(cleanUrl)}&id=${encodeURIComponent(asset.id || 'asset')}`;
  let res: Response;
  try {
    res = await fetch(proxyUrl, {
      headers: { Authorization: `Bearer ${bearer}` },
    });
  } catch {
    throw new AdobeTrackerApiError(
      'NETWORK_ERROR',
      'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
    );
  }

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new AdobeTrackerApiError(
      err.code || 'DOWNLOAD_FAILED',
      err.message || `ইমেজ ডাউনলোড করা যায়নি (HTTP ${res.status})।`
    );
  }

  const blob = await res.blob();
  const filename = getAdobeImageFilename(asset, blob.type || 'image/jpeg');
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return filename;
}
