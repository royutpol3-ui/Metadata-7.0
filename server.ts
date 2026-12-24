import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  buildApifyActorInput,
  filterAndValidateLiveAssets,
  parseAdobeTrackerQuery,
  type TrackerAiFilter,
  type TrackerContentType,
  type TrackerSearchMode,
  type TrackerSortBy,
} from './src/utils/adobeTrackerParser.ts';
import {
  ALL_HERO_SUBJECTS,
  ALL_MOTION_ARCHETYPES,
  enrichMotionSceneFromPrompt,
  sanitizeMotionScene,
  type CopySpaceSide,
  type MotionArchetype,
  type MotionHeroSubject,
  type MotionStyle,
} from './src/utils/motionEngine.ts';
import {
  isMeaninglessFilename,
  sanitizeAndRankKeywords,
  sanitizeStockDescription,
  sanitizeStockTitle,
} from './src/utils/metadataQuality.ts';
import {
  extractJsonBlockFromText,
  getWindowStartDateIso,
  parseNicheAssetType,
  parseTrendAssetFilter,
  parseTrendWindow,
  sanitizeNichePrompts,
  sanitizeTrendingNiches,
  type TrendSourceLink,
  type TrendingNicheItem,
} from './src/utils/trendingNiches.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'royutpol3@gmail.com';
const DAILY_FREE_LIMIT = 10;
const MONTHLY_FREE_VIDEO_LIMIT = 5;
// gemini-3.5-flash-lite runs with no thinking by default (~0.7s latency, far higher free-tier quota than gemini-helium)
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const TREND_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const trendAnalysisCache = new Map<
  string,
  {
    expiresAtMs: number;
    payload: {
      windowDays: 30 | 60 | 180;
      assetFilter: 'all' | 'photo' | 'vector' | 'video';
      focusTopic: string;
      analyzedAt: string;
      marketSummary: string;
      niches: TrendingNicheItem[];
      sources: TrendSourceLink[];
      model: string;
    };
  }
>();
const MAX_BATCH_SIZE = 5;
const PORT = Number(process.env.PORT) || 3000;

const firebaseConfigCandidates = [
  path.resolve(__dirname, 'firebase-applet-config.json'),
  path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  path.resolve(process.cwd(), 'firebase-applet-config.json'),
];
const firebaseConfigPath =
  firebaseConfigCandidates.find((candidate) => fs.existsSync(candidate)) ??
  firebaseConfigCandidates[0];
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

// Reuse a single server-side Gemini client for the shared key (keep-alive speed)
let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function readUserApiKey(req: Request): string | null {
  const raw = req.headers['x-user-gemini-key'];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== 'string') return null;
  const trimmed = key.trim();
  if (trimmed.length < 20 || trimmed.length > 200) return null;
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}

function getGeminiClientForKey(userKey: string | null): GoogleGenAI {
  // Never cache or log user-supplied API keys
  if (userKey) {
    return new GoogleGenAI({
      apiKey: userKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('SERVER_API_KEY_MISSING');
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGeminiClient;
}

// Short TTL cache strictly for active Pro users so rapid Pro batches skip redundant GETs.
// Free users are NEVER cached so the 10/day and 5/month video limits remain strictly enforced.
const PRO_CACHE_TTL_MS = 15_000;
const activeProCache = new Map<string, { expiresAtMs: number; state: FirestoreUserState }>();

const ADOBE_CATEGORY_IDS = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
]);

const ADOBE_CATEGORY_NAMES: Record<number, string> = {
  1: 'Animals',
  2: 'Buildings and Architecture',
  3: 'Business',
  4: 'Drinks',
  5: 'The Environment',
  6: 'States of Mind',
  7: 'Food',
  8: 'Graphic Resources',
  9: 'Hobbies and Leisure',
  10: 'Industry',
  11: 'Landscape',
  12: 'Lifestyle',
  13: 'People',
  14: 'Plants and Flowers',
  15: 'Culture and Religion',
  16: 'Science',
  17: 'Social Issues',
  18: 'Sports',
  19: 'Technology',
  20: 'Transport',
  21: 'Travel',
};

const SHUTTERSTOCK_CATEGORIES = [
  'Abstract',
  'Animals/Wildlife',
  'Arts',
  'Backgrounds/Textures',
  'Beauty/Fashion',
  'Buildings/Landmarks',
  'Business/Finance',
  'Education',
  'Food and drink',
  'Healthcare/Medical',
  'Holidays',
  'Industrial',
  'Interiors',
  'Miscellaneous',
  'Nature',
  'Objects',
  'Parks/Outdoor',
  'People',
  'Religion',
  'Science',
  'Signs/Symbols',
  'Sports/Recreation',
  'Technology',
  'Transportation',
  'Vintage',
];

// Universally accepted Shutterstock Video CSV categories (excludes photo-only categories like Abstract/Miscellaneous/Parks/Outdoor/Interiors/Vintage/Beauty/Fashion)
const SHUTTERSTOCK_VIDEO_CATEGORIES = [
  'Animals/Wildlife',
  'Backgrounds/Textures',
  'Buildings/Landmarks',
  'Business/Finance',
  'Education',
  'Food and drink',
  'Holidays',
  'Industrial',
  'Nature',
  'Objects',
  'People',
  'Religion',
  'Signs/Symbols',
  'Technology',
  'Transportation',
];

const SHUTTERSTOCK_VIDEO_CATEGORY_FALLBACK_MAP: Record<string, string> = {
  Abstract: 'Backgrounds/Textures',
  Arts: 'Backgrounds/Textures',
  'Beauty/Fashion': 'People',
  'Healthcare/Medical': 'People',
  Interiors: 'Buildings/Landmarks',
  Miscellaneous: 'Backgrounds/Textures',
  'Parks/Outdoor': 'Nature',
  Science: 'Technology',
  'Sports/Recreation': 'People',
  Vintage: 'Objects',
};

const FREEPIK_CATEGORIES = [
  'Vectors',
  'Photos',
  'Illustrations',
  'Backgrounds',
  'Textures',
  'Icons',
  'Patterns',
  'Business',
  'Technology',
  'Nature',
  'Food',
  'Abstract',
  'Social Media',
  'Mockups',
];

function getTodayDhaka(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getCurrentMonthDhaka(): string {
  return getTodayDhaka().slice(0, 7);
}

function isAdminUser(decoded: DecodedIdToken): boolean {
  return (
    decoded.email_verified === true &&
    typeof decoded.email === 'string' &&
    decoded.email.toLowerCase() === ADMIN_EMAIL
  );
}

interface FirestoreUserState {
  uid: string;
  email: string;
  displayName: string;
  plan: 'free' | 'pro';
  proExpiresAtMs: number | null;
  videoPlan: 'free' | 'pro';
  videoExpiresAtMs: number | null;
  dailyUsageDate: string;
  dailyUsageCount: number;
  lastUsageResetAtMs: number;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  lastVideoResetAtMs: number;
  totalJobsCompleted: number;
}

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  timestampValue?: string;
  nullValue?: null;
}

interface FirestoreDocResponse {
  fields?: Record<string, FirestoreValue>;
}

interface FirestoreCommitResponse {
  writeResults?: Array<{
    transformResults?: Array<{ integerValue?: string }>;
  }>;
}

function parseFirestoreUser(doc: FirestoreDocResponse): FirestoreUserState {
  const f = doc.fields ?? {};
  const proRaw = f.proExpiresAt?.timestampValue;
  const videoProRaw = f.videoExpiresAt?.timestampValue;
  const resetRaw = f.lastUsageResetAt?.timestampValue;
  const videoResetRaw = f.lastVideoResetAt?.timestampValue;
  return {
    uid: f.uid?.stringValue ?? '',
    email: f.email?.stringValue ?? '',
    displayName: f.displayName?.stringValue ?? '',
    plan: f.plan?.stringValue === 'pro' ? 'pro' : 'free',
    proExpiresAtMs: proRaw ? Date.parse(proRaw) : null,
    videoPlan: f.videoPlan?.stringValue === 'pro' ? 'pro' : 'free',
    videoExpiresAtMs: videoProRaw ? Date.parse(videoProRaw) : null,
    dailyUsageDate: f.dailyUsageDate?.stringValue ?? '',
    dailyUsageCount: Number(f.dailyUsageCount?.integerValue ?? '0'),
    lastUsageResetAtMs: resetRaw ? Date.parse(resetRaw) : 0,
    monthlyVideoMonth: f.monthlyVideoMonth?.stringValue ?? '',
    monthlyVideoCount: Number(f.monthlyVideoCount?.integerValue ?? '0'),
    lastVideoResetAtMs: videoResetRaw ? Date.parse(videoResetRaw) : 0,
    totalJobsCompleted: Number(f.totalJobsCompleted?.integerValue ?? '0'),
  };
}

async function fetchUserProfileWithToken(
  uid: string,
  idToken: string
): Promise<FirestoreUserState | null> {
  const res = await fetch(`${FIRESTORE_BASE}/users/${encodeURIComponent(uid)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`FIRESTORE_READ_FAILED:${res.status}:${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as FirestoreDocResponse;
  return parseFirestoreUser(json);
}

async function recordJobUsageWithToken(
  user: FirestoreUserState,
  idToken: string,
  isProActive: boolean,
  todayDhaka: string,
  shouldResetDay: boolean
): Promise<{ dailyUsageDate: string; dailyUsageCount: number; totalJobsCompleted: number }> {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;

  if (isProActive) {
    const res = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
    }
    const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
    const totalFromServer = Number(
      json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
    );
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      totalJobsCompleted: totalFromServer,
    };
  }

  if (!shouldResetDay) {
    const res = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'dailyUsageCount', increment: { integerValue: '1' } },
                { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
    }
    const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
    const transforms = json.writeResults?.[0]?.transformResults ?? [];
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: Number(transforms[0]?.integerValue ?? user.dailyUsageCount + 1),
      totalJobsCompleted: Number(transforms[1]?.integerValue ?? user.totalJobsCompleted + 1),
    };
  }

  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              dailyUsageDate: { stringValue: todayDhaka },
              dailyUsageCount: { integerValue: '1' },
            },
          },
          updateMask: { fieldPaths: ['dailyUsageDate', 'dailyUsageCount'] },
          updateTransforms: [
            { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
            { fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
  }

  const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
  const totalFromServer = Number(
    json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
  );

  return {
    dailyUsageDate: todayDhaka,
    dailyUsageCount: 1,
    totalJobsCompleted: totalFromServer,
  };
}

async function recordVideoUsageWithToken(
  user: FirestoreUserState,
  idToken: string,
  isProActive: boolean,
  currentMonthDhaka: string,
  shouldResetMonth: boolean
): Promise<{
  dailyUsageDate: string;
  dailyUsageCount: number;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  totalJobsCompleted: number;
}> {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;

  if (isProActive) {
    const res = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
    }
    const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
    const totalFromServer = Number(
      json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
    );
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      monthlyVideoMonth: user.monthlyVideoMonth,
      monthlyVideoCount: user.monthlyVideoCount,
      totalJobsCompleted: totalFromServer,
    };
  }

  if (!shouldResetMonth && user.monthlyVideoMonth === currentMonthDhaka) {
    const res = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'monthlyVideoCount', increment: { integerValue: '1' } },
                { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
    }
    const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
    const transforms = json.writeResults?.[0]?.transformResults ?? [];
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      monthlyVideoMonth: user.monthlyVideoMonth,
      monthlyVideoCount: Number(transforms[0]?.integerValue ?? user.monthlyVideoCount + 1),
      totalJobsCompleted: Number(transforms[1]?.integerValue ?? user.totalJobsCompleted + 1),
    };
  }

  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              monthlyVideoMonth: { stringValue: currentMonthDhaka },
              monthlyVideoCount: { integerValue: '1' },
            },
          },
          updateMask: { fieldPaths: ['monthlyVideoMonth', 'monthlyVideoCount'] },
          updateTransforms: [
            { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
            { fieldPath: 'lastVideoResetAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
  }

  const json = (await res.json().catch(() => ({}))) as FirestoreCommitResponse;
  const totalFromServer = Number(
    json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
  );

  return {
    dailyUsageDate: user.dailyUsageDate,
    dailyUsageCount: user.dailyUsageCount,
    monthlyVideoMonth: currentMonthDhaka,
    monthlyVideoCount: 1,
    totalJobsCompleted: totalFromServer,
  };
}

interface AuthedRequest extends Request {
  authUser?: DecodedIdToken;
  idToken?: string;
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'অনুগ্রহ করে প্রথমে আপনার ইমেইল/Google দিয়ে লগইন করুন।',
    });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'অনুগ্রহ করে প্রথমে লগইন করুন।',
    });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'ভেরিফাইড Google/ইমেইল অ্যাকাউন্ট ব্যবহার করুন।',
      });
      return;
    }
    req.authUser = decoded;
    req.idToken = token;
    next();
  } catch {
    res.status(401).json({
      code: 'INVALID_TOKEN',
      message: 'লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
    });
  }
}

interface QuotaCheckResult {
  allowed: boolean;
  usingUserKey: boolean;
  isAdmin: boolean;
  isProActive: boolean;
  shouldResetDay: boolean;
  shouldResetMonth: boolean;
  todayDhaka: string;
  currentMonthDhaka: string;
  userDoc: FirestoreUserState | null;
}

async function enforceQuotaOrReject(
  req: AuthedRequest,
  res: Response,
  userKey: string | null,
  quotaKind: 'daily' | 'video' = 'daily'
): Promise<QuotaCheckResult> {
  const decoded = req.authUser!;
  const idToken = req.idToken!;
  const todayDhaka = getTodayDhaka();
  const currentMonthDhaka = getCurrentMonthDhaka();

  // Users supplying their own Google API key bypass shared server quota completely
  if (userKey) {
    return {
      allowed: true,
      usingUserKey: true,
      isAdmin: isAdminUser(decoded),
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
    };
  }

  const admin = isAdminUser(decoded);
  if (admin) {
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: true,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
    };
  }

  const nowMs = Date.now();
  const cachedPro = activeProCache.get(decoded.uid);
  if (cachedPro && cachedPro.expiresAtMs > nowMs) {
    const cachedMetadataActive =
      cachedPro.state.plan === 'pro' &&
      cachedPro.state.proExpiresAtMs !== null &&
      cachedPro.state.proExpiresAtMs > nowMs;
    const cachedVideoActive =
      cachedPro.state.videoPlan === 'pro' &&
      cachedPro.state.videoExpiresAtMs !== null &&
      cachedPro.state.videoExpiresAtMs > nowMs;
    if (quotaKind === 'video' ? cachedVideoActive : cachedMetadataActive) {
      return {
        allowed: true,
        usingUserKey: false,
        isAdmin: false,
        isProActive: true,
        shouldResetDay: false,
        shouldResetMonth: false,
        todayDhaka,
        currentMonthDhaka,
        userDoc: cachedPro.state,
      };
    }
  }

  const userDoc = await fetchUserProfileWithToken(decoded.uid, idToken);
  if (!userDoc) {
    res.status(403).json({
      code: 'PROFILE_MISSING',
      message: 'অ্যাকাউন্ট প্রোফাইল তৈরি হয়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
    });
    return {
      allowed: false,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
    };
  }

  const metadataProActive =
    userDoc.plan === 'pro' &&
    userDoc.proExpiresAtMs !== null &&
    userDoc.proExpiresAtMs > nowMs;
  const videoProActive =
    userDoc.videoPlan === 'pro' &&
    userDoc.videoExpiresAtMs !== null &&
    userDoc.videoExpiresAtMs > nowMs;

  if (metadataProActive || videoProActive) {
    activeProCache.set(decoded.uid, {
      expiresAtMs: nowMs + PRO_CACHE_TTL_MS,
      state: userDoc,
    });
  } else {
    activeProCache.delete(decoded.uid);
  }

  const entitledForThisKind = quotaKind === 'video' ? videoProActive : metadataProActive;
  if (entitledForThisKind) {
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: false,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
    };
  }

  if (quotaKind === 'video') {
    const isMissingMonth = !userDoc.monthlyVideoMonth;
    const isNewMonth = currentMonthDhaka > userDoc.monthlyVideoMonth;
    const resetEligible =
      isMissingMonth ||
      (isNewMonth &&
        (userDoc.lastVideoResetAtMs === 0 ||
          nowMs >= userDoc.lastVideoResetAtMs + 27 * 24 * 60 * 60 * 1000));
    const effectiveVideoUsed = resetEligible ? 0 : userDoc.monthlyVideoCount;

    if (effectiveVideoUsed >= MONTHLY_FREE_VIDEO_LIMIT) {
      res.status(402).json({
        code: 'QUOTA_EXCEEDED',
        quotaType: 'video',
        message: metadataProActive
          ? 'আপনার মেটাডেটা প্রো চালু আছে, তবে এই মাসের ৫টি ভিডিও লিমিট শেষ! আনলিমিটেড ভিডিওর জন্য আলাদা ভিডিও প্রো পাস-কি নিন।'
          : 'এই মাসের ৫টি ফ্রি ভিডিও শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো পাস-কি নিন অথবা হোয়াটসঅ্যাপে যোগাযোগ করুন।',
        usedThisMonth: effectiveVideoUsed,
        limit: MONTHLY_FREE_VIDEO_LIMIT,
      });
      return {
        allowed: false,
        usingUserKey: false,
        isAdmin: false,
        isProActive: false,
        shouldResetDay: false,
        shouldResetMonth: false,
        todayDhaka,
        currentMonthDhaka,
        userDoc,
      };
    }

    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: resetEligible,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
    };
  }

  const isNewDay = todayDhaka > userDoc.dailyUsageDate;
  const resetEligible = isNewDay && nowMs >= userDoc.lastUsageResetAtMs + 18 * 60 * 60 * 1000;
  const effectiveUsed = resetEligible ? 0 : userDoc.dailyUsageCount;

  if (effectiveUsed >= DAILY_FREE_LIMIT) {
    res.status(402).json({
      code: 'QUOTA_EXCEEDED',
      quotaType: 'daily',
      message: videoProActive
        ? 'আপনার ভিডিও প্রো চালু আছে, তবে আজকের ১০টি ফ্রি মেটাডেটা কাজ শেষ! আনলিমিটেড মেটাডেটার জন্য আলাদা প্রো (99৳) পাস-কি নিন।'
        : 'আজকের ১০টি ফ্রি কাজ শেষ হয়ে গেছে! আনলিমিটেড মেটাডেটার জন্য প্রো পাস-কি নিন অথবা হোয়াটসঅ্যাপে যোগাযোগ করুন।',
      usedToday: effectiveUsed,
      limit: DAILY_FREE_LIMIT,
    });
    return {
      allowed: false,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
    };
  }

  return {
    allowed: true,
    usingUserKey: false,
    isAdmin: false,
    isProActive: false,
    shouldResetDay: resetEligible,
    shouldResetMonth: false,
    todayDhaka,
    currentMonthDhaka,
    userDoc,
  };
}

function parseJsonSafe<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function extractGeminiErrorDetails(err: unknown): {
  statusCode: number | null;
  message: string;
  body: string;
  combined: string;
} {
  const message = err instanceof Error ? err.message : String(err);
  const e =
    err && typeof err === 'object'
      ? (err as { status?: unknown; statusCode?: unknown; body?: unknown })
      : null;
  const rawStatus =
    typeof e?.status === 'number'
      ? e.status
      : typeof e?.statusCode === 'number'
        ? e.statusCode
        : null;
  const statusMatch = !rawStatus
    ? message.match(/\b(400|401|403|404|429|500|502|503|504)\b/)
    : null;
  const statusCode = rawStatus ?? (statusMatch ? Number(statusMatch[1]) : null);
  const body = typeof e?.body === 'string' ? e.body : '';
  const combined = `${message} ${body}`.trim();
  return { statusCode, message, body, combined };
}

function isDailyQuotaMessage(msg: string): boolean {
  return /requests per day|per day on free tier|retry in \d+h|daily quota/i.test(msg);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI_REQUEST_TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithRetry<T>(
  fn: () => Promise<T>,
  opts?: { timeoutMs?: number; maxAttempts?: number }
): Promise<T> {
  const timeoutMs = opts?.timeoutMs ?? 25_000;
  const maxAttempts = opts?.maxAttempts ?? 2;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      lastError = err;
      const details = extractGeminiErrorDetails(err);
      // Never retry daily quota exhaustion or auth failures — fail fast!
      if (
        isDailyQuotaMessage(details.combined) ||
        details.statusCode === 401 ||
        details.statusCode === 403 ||
        /UNAUTHENTICATED|API_KEY_INVALID|API key not valid|ACCESS_TOKEN_TYPE_UNSUPPORTED|PERMISSION_DENIED/i.test(
          details.combined
        )
      ) {
        throw err;
      }
      const isRetryable =
        details.statusCode === 500 ||
        details.statusCode === 502 ||
        details.statusCode === 503 ||
        details.statusCode === 504 ||
        /500|502|503|504|overloaded|timeout|AI_REQUEST_TIMEOUT|ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE/i.test(
          details.combined
        );
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 + Math.random() * 250));
    }
  }
  throw lastError;
}

function normalizeImageMime(mime: unknown): string {
  const base = String(mime || '').toLowerCase().split(';')[0].trim();
  if (base === 'image/jpg') return 'image/jpeg';
  return base;
}

function isAllowedImageMime(mime: unknown): boolean {
  const normalized = normalizeImageMime(mime);
  return normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp';
}

interface RawAiMeta {
  index?: number;
  title?: string;
  description?: string;
  topKeywords?: unknown;
  keywords?: unknown;
  adobeCategoryId?: number;
  shutterstockCategory?: string;
  shutterstockSecondaryCategory?: string;
  freepikCategory?: string;
  isIllustration?: boolean;
}

function normalizeShutterstockCategoryForAsset(
  raw: unknown,
  assetType: 'photo' | 'vector' | 'video'
): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  const lower = value.toLowerCase();
  const matched = SHUTTERSTOCK_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (!matched) {
    if (lower === 'celebrities') return 'People';
    if (lower === 'art' || lower === 'the arts') {
      return assetType === 'video' ? 'Backgrounds/Textures' : 'Arts';
    }
    if (lower === 'health care') {
      return assetType === 'video' ? 'People' : 'Healthcare/Medical';
    }
    return '';
  }
  if (assetType === 'video') {
    if (SHUTTERSTOCK_VIDEO_CATEGORIES.includes(matched)) return matched;
    return SHUTTERSTOCK_VIDEO_CATEGORY_FALLBACK_MAP[matched] || '';
  }
  return matched;
}

function normalizeMetadata(
  parsed: RawAiMeta,
  assetType: 'photo' | 'vector' | 'video',
  maxTitleLength: number,
  keywordCount: number,
  bannedList: string[]
) {
  const title = sanitizeStockTitle(parsed.title ?? '', maxTitleLength);
  const description = sanitizeStockDescription(parsed.description || '', title, 200);
  const keywords = sanitizeAndRankKeywords({
    topKeywords: parsed.topKeywords,
    keywords: parsed.keywords,
    title,
    assetType,
    bannedList,
    targetCount: keywordCount,
  });

  const rawAdobeId = Math.round(Number(parsed.adobeCategoryId) || 8);
  const adobeCategoryId = ADOBE_CATEGORY_IDS.has(rawAdobeId) ? rawAdobeId : 8;
  const defaultShutterstockCat = assetType === 'video' ? 'Backgrounds/Textures' : 'Abstract';
  const shutterstockCategory =
    normalizeShutterstockCategoryForAsset(parsed.shutterstockCategory, assetType) ||
    defaultShutterstockCat;
  const mappedSecondary = normalizeShutterstockCategoryForAsset(
    parsed.shutterstockSecondaryCategory,
    assetType
  );
  const shutterstockSecondaryCategory =
    mappedSecondary && mappedSecondary !== shutterstockCategory ? mappedSecondary : '';
  const freepikCategory = FREEPIK_CATEGORIES.includes(String(parsed.freepikCategory || ''))
    ? String(parsed.freepikCategory)
    : assetType === 'vector'
      ? 'Vectors'
      : 'Photos';

  return {
    title,
    description,
    keywords,
    adobeCategoryId,
    adobeCategoryName: ADOBE_CATEGORY_NAMES[adobeCategoryId] || 'Graphic Resources',
    shutterstockCategory,
    shutterstockSecondaryCategory,
    freepikCategory,
    isIllustration: Boolean(parsed.isIllustration || assetType === 'vector'),
  };
}

function formatGeminiErrorMessage(
  err: unknown,
  usingUserKey: boolean
): { status: number; code: string; message: string } {
  const details = extractGeminiErrorDetails(err);
  const raw = details.message;
  const combined = details.combined;
  if (raw === 'SERVER_API_KEY_MISSING') {
    return {
      status: 503,
      code: 'SERVER_KEY_MISSING',
      message:
        'সার্ভারে AI সেবা অনুপস্থিত। নিজের Google API Key ব্যবহার করে সাথে সাথে কাজ শুরু করুন।',
    };
  }
  if (/FIRESTORE_READ_FAILED|FIRESTORE_COMMIT_FAILED/i.test(raw)) {
    const statusMatch = raw.match(/:(\d{3}):/);
    const dbStatus = statusMatch ? Number(statusMatch[1]) : 500;
    if (dbStatus === 401) {
      return {
        status: 401,
        code: 'AUTH_EXPIRED',
        message: 'আপনার লগইন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
      };
    }
    if (dbStatus === 429) {
      return {
        status: 429,
        code: 'DB_BUSY',
        message: 'সার্ভারে এই মুহূর্তে অনেক চাপ আছে। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।',
      };
    }
    if (dbStatus === 403) {
      return {
        status: 403,
        code: 'PROFILE_ACCESS_DENIED',
        message: 'অ্যাকাউন্ট প্রোফাইলে অ্যাক্সেস পাওয়া যায়নি। পেজটি রিলোড করে আবার লগইন করুন।',
      };
    }
    return {
      status: 503,
      code: 'DB_UNAVAILABLE',
      message: 'অ্যাকাউন্ট ডাটাবেজে সাময়িক সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।',
    };
  }
  if (
    details.statusCode === 401 ||
    details.statusCode === 403 ||
    /401|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED|API_KEY_INVALID|API key not valid|403|PERMISSION_DENIED/i.test(
      combined
    )
  ) {
    return {
      status: 401,
      code: 'API_KEY_INVALID',
      message: usingUserKey
        ? 'আপনার দেওয়া Google API Key টি সঠিক নয় বা বন্ধ আছে। নতুন সঠিক Key দিয়ে আবার চেষ্টা করুন।'
        : 'সার্ভারের Google API Key টি সঠিক নয় বা মেয়াদোত্তীর্ণ হয়েছে। Settings > Secrets (বা Vercel Environment Variables)-এ সঠিক GEMINI_API_KEY দিন, অথবা উপরের "নিজের Google API Key" অপশনে নিজের Key ব্যবহার করুন।',
    };
  }
  if (isDailyQuotaMessage(combined)) {
    return {
      status: 429,
      code: 'DAILY_QUOTA_EXCEEDED',
      message: usingUserKey
        ? 'আপনার Google API Key-এর আজকের ফ্রি লিমিট শেষ হয়েছে। অন্য Key অথবা পেইড Key দিন।'
        : 'সার্ভারের আজকের ফ্রি AI লিমিট শেষ হয়ে গেছে! উপরের "নিজের Google API Key" অপশনে নিজের Key দিন।',
    };
  }
  if (details.statusCode === 429 || /429|RESOURCE_EXHAUSTED/i.test(combined)) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message: 'একসাথে অনেক রিকোয়েস্ট গেছে। কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।',
    };
  }
  if (/AI_REQUEST_TIMEOUT|timeout|ETIMEDOUT/i.test(combined)) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'AI সার্ভার থেকে উত্তর আসতে দেরি হয়েছে। আবার চেষ্টা করুন।',
    };
  }
  const cleanMsg = raw
    .replace(/:\s*\{"httpMeta"[\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return {
    status: 502,
    code: 'AI_ERROR',
    message: cleanMsg
      ? `AI প্রসেসিংয়ে সমস্যা হয়েছে (${cleanMsg})। আবার চেষ্টা করুন।`
      : 'AI প্রসেসিংয়ে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
  };
}

const app = express();
app.use(express.json({ limit: '16mb' }));
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object') {
    const e = err as { type?: string; status?: number };
    if (e.type === 'entity.too.large' || e.status === 413) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'ইমেজ ফাইলটি অনেক বড়। ছোট ছবি দিয়ে আবার চেষ্টা করুন।',
      });
      return;
    }
    if (err instanceof SyntaxError && e.status === 400) {
      res.status(400).json({
        code: 'INVALID_JSON',
        message: 'রিকোয়েস্ট ডেটা পড়া যায়নি। আবার চেষ্টা করুন।',
      });
      return;
    }
  }
  next(err);
});

app.get('/api/ai/status', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    model: GEMINI_MODEL,
    dailyFreeLimit: DAILY_FREE_LIMIT,
    monthlyFreeVideoLimit: MONTHLY_FREE_VIDEO_LIMIT,
    maxBatchSize: MAX_BATCH_SIZE,
    todayDhaka: getTodayDhaka(),
    currentMonthDhaka: getCurrentMonthDhaka(),
  });
});

// Verify a user-supplied Google Gemini API key without saving or logging it
app.post('/api/ai/verify-key', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  if (!userKey) {
    res.status(400).json({
      code: 'INVALID_KEY_FORMAT',
      message: 'সঠিক Google Gemini API Key লিখুন।',
    });
    return;
  }

  const startedAt = Date.now();
  try {
    const ai = getGeminiClientForKey(userKey);
    await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: 'ok',
        store: false,
        generation_config: { max_output_tokens: 8 },
      }),
      15_000
    );
    res.json({
      ok: true,
      model: GEMINI_MODEL,
      latencyMs: Date.now() - startedAt,
      message: 'আপনার Google API Key সফলভাবে সংযুক্ত হয়েছে!',
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, true);
    res.status(status).json({ code, message });
  }
});

// Single-image metadata endpoint (supports built-in key OR user's own key)
app.post('/api/ai/metadata', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      filename?: unknown;
      assetType?: unknown;
      maxTitleLength?: unknown;
      keywordCount?: unknown;
      styleHint?: unknown;
      bannedKeywords?: unknown;
    };

    const filename = String(body.filename || 'asset').slice(0, 180);
    const assetType: 'photo' | 'vector' | 'video' =
      body.assetType === 'vector' || body.assetType === 'video' ? body.assetType : 'photo';
    const maxTitleLength = Math.min(200, Math.max(40, Number(body.maxTitleLength) || 75));
    const keywordCount = Math.min(50, Math.max(15, Number(body.keywordCount) || 40));
    const styleHint = String(body.styleHint || '').trim().slice(0, 240);
    const bannedList = String(body.bannedKeywords || '')
      .slice(0, 500)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const hasImage =
      typeof body.imageBase64 === 'string' &&
      body.imageBase64.length > 100 &&
      body.imageBase64.length < 10_000_000 &&
      typeof body.mimeType === 'string' &&
      isAllowedImageMime(body.mimeType);

    const assetLabel =
      assetType === 'vector'
        ? 'vector graphic'
        : assetType === 'video'
          ? 'video frame'
          : 'stock photo/artwork';

    const shutterstockAllowedCategories =
      assetType === 'video' ? SHUTTERSTOCK_VIDEO_CATEGORIES : SHUTTERSTOCK_CATEGORIES;

    const mediumRule =
      assetType === 'vector'
        ? 'This is a VECTOR/ILLUSTRATION graphic. Do NOT output photography terms (photo, photograph, dslr, camera shot).'
        : assetType === 'video'
          ? 'This is a VIDEO frame preview. Describe only the clearly visible subject, setting, lighting, and apparent visual composition without inventing off-screen events or camera cuts. Do NOT output 4k, 8k, hd, uhd, fps, mp4, mov, stock video, vector, or eps.'
          : 'This is a PHOTO/RASTER image. Do NOT output vector terms (vector, vector art, eps, svg, clipart) unless literally visible.';

    const cleanFileHint = filename.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_.\-]+/g, ' ').trim();
    const useFilenameHint = !hasImage && !isMeaninglessFilename(filename);
    const remainingKwCount = Math.max(10, keywordCount - 5);

    const promptText = [
      `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer. Analyze this ${assetLabel} carefully and produce strictly accurate, rejection-proof English metadata.`,
      hasImage
        ? 'GROUNDING RULE: Base EVERY word of the title, description, and keywords ONLY on what is clearly visible in the image pixels. Do NOT guess brands, celebrities, exact cities/countries (unless unmistakably identifiable landmarks/flags), unseen objects, fake seasons, or random filenames.'
        : useFilenameHint
          ? `No image pixels provided. Use only this meaningful filename hint conservatively without inventing unseen details: "${cleanFileHint}".`
          : 'No image pixels provided and filename is generic. Output safe, neutral descriptive metadata based strictly on asset type.',
      mediumRule,
      styleHint ? `Creator context hint (use only if consistent with the visual): ${styleHint}` : '',
      bannedList.length ? `Strictly exclude these banned terms: ${bannedList.join(', ')}` : '',
      `TITLE RULES: Natural, literal, buyer-ready English sentence describing WHO/WHAT + ACTION/STATE + SETTING/KEY VISUAL DETAIL. Length <= ${maxTitleLength} chars. No keyword stuffing, no trailing period, no "4K/HD/free/royalty-free/stock/brand names".`,
      `DESCRIPTION RULES: Clear factual English sentence (90-175 chars) expanding naturally on the visible subject, lighting, mood, and commercial context.`,
      `TOP 5 KEYWORDS ("topKeywords"): Provide EXACTLY 5 single-word or tight 2-word lowercase English terms with the HIGHEST buyer search value, strictly matching the visible image/video:`,
      `  1) Exact primary subject (e.g. "golden retriever", "coffee cup", "businesswoman")`,
      `  2) Core visible action/state/pose (e.g. "running", "pouring", "smiling") or defining trait`,
      `  3) Secondary key visible object/detail (e.g. "autumn leaves", "ceramic mug", "laptop")`,
      `  4) Visible setting/environment (e.g. "city park", "wooden table", "modern office")`,
      `  5) Most specific visible topic/mood/style (e.g. "morning light", "flat design", "aerial view")`,
      `  NEVER put weak fillers ("background", "concept", "design", "modern", "color", "colorful", "beautiful", "nice", "image", "photo", "stock", "wallpaper", "template", "view", "shot") in topKeywords unless literally no more specific subject exists.`,
      `REMAINING KEYWORDS ("keywords"): Provide ${remainingKwCount} ADDITIONAL unique lowercase English terms (1-2 words each, no singular/plural repeats of topKeywords, no spam, no extensions, no brands, no 4k/hd/free/ai generated). Cover visible colors, lighting, mood, angle, composition, synonyms, and realistic commercial use cases.`,
      `CATEGORIES: adobeCategoryId integer 1-21. shutterstockCategory & shutterstockSecondaryCategory ONLY from [${shutterstockAllowedCategories.join(', ')}]. freepikCategory ONLY from [${FREEPIK_CATEGORIES.join(', ')}]. Set isIllustration=true only for vectors/drawings/3D/digital illustrations.`,
    ]
      .filter(Boolean)
      .join('\n');

    const inputContent = hasImage
      ? [
          {
            type: 'image' as const,
            mime_type: body.mimeType as string,
            data: body.imageBase64 as string,
          },
          { type: 'text' as const, text: promptText },
        ]
      : promptText;

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputContent,
        store: false,
        generation_config: { temperature: 0.2 },
        system_instruction:
          'You are a strict microstock metadata auditor. Accuracy beats creativity: describe ONLY what is visibly present in the image or video frame. Zero hallucinations, zero spam, zero irrelevant tags. Prioritize the 5 most exact, searchable, subject-matching keywords in topKeywords.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              topKeywords: {
                type: 'array',
                items: { type: 'string' },
                description:
                  'Exactly 5 highest-priority, concrete, pixel-grounded English keywords in rank order.',
              },
              keywords: {
                type: 'array',
                items: { type: 'string' },
                description: 'Additional unique relevant English keywords ordered by relevance.',
              },
              adobeCategoryId: { type: 'integer' },
              shutterstockCategory: { type: 'string' },
              shutterstockSecondaryCategory: { type: 'string' },
              freepikCategory: { type: 'string' },
              isIllustration: { type: 'boolean' },
            },
            required: [
              'title',
              'description',
              'topKeywords',
              'keywords',
              'adobeCategoryId',
              'shutterstockCategory',
              'freepikCategory',
              'isIllustration',
            ],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) throw new Error('Empty response from AI model');
    const parsed = parseJsonSafe<RawAiMeta>(rawText);
    const metadata = normalizeMetadata(parsed, assetType, maxTitleLength, keywordCount, bannedList);

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error('Usage update error:', usageErr);
      }
    }

    res.json({
      metadata,
      model: GEMINI_MODEL,
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// High-speed multi-image batch endpoint (up to 5 images per single Gemini call!)
app.post('/api/ai/metadata-batch', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;

    const body = req.body as {
      items?: Array<{
        id?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
        filename?: unknown;
        assetType?: unknown;
      }>;
      maxTitleLength?: unknown;
      keywordCount?: unknown;
      styleHint?: unknown;
      bannedKeywords?: unknown;
    };

    const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_BATCH_SIZE) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ code: 'EMPTY_BATCH', message: 'কোনো ফাইল পাঠানো হয়নি।' });
      return;
    }

    // Free users on shared server quota are capped to 1 item per request so rules stay strictly enforced
    if (!quota.usingUserKey && !quota.isAdmin && !quota.isProActive && rawItems.length > 1) {
      res.status(400).json({
        code: 'FREE_BATCH_LIMIT',
        message: 'ফ্রি প্ল্যানে একবারে ১টি ফাইল প্রসেস হয়। ফাস্ট ব্যাচের জন্য নিজের Google API Key দিন অথবা প্রো নিন।',
      });
      return;
    }

    const maxTitleLength = Math.min(200, Math.max(40, Number(body.maxTitleLength) || 75));
    const keywordCount = Math.min(50, Math.max(15, Number(body.keywordCount) || 40));
    const styleHint = String(body.styleHint || '').trim().slice(0, 240);
    const bannedList = String(body.bannedKeywords || '')
      .slice(0, 500)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const normalizedInputs = rawItems.map((it, idx) => {
      const assetType: 'photo' | 'vector' | 'video' =
        it.assetType === 'vector' || it.assetType === 'video' ? it.assetType : 'photo';
      const hasImage =
        typeof it.imageBase64 === 'string' &&
        it.imageBase64.length > 100 &&
        it.imageBase64.length < 4_000_000 &&
        typeof it.mimeType === 'string' &&
        isAllowedImageMime(it.mimeType);
      return {
        index: idx,
        id: String(it.id || idx),
        filename: String(it.filename || `asset-${idx}`).slice(0, 180),
        assetType,
        hasImage,
        mimeType: hasImage ? (it.mimeType as string) : '',
        imageBase64: hasImage ? (it.imageBase64 as string) : '',
      };
    });

    const hasVideo = normalizedInputs.some((i) => i.assetType === 'video');
    const hasNonVideo = normalizedInputs.some((i) => i.assetType !== 'video');
    const shutterstockCategoryRule =
      hasVideo && !hasNonVideo
        ? `shutterstockCategory & shutterstockSecondaryCategory from [${SHUTTERSTOCK_VIDEO_CATEGORIES.join(', ')}].`
        : hasVideo && hasNonVideo
          ? `For type=video pick shutterstockCategory & shutterstockSecondaryCategory ONLY from [${SHUTTERSTOCK_VIDEO_CATEGORIES.join(', ')}]. For photo/vector pick from [${SHUTTERSTOCK_CATEGORIES.join(', ')}].`
          : `shutterstockCategory & shutterstockSecondaryCategory from [${SHUTTERSTOCK_CATEGORIES.join(', ')}].`;

    const remainingKwCount = Math.max(10, keywordCount - 5);
    const contentParts: Array<
      { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
    > = [
      {
        type: 'text',
        text: [
          `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer. Analyze ALL ${normalizedInputs.length} assets below INDEPENDENTLY and return a JSON array with EXACTLY ${normalizedInputs.length} objects matching "index" 0..${normalizedInputs.length - 1}.`,
          'ISOLATION RULE: NEVER copy or bleed titles or keywords from one asset index into another asset index.',
          'GROUNDING RULE: For every asset with an image/video frame, describe ONLY what is visibly present in THAT specific image/frame. Do NOT guess brands, celebrities, exact cities/countries (unless unmistakable landmarks/flags), unseen actions, or fake details.',
          styleHint ? `Creator context hint (use only where visually true): ${styleHint}` : '',
          bannedList.length ? `Strictly exclude these banned terms: ${bannedList.join(', ')}` : '',
          `TITLE RULES: Natural literal English sentence describing visible subject + action/detail + setting. <= ${maxTitleLength} chars. No keyword stuffing, no trailing dot, no 4K/HD/free/royalty-free/stock/brands.`,
          `DESCRIPTION RULES: Clear factual English sentence (90-175 chars) matching that asset.`,
          `TOP 5 KEYWORDS ("topKeywords"): EXACTLY 5 concrete, highest-value lowercase English terms (1-2 words) strictly matching THAT asset's primary subject, action/trait, key visible object, setting, and specific topic. NEVER waste slots 1-5 on generic fillers (background, concept, design, modern, color, colorful, beautiful, nice, image, photo, stock, template, wallpaper, view, shot) unless literally no concrete subject exists.`,
          `REMAINING KEYWORDS ("keywords"): ${remainingKwCount} ADDITIONAL unique lowercase English terms (no singular/plural echoes of topKeywords, no spam, no 4k/hd/free/extensions/brands). Match the asset medium: no "vector/eps/clipart" on photo, no "photo/dslr" on vector, no "vector/photo/4k/mp4" on video.`,
          `CATEGORIES: adobeCategoryId 1-21. ${shutterstockCategoryRule} freepikCategory from [${FREEPIK_CATEGORIES.join(', ')}].`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ];

    for (const item of normalizedInputs) {
      const cleanName = item.filename.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_.\-]+/g, ' ').trim();
      const hintLine =
        item.hasImage || isMeaninglessFilename(item.filename)
          ? `ASSET index=${item.index} type=${item.assetType}${item.hasImage ? ' (analyze attached pixels ONLY, ignore filename)' : ''}`
          : `ASSET index=${item.index} type=${item.assetType} filename_hint="${cleanName}"`;
      contentParts.push({
        type: 'text',
        text: hintLine,
      });
      if (item.hasImage) {
        contentParts.push({
          type: 'image',
          mime_type: item.mimeType,
          data: item.imageBase64,
        });
      }
    }

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: contentParts,
        store: false,
        generation_config: { temperature: 0.2 },
        system_instruction:
          'Output ONLY a JSON array matching every asset index in order. Strictly isolate each asset — zero cross-image leakage, zero hallucinations, zero spam. Select the 5 most exact visible-content keywords in topKeywords for every single asset.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                title: { type: 'string' },
                description: { type: 'string' },
                topKeywords: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'Exactly 5 highest-priority concrete English keywords strictly matching this asset index.',
                },
                keywords: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Additional unique relevant English keywords ordered by relevance.',
                },
                adobeCategoryId: { type: 'integer' },
                shutterstockCategory: { type: 'string' },
                shutterstockSecondaryCategory: { type: 'string' },
                freepikCategory: { type: 'string' },
                isIllustration: { type: 'boolean' },
              },
              required: [
                'index',
                'title',
                'description',
                'topKeywords',
                'keywords',
                'adobeCategoryId',
                'shutterstockCategory',
                'freepikCategory',
                'isIllustration',
              ],
            },
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '[]';
    const parsedList = parseJsonSafe<RawAiMeta[]>(rawText);
    if (!Array.isArray(parsedList) || parsedList.length === 0) {
      throw new Error('Batch AI returned empty array');
    }

    const results = normalizedInputs.map((inp) => {
      const match =
        parsedList.find((r) => Math.round(Number(r.index)) === inp.index) ?? parsedList[inp.index];
      if (!match) {
        return { id: inp.id, ok: false as const, message: 'এই ফাইলের উত্তর আসেনি।' };
      }
      return {
        id: inp.id,
        ok: true as const,
        metadata: normalizeMetadata(match, inp.assetType, maxTitleLength, keywordCount, bannedList),
      };
    });

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error('Usage update error:', usageErr);
      }
    }

    res.json({
      results,
      model: GEMINI_MODEL,
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side Image-to-Prompt reverse engineer (supports built-in key OR user's own key)
app.post('/api/ai/prompt', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      aspectRatio?: unknown;
      detailLevel?: unknown;
    };

    if (
      typeof body.imageBase64 !== 'string' ||
      body.imageBase64.length < 100 ||
      body.imageBase64.length > 10_000_000 ||
      typeof body.mimeType !== 'string' ||
      !isAllowedImageMime(body.mimeType)
    ) {
      res.status(400).json({
        code: 'INVALID_IMAGE',
        message: 'সঠিক JPG, PNG অথবা WebP ইমেজ আপলোড করুন।',
      });
      return;
    }

    const aspectRatio = String(body.aspectRatio || 'auto').slice(0, 16);
    const detailLevel =
      body.detailLevel === 'concise' || body.detailLevel === 'vector'
        ? body.detailLevel
        : 'detailed';

    const styleGuidance =
      detailLevel === 'vector'
        ? 'Focus on flat vector illustration styling, clean shapes, solid colors, isolated composition, commercial icon/graphic feel.'
        : detailLevel === 'concise'
          ? 'Keep both prompts crisp, focused, and concise (25-45 words each).'
          : 'Write rich, commercial, high-detail prompts covering subject, action, lighting, color palette, lens/composition, mood, and texture.';

    const arInstruction =
      aspectRatio !== 'auto' ? `Target aspect ratio hint: ${aspectRatio}.` : '';

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: [
          {
            type: 'image',
            mime_type: body.mimeType as string,
            data: body.imageBase64 as string,
          },
          {
            type: 'text',
            text: `Reverse-engineer this image into two clean, ready-to-paste commercial AI image generation prompts:\n- "googleFlow": optimized for Google Flow / Imagen 3.\n- "adobeFirefly": optimized for Adobe Firefly commercial stock generation (avoid brand names and celebrity names).\n${styleGuidance}\n${arInstruction}`,
          },
        ],
        store: false,
        system_instruction:
          'You are an expert prompt engineer who accurately reverse-engineers visual assets for commercial stock generation.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              googleFlow: { type: 'string' },
              adobeFirefly: { type: 'string' },
            },
            required: ['googleFlow', 'adobeFirefly'],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '';
    const parsed = parseJsonSafe<{ googleFlow?: string; adobeFirefly?: string }>(rawText);

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error('Usage update error:', usageErr);
      }
    }

    res.json({
      prompts: {
        googleFlow: String(parsed.googleFlow || '').trim(),
        adobeFirefly: String(parsed.adobeFirefly || '').trim(),
      },
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side 4K Seamless Motion Scene Generator (supports Image-to-Motion & Text-to-Motion)
app.post('/api/ai/motion-scene', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'video');
    if (!quota.allowed) return;

    const body = (req.body || {}) as {
      mode?: unknown;
      visualMatch?: unknown;
      motionStyle?: unknown;
      archetypePreference?: unknown;
      heroSubjectPreference?: unknown;
      copySpaceSide?: unknown;
      avoidArchetypes?: unknown;
      recentTitles?: unknown;
      nonce?: unknown;
      prompt?: unknown;
      notes?: unknown;
      imageBase64?: unknown;
      mimeType?: unknown;
      variationHint?: unknown;
    };

    const mode: 'image' | 'text' = body.mode === 'image' ? 'image' : 'text';
    const visualMatch: 'exact' | 'remix' = body.visualMatch === 'exact' ? 'exact' : 'remix';
    const motionStyle: MotionStyle =
      body.motionStyle === 'smooth' ||
      body.motionStyle === 'pulse' ||
      body.motionStyle === 'parallax' ||
      body.motionStyle === 'ambient'
        ? body.motionStyle
        : 'auto';
    const archetypePreference: MotionArchetype | null =
      typeof body.archetypePreference === 'string' &&
      ALL_MOTION_ARCHETYPES.includes(body.archetypePreference as MotionArchetype)
        ? (body.archetypePreference as MotionArchetype)
        : null;
    const heroSubjectPreference: MotionHeroSubject | null =
      typeof body.heroSubjectPreference === 'string' &&
      ALL_HERO_SUBJECTS.includes(body.heroSubjectPreference as MotionHeroSubject)
        ? (body.heroSubjectPreference as MotionHeroSubject)
        : null;
    const requestedCopySpace: CopySpaceSide | null =
      body.copySpaceSide === 'left' ||
      body.copySpaceSide === 'right' ||
      body.copySpaceSide === 'center' ||
      body.copySpaceSide === 'none'
        ? body.copySpaceSide
        : null;
    const avoidArchetypes = Array.isArray(body.avoidArchetypes)
      ? body.avoidArchetypes
          .filter((a): a is string => typeof a === 'string')
          .slice(0, 6)
      : [];
    const recentTitles = Array.isArray(body.recentTitles)
      ? body.recentTitles.filter((t): t is string => typeof t === 'string').slice(0, 6)
      : [];
    const userSaltRaw = `${req.authUser?.uid || 'anon'}:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`;
    let userHash = 2166136261;
    for (let i = 0; i < userSaltRaw.length; i++) {
      userHash ^= userSaltRaw.charCodeAt(i);
      userHash = Math.imul(userHash, 16777619);
    }
    const clientNonce = Math.abs(Math.floor(Number(body.nonce) || 0));
    const creativeSeed =
      (Math.abs(userHash ^ Math.imul(clientNonce || 1337, 2654435761)) % 899_000) + 1000;
    const prompt = String(body.prompt || '').trim().slice(0, 600);
    const notes = String(body.notes || '').trim().slice(0, 300);
    const variationHint = String(body.variationHint || '').trim().slice(0, 120);

    let cleanImageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    let cleanMimeType = normalizeImageMime(body.mimeType);
    const dataUrlMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(cleanImageBase64);
    if (dataUrlMatch) {
      if (!isAllowedImageMime(cleanMimeType)) {
        cleanMimeType = normalizeImageMime(dataUrlMatch[1]);
      }
      cleanImageBase64 = dataUrlMatch[2].trim();
    }

    const hasImage =
      cleanImageBase64.length > 50 &&
      cleanImageBase64.length < 14_000_000 &&
      isAllowedImageMime(cleanMimeType);

    if (mode === 'image' && !hasImage) {
      res.status(400).json({
        code: 'INVALID_IMAGE',
        message: 'সঠিক JPG, PNG অথবা WebP রেফারেন্স ইমেজ আপলোড করুন।',
      });
      return;
    }

    if (mode === 'text' && !prompt) {
      res.status(400).json({
        code: 'EMPTY_PROMPT',
        message: 'মোশন ভিডিও তৈরির জন্য একটি ছোট প্রম্পট লিখুন।',
      });
      return;
    }

    const instructionLines = [
      'You are a senior 4K commercial stock motion-graphics director. Your #1 priority is ~90% literal fidelity to the user prompt (exact colors, exact subject, mood, and composition) while keeping every video unique for Adobe Stock / Shutterstock (zero Similar Content rejections).',
      `1. Pick EXACTLY ONE hero background "archetype" from: ${ALL_MOTION_ARCHETYPES.join(', ')}.`,
      archetypePreference
        ? `REQUIRED archetype (user chose it): "${archetypePreference}".`
        : avoidArchetypes.length > 0
          ? `DIVERSITY RULE: Avoid repeating (${avoidArchetypes.join(', ')}) unless the prompt explicitly asks for that exact style.`
          : '',
      `2. Pick EXACTLY ONE focal "heroSubject" from: ${ALL_HERO_SUBJECTS.join(', ')}. Use "none" for pure abstract/landscape/tunnel/rain scenes; use a concrete focal subject (e.g. crescent_lantern for Ramadan/Eid, heart_pulse for medical/heartbeat/love, globe_wireframe for earth/global/news, clock_gears for time/countdown/mechanical, soundwave_eq for music/audio/podcast, christmas_tree for Xmas/holiday, lotus_flower for floral/zen, sunburst_rays for promo/sale, radar_hud for scanner/tactical) whenever the prompt mentions one.`,
      heroSubjectPreference
        ? `REQUIRED heroSubject (user chose it): "${heroSubjectPreference}".`
        : '',
      requestedCopySpace
        ? `REQUIRED copySpaceSide (user chose it): "${requestedCopySpace}". Place focalX around 71 if left, 29 if right, 50 otherwise.`
        : 'Set copySpaceSide to "left", "right", "center", or "none" depending on prompt instructions (default "none").',
      recentTitles.length > 0
        ? `ANTI-SIMILAR RULE: Do NOT reuse similar titles, palettes, or angles from: ${recentTitles.join(' | ')}.`
        : '',
      `Creative uniqueness seed: ${creativeSeed}. Vary layoutVariant (integer 0-7 for completely distinct framing/geometry), cameraRollDeg (-12 to 12), secondaryHueShiftDeg (-40 to 40), depthLayers (2-4), backgroundAngleDeg (0-359), polygonSides (3-12), directionAngleDeg (-180 to 180), focalX (20-80), focalY (28-72), and focalScale (0.7-1.35). Output a rich 4-color #RRGGBB cinema palette (deep shadow, rich midtone, vibrant secondary, luminous highlight) — NEVER reuse default/stock hex triplets across different prompts.`,
      'COLOR FIDELITY RULE: Extract the EXACT colors named in the prompt (e.g., if user asks for emerald green & gold, red & black, pastel pink, navy & cyan, white minimalist — palette MUST faithfully reflect those exact colors, with subtle unique cinematic shade nuance!).',
      'MATCH REPORT: Return "promptMatchScore" (integer 75..98 honestly estimating visual alignment with the prompt) and "matchedElements" (array of 3-5 short tags listing what the scene literally matches, e.g. ["Golden Palette","Crescent Moon","Hanging Lantern","Left Copy Space"]).',
      mode === 'image'
        ? visualMatch === 'exact'
          ? 'EXACT MATCH mode: The user reference photo is rendered behind your overlays with gentle camera Ken Burns drift. Extract its dominant hex palette and output ONLY subtle complementary ambient overlays (particles, lightRays). Set heroSubject to "none".'
          : 'CREATIVE REMIX mode: Closely analyze the reference image subject & colors and pick the MOST visually faithful archetype, heroSubject, and matching palette.'
        : `TEXT TO MOTION mode: Design a stunning 4K commercial motion loop faithfully depicting: "${prompt}".`,
      'Archetype guide: landscape (mountains/sunset/valley/desert), tunnel (zooming 3D polygon portal), rain (falling rain/matrix/meteors), mandala (rotating sacred lotus geometry), dna (3D double helix/medical), ocean (underwater caustics/bubbles), aurora (northern lights curtains + stars), matrix_grid (3D synthwave grid + network), fireworks (celebratory night bursts), leaves_petals (tumbling petals/autumn leaves), geometric (floating 3D glass shards/triangles), liquid_silk (luxury gold silk waves/bokeh).',
      `Motion style: ${motionStyle}.`,
      notes ? `Extra motion notes: ${notes}.` : '',
      variationHint ? `Variation direction: ${variationHint}.` : '',
      'All colors MUST be valid #RRGGBB hex strings. Keep particle counts 20-70. Output concise title (<=50 chars) and 1-sentence visual description.',
    ].filter(Boolean);

    const inputContent = hasImage
      ? [
          {
            type: 'image' as const,
            mime_type: cleanMimeType,
            data: cleanImageBase64,
          },
          { type: 'text' as const, text: instructionLines.join('\n') },
        ]
      : instructionLines.join('\n');

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputContent,
        store: false,
        generation_config: { temperature: 1.0 },
        system_instruction:
          'Output ONLY valid JSON. Make every single scene visually distinct in archetype, color palette, angle, and geometry from previous scenes.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              archetype: { type: 'string' },
              heroSubject: { type: 'string' },
              focalX: { type: 'number' },
              focalY: { type: 'number' },
              focalScale: { type: 'number' },
              copySpaceSide: { type: 'string' },
              promptMatchScore: { type: 'integer' },
              matchedElements: { type: 'array', items: { type: 'string' } },
              seed: { type: 'integer' },
              layoutVariant: { type: 'integer' },
              cameraRollDeg: { type: 'number' },
              secondaryHueShiftDeg: { type: 'number' },
              depthLayers: { type: 'integer' },
              polygonSides: { type: 'integer' },
              directionAngleDeg: { type: 'number' },
              style: { type: 'string' },
              palette: { type: 'array', items: { type: 'string' } },
              backgroundAngleDeg: { type: 'number' },
              vignetteOpacity: { type: 'number' },
              filmGrain: { type: 'number' },
              cameraZoom: { type: 'number' },
              cameraPanX: { type: 'number' },
              cameraPanY: { type: 'number' },
              orb: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  glowColor: { type: 'string' },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  radiusPercent: { type: 'number' },
                  pulseAmount: { type: 'number' },
                  driftX: { type: 'number' },
                  driftY: { type: 'number' },
                  opacity: { type: 'number' },
                },
              },
              stars: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  count: { type: 'integer' },
                  opacity: { type: 'number' },
                  flareCount: { type: 'integer' },
                  seed: { type: 'integer' },
                },
              },
              constellation: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  lineColor: { type: 'string' },
                  count: { type: 'integer' },
                  connectDistPercent: { type: 'number' },
                  opacity: { type: 'number' },
                  seed: { type: 'integer' },
                },
              },
              lightRays: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  opacity: { type: 'number' },
                  count: { type: 'integer' },
                  originX: { type: 'number' },
                  originY: { type: 'number' },
                  spreadDeg: { type: 'number' },
                  angleDeg: { type: 'number' },
                  swayDeg: { type: 'number' },
                  widthRatio: { type: 'number' },
                },
              },
              grid: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  opacity: { type: 'number' },
                  horizonY: { type: 'number' },
                  perspective: { type: 'boolean' },
                  spacing: { type: 'number' },
                },
              },
              speedBurst: {
                type: 'object',
                nullable: true,
                properties: {
                  color: { type: 'string' },
                  count: { type: 'integer' },
                  centerX: { type: 'number' },
                  centerY: { type: 'number' },
                  opacity: { type: 'number' },
                  thickness: { type: 'number' },
                  seed: { type: 'integer' },
                },
              },
              meshBlobs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    color: { type: 'string' },
                    x: { type: 'number' },
                    y: { type: 'number' },
                    radiusPercent: { type: 'number' },
                    opacity: { type: 'number' },
                    orbitX: { type: 'number' },
                    orbitY: { type: 'number' },
                    phase: { type: 'number' },
                    cycles: { type: 'integer' },
                  },
                },
              },
              clouds: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    color: { type: 'string' },
                    yPercent: { type: 'number' },
                    count: { type: 'integer' },
                    scale: { type: 'number' },
                    opacity: { type: 'number' },
                    driftCycles: { type: 'integer' },
                    seed: { type: 'integer' },
                  },
                },
              },
              rings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    color: { type: 'string' },
                    x: { type: 'number' },
                    y: { type: 'number' },
                    count: { type: 'integer' },
                    baseRadiusPercent: { type: 'number' },
                    spacingPercent: { type: 'number' },
                    thickness: { type: 'number' },
                    opacity: { type: 'number' },
                    arcDegrees: { type: 'number' },
                    pulseAmount: { type: 'number' },
                    rotationCycles: { type: 'integer' },
                  },
                },
              },
              mountains: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    color: { type: 'string' },
                    yPercent: { type: 'number' },
                    heightPercent: { type: 'number' },
                    peaks: { type: 'integer' },
                    seed: { type: 'integer' },
                    driftX: { type: 'number' },
                    trees: { type: 'boolean' },
                  },
                },
              },
              waves: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    color: { type: 'string' },
                    opacity: { type: 'number' },
                    yPercent: { type: 'number' },
                    amplitude: { type: 'number' },
                    frequency: { type: 'number' },
                    phase: { type: 'number' },
                    cycles: { type: 'integer' },
                    fillToBottom: { type: 'boolean' },
                    strokeWidth: { type: 'number' },
                  },
                },
              },
              ribbons: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    colorA: { type: 'string' },
                    colorB: { type: 'string' },
                    opacity: { type: 'number' },
                    yPercent: { type: 'number' },
                    amplitude: { type: 'number' },
                    thickness: { type: 'number' },
                    frequency: { type: 'number' },
                    phase: { type: 'number' },
                    glow: { type: 'boolean' },
                  },
                },
              },
              particles: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kind: { type: 'string' },
                    color: { type: 'string' },
                    count: { type: 'integer' },
                    minSize: { type: 'number' },
                    maxSize: { type: 'number' },
                    opacity: { type: 'number' },
                    driftX: { type: 'integer' },
                    driftY: { type: 'integer' },
                    seed: { type: 'integer' },
                  },
                },
              },
            },
            required: ['title', 'description', 'archetype', 'palette'],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '{}';
    const parsed = parseJsonSafe<Record<string, unknown>>(rawText);
    const normalizedInput = {
      ...parsed,
      seed: creativeSeed,
      ...(archetypePreference ? { archetype: archetypePreference } : {}),
      ...(heroSubjectPreference ? { heroSubject: heroSubjectPreference } : {}),
      ...(requestedCopySpace ? { copySpaceSide: requestedCopySpace } : {}),
      ...(mode === 'image' && visualMatch === 'exact' ? { heroSubject: 'none' } : {}),
    };
    const scene = enrichMotionSceneFromPrompt(
      sanitizeMotionScene(normalizedInput, motionStyle),
      archetypePreference ? '' : prompt,
      mode === 'image' && visualMatch === 'exact'
    );

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      monthlyVideoMonth: string;
      monthlyVideoCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordVideoUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.currentMonthDhaka,
          quota.shouldResetMonth
        );
      } catch (usageErr) {
        console.error('Video usage update error:', usageErr);
      }
    }

    res.json({
      ok: true,
      scene,
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            monthlyVideoMonth: updatedUsage.monthlyVideoMonth,
            monthlyVideoCount: updatedUsage.monthlyVideoCount,
            monthlyVideoLimit: MONTHLY_FREE_VIDEO_LIMIT,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side Microstock Market Trend Analyzer (30 / 60 / 180 days) powered by Google Search grounding
app.post('/api/ai/trending-niches', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const body = (req.body || {}) as {
      windowDays?: unknown;
      assetFilter?: unknown;
      focusTopic?: unknown;
      forceRefresh?: unknown;
    };

    const windowDays = parseTrendWindow(body.windowDays);
    const assetFilter = parseTrendAssetFilter(body.assetFilter);
    const focusTopic = String(body.focusTopic || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const forceRefresh = Boolean(body.forceRefresh);
    const todayDhaka = getTodayDhaka();
    const startDate = getWindowStartDateIso(todayDhaka, windowDays);
    const cacheKey = `${todayDhaka}|${windowDays}|${assetFilter}|${focusTopic.toLowerCase()}`;

    const cached = trendAnalysisCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAtMs > Date.now()) {
      res.json({
        ...cached.payload,
        cached: true,
        quota: null,
      });
      return;
    }

    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;

    const assetFocusLine =
      assetFilter === 'all'
        ? 'Cover the full microstock market across Photo, Vector/Illustration, and Stock Video.'
        : `Focus strongly on microstock demand for ${assetFilter.toUpperCase()} assets.`;

    const refreshNonce = forceRefresh ? Date.now() % 10000 : 0;
    const promptText = [
      `Date: ${todayDhaka}. Analyze global microstock market trends (Adobe Stock, Shutterstock, Freepik, iStock, Vecteezy) for the recent ${windowDays}-day window (${startDate} to ${todayDhaka}), accounting for exact seasonal demand, upcoming global holidays, commercial ad campaigns, business/tech themes, and underserved evergreen niches.`,
      assetFocusLine,
      focusTopic ? `Special focus topic: "${focusTopic}". Keep every niche directly relevant to this topic.` : '',
      forceRefresh ? `Refresh angle seed: ${refreshNonce} — highlight fresh underserved opportunities.` : '',
      `Return 10 distinct, high-commercial-value trending niches. Keep marketSummary (1-2 short Bengali sentences), nameBn (3-6 Bengali words), and marketSignal (1 short Bengali sentence) crisp and accurate.`,
    ]
      .filter(Boolean)
      .join('\n');

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () =>
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: promptText,
          store: false,
          generation_config: {
            thinking_level: 'minimal',
            temperature: forceRefresh ? 0.65 : 0.4,
          },
          system_instruction:
            'You are a senior Microstock Market Research Analyst for Adobe Stock, Shutterstock, and Freepik. Return strictly valid JSON with accurate, high-demand commercial niches tailored to the exact date and time window.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                marketSummary: { type: 'string' },
                niches: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      nameBn: { type: 'string' },
                      category: { type: 'string' },
                      demandLevel: { type: 'string' },
                      competitionLevel: { type: 'string' },
                      bestAssetTypes: { type: 'array', items: { type: 'string' } },
                      marketSignal: { type: 'string' },
                      keywords: { type: 'array', items: { type: 'string' } },
                    },
                    required: [
                      'name',
                      'nameBn',
                      'category',
                      'demandLevel',
                      'competitionLevel',
                      'bestAssetTypes',
                      'marketSignal',
                      'keywords',
                    ],
                  },
                },
              },
              required: ['marketSummary', 'niches'],
            },
          },
        }),
      { timeoutMs: 20_000, maxAttempts: 2 }
    );

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) throw new Error('Empty trend response from AI model');
    const jsonBlock = extractJsonBlockFromText(rawText);
    const parsed = parseJsonSafe<{ marketSummary?: string; niches?: unknown }>(jsonBlock);
    const niches = sanitizeTrendingNiches(parsed.niches, 12);

    if (niches.length === 0) {
      throw new Error('Could not parse trending niches from AI response');
    }

    const marketSummary = String(parsed.marketSummary || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);

    const payload = {
      windowDays,
      assetFilter,
      focusTopic,
      analyzedAt: new Date().toISOString(),
      marketSummary,
      niches,
      sources: [] as TrendSourceLink[],
      model: GEMINI_MODEL,
    };

    trendAnalysisCache.set(cacheKey, {
      expiresAtMs: Date.now() + TREND_CACHE_TTL_MS,
      payload,
    });

    // Keep cache bounded
    if (trendAnalysisCache.size > 40) {
      const oldestKey = trendAnalysisCache.keys().next().value;
      if (oldestKey) trendAnalysisCache.delete(oldestKey);
    }

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error('Usage update error:', usageErr);
      }
    }

    res.json({
      ...payload,
      cached: false,
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side 5 Unique Commercial Stock Prompts generator for any selected niche
app.post('/api/ai/niche-prompts', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;

    const body = (req.body || {}) as {
      nicheName?: unknown;
      nicheCategory?: unknown;
      marketSignal?: unknown;
      keywords?: unknown;
      windowDays?: unknown;
      assetType?: unknown;
      previousTitles?: unknown;
      variationNonce?: unknown;
    };

    const nicheName = String(body.nicheName || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (nicheName.length < 3) {
      res.status(400).json({
        code: 'INVALID_NICHE',
        message: 'সঠিক একটি ট্রেন্ডিং নিস নির্বাচন করুন।',
      });
      return;
    }

    const nicheCategory = String(body.nicheCategory || '').trim().slice(0, 50);
    const marketSignal = String(body.marketSignal || '').trim().slice(0, 260);
    const assetType = parseNicheAssetType(body.assetType);
    const windowDays = parseTrendWindow(body.windowDays);
    const keywords = Array.isArray(body.keywords)
      ? body.keywords
          .map((k) => String(k || '').trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];
    const previousTitles = Array.isArray(body.previousTitles)
      ? body.previousTitles
          .map((t) => String(t || '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 15)
      : [];
    const variationNonce = Math.abs(Math.floor(Number(body.variationNonce) || Date.now())) % 99999;

    const mediumGuidance =
      assetType === 'vector'
        ? 'All 5 prompts must describe clean commercial VECTOR/FLAT/ISOMETRIC illustrations with crisp shapes, balanced color palettes, scalable geometry, zero garbled text, and clear copy space options.'
        : assetType === 'video'
          ? 'All 5 prompts must describe smooth, slow, loop-friendly commercial STOCK VIDEO shots including camera movement (slow dolly, gentle pan, aerial glide, macro rack focus), subtle real motion, clean lighting, and buyer copy space.'
          : 'All 5 prompts must describe authentic, high-commercial-value PHOTOGRAPHY scenes with realistic natural lighting, exact camera framing/lens feel, authentic textures, diverse styling, zero AI-plastic look, and buyer copy space.';

    const promptText = [
      `Create EXACTLY 5 completely distinct, ready-to-paste commercial microstock generation prompts for this trending niche (last ${windowDays} days):`,
      `Niche: "${nicheName}"`,
      nicheCategory ? `Category: ${nicheCategory}` : '',
      marketSignal ? `Market trend context: ${marketSignal}` : '',
      keywords.length ? `Target keywords: ${keywords.join(', ')}` : '',
      `Asset medium: ${assetType.toUpperCase()}`,
      mediumGuidance,
      previousTitles.length
        ? `UNIQUENESS: Do NOT repeat or closely resemble any of these previous concepts: ${previousTitles.join(' | ')}`
        : '',
      `Variation seed: ${variationNonce}`,
      `RULES FOR ALL 5 PROMPTS:`,
      `- Each prompt must have a DIFFERENT camera angle/perspective, subject arrangement, lighting mood, color harmony, and commercial use-case so a contributor never gets a "Similar Content" rejection on Adobe Stock or Shutterstock.`,
      `- Strictly ZERO trademarked brand names, logos, celebrity names, copyrighted characters, watermarks, or gibberish text inside the scene.`,
      `- Include concrete subject, environment, lighting, composition/copy space, and quality cues suitable for Google Flow / Adobe Firefly / Imagen / Veo.`,
      `- Keep each prompt 28-48 crisp English words.`,
      `- "title": short English concept label (3-5 words).`,
      `- "styleNote": brief framing/lighting note.`,
      `- "aspectRatio": one of "16:9", "3:2", "4:3", "1:1", "4:5", "9:16".`,
    ]
      .filter(Boolean)
      .join('\n');

    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () =>
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: promptText,
          store: false,
          generation_config: { temperature: 0.85, thinking_level: 'minimal' },
          system_instruction:
            'Output 5 distinct, brand-safe commercial microstock prompts as valid JSON.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              prompts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    prompt: { type: 'string' },
                    styleNote: { type: 'string' },
                    aspectRatio: { type: 'string' },
                    assetType: { type: 'string' },
                  },
                  required: ['title', 'prompt', 'styleNote', 'aspectRatio'],
                },
              },
            },
            required: ['prompts'],
          },
        },
      }),
      { timeoutMs: 16_000, maxAttempts: 2 }
    );

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) throw new Error('Empty niche prompts response from AI model');
    const parsed = parseJsonSafe<{ prompts?: unknown }>(rawText);
    const prompts = sanitizeNichePrompts(parsed.prompts, assetType, 5);
    if (prompts.length === 0) {
      throw new Error('Could not generate valid prompts for this niche');
    }

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      totalJobsCompleted: number;
    } | null = null;

    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error('Usage update error:', usageErr);
      }
    }

    res.json({
      nicheName,
      assetType,
      prompts,
      model: GEMINI_MODEL,
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: DAILY_FREE_LIMIT,
            unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey,
          }
        : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

app.post('/api/admin/invalidate-pro-cache', requireAuth, (req: AuthedRequest, res: Response) => {
  if (!req.authUser || !isAdminUser(req.authUser)) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'Admin access required.' });
    return;
  }
  const uid = (req.body as { uid?: unknown } | undefined)?.uid;
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{4,128}$/.test(uid)) {
    res.status(400).json({ code: 'INVALID_UID', message: 'Valid user uid is required.' });
    return;
  }
  activeProCache.delete(uid);
  res.json({ ok: true });
});

const DEFAULT_APIFY_ACTOR_ID = 'apimy~adobe-stock-scraper';

function extractApifyToken(req: Request): string {
  const headerVal = req.headers['x-apify-token'];
  const fromHeader = typeof headerVal === 'string' ? headerVal.trim() : '';
  if (fromHeader) return fromHeader;
  return process.env.APIFY_API_TOKEN?.trim() || '';
}

function sanitizeActorId(raw: unknown): string {
  const candidate = typeof raw === 'string' ? raw.trim().replace('/', '~') : '';
  if (candidate && /^[a-zA-Z0-9._~-]{3,120}$/.test(candidate)) {
    return candidate;
  }
  return DEFAULT_APIFY_ACTOR_ID;
}

app.post('/api/adobe-tracker/apify-status', requireAuth, async (req: AuthedRequest, res: Response) => {
  const token = extractApifyToken(req);
  if (!token) {
    res.json({ ok: true, configured: false, usingServerKey: false });
    return;
  }

  const headerProvided = typeof req.headers['x-apify-token'] === 'string' && req.headers['x-apify-token'].trim().length > 0;
  try {
    const authHeaders = { Authorization: `Bearer ${token}` };
    const [meRes, limitsRes] = await Promise.all([
      fetch('https://api.apify.com/v2/users/me', { headers: authHeaders }),
      fetch('https://api.apify.com/v2/users/me/limits', { headers: authHeaders }),
    ]);

    if (meRes.status === 401 || meRes.status === 403) {
      res.status(401).json({
        ok: false,
        configured: false,
        message: 'Apify API Token টি সঠিক নয় বা মেয়াদ শেষ হয়েছে।',
      });
      return;
    }

    const meJson = (await meRes.json().catch(() => ({}))) as {
      data?: { username?: string; plan?: { id?: string; name?: string } };
    };
    const limitsJson = (await limitsRes.json().catch(() => ({}))) as {
      data?: {
        limits?: { maxMonthlyUsageUsd?: number };
        current?: { monthlyUsageUsd?: number };
      };
    };

    const maxUsd = Number(limitsJson.data?.limits?.maxMonthlyUsageUsd ?? 0);
    const usedUsd = Number(limitsJson.data?.current?.monthlyUsageUsd ?? 0);
    const remainingUsd = Number.isFinite(maxUsd - usedUsd) ? Math.max(0, maxUsd - usedUsd) : null;

    res.json({
      ok: true,
      configured: true,
      usingServerKey: !headerProvided,
      username: meJson.data?.username || '',
      planName: meJson.data?.plan?.name || meJson.data?.plan?.id || 'Apify',
      maxMonthlyUsageUsd: Number.isFinite(maxUsd) ? maxUsd : null,
      usedUsd: Number.isFinite(usedUsd) ? usedUsd : null,
      remainingUsd,
    });
  } catch {
    res.status(502).json({
      ok: false,
      configured: true,
      message: 'Apify সার্ভারে সংযোগ করা যায়নি। একটু পর আবার চেষ্টা করুন।',
    });
  }
});

app.post('/api/adobe-tracker/search', requireAuth, async (req: AuthedRequest, res: Response) => {
  const token = extractApifyToken(req);
  if (!token) {
    res.status(400).json({
      code: 'APIFY_TOKEN_REQUIRED',
      message:
        'লাইভ ডাউনলোড সংখ্যা দেখতে উপরে "Apify API" বাটনে ক্লিক করে আপনার Apify API Token যুক্ত করুন।',
    });
    return;
  }

  const body = (req.body || {}) as {
    query?: unknown;
    mode?: unknown;
    sortBy?: unknown;
    contentType?: unknown;
    aiFilter?: unknown;
    limit?: unknown;
    actorId?: unknown;
  };

  const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
  const mode: TrackerSearchMode =
    body.mode === 'creator' || body.mode === 'asset' || body.mode === 'url' || body.mode === 'keyword'
      ? body.mode
      : 'auto';

  const limitNum = Math.max(1, Math.min(100, Math.floor(Number(body.limit) || 20)));
  const parsed = parseAdobeTrackerQuery(rawQuery, mode, { preferCreator: limitNum > 1 });
  if (!parsed) {
    res.status(400).json({
      code: 'INVALID_QUERY',
      message: 'সঠিক Contributor ID (যেমন 213371976 বা creator:213371976), Asset ID, Adobe URL বা Keyword দিন।',
    });
    return;
  }

  const sortBy: TrackerSortBy =
    body.sortBy === 'most_recent' || body.sortBy === 'popularity' || body.sortBy === 'relevance'
      ? body.sortBy
      : 'most_downloaded';

  const contentType: TrackerContentType =
    body.contentType === 'photo' ||
    body.contentType === 'vector' ||
    body.contentType === 'illustration' ||
    body.contentType === 'video' ||
    body.contentType === 'template'
      ? body.contentType
      : 'all';

  const aiFilter: TrackerAiFilter =
    body.aiFilter === 'exclude' || body.aiFilter === 'only' ? body.aiFilter : 'all';

  const actorId = sanitizeActorId(body.actorId);

  const actorInput = buildApifyActorInput({
    actorId,
    parsed,
    sortBy,
    contentType,
    aiFilter,
    limit: limitNum,
  });

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 95_000);

  try {
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?timeout=90&memory=512`;
    const apifyRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(actorInput),
      signal: controller.signal,
    });

    if (apifyRes.status === 401 || apifyRes.status === 403) {
      res.status(401).json({
        code: 'APIFY_UNAUTHORIZED',
        message: 'আপনার Apify API Token টি সঠিক নয় বা এই Actor চালানোর অনুমতি নেই।',
      });
      return;
    }

    if (apifyRes.status === 402) {
      res.status(402).json({
        code: 'APIFY_INSUFFICIENT_CREDIT',
        message: 'আপনার Apify অ্যাকাউন্টে পর্যাপ্ত ক্রেডিট নেই। ক্রেডিট রিচার্জ করে আবার চেষ্টা করুন।',
      });
      return;
    }

    if (!apifyRes.ok) {
      const errText = await apifyRes.text().catch(() => '');
      let detail = errText.slice(0, 180);
      try {
        const parsedErr = JSON.parse(errText) as { error?: { message?: string }; message?: string };
        detail = parsedErr.error?.message || parsedErr.message || detail;
      } catch {
        // leave plain text snippet
      }
      res.status(502).json({
        code: 'APIFY_ERROR',
        message: `Apify থেকে ডাটা আনা যায়নি (HTTP ${apifyRes.status}): ${detail}`.trim(),
      });
      return;
    }

    const rawItems = await apifyRes.json();
    const list = Array.isArray(rawItems) ? rawItems : [];
    const validated = filterAndValidateLiveAssets(list, {
      parsed,
      sortBy,
      contentType,
      aiFilter,
      limit: limitNum,
    });

    if (
      parsed.kind === 'creator' &&
      parsed.creatorId &&
      validated.rawCount > 0 &&
      validated.creatorMismatchCount > 0 &&
      validated.assets.length === 0
    ) {
      res.status(502).json({
        code: 'CREATOR_MISMATCH',
        message: `নির্বাচিত Apify Actor (${actorId}) Creator ID ${parsed.creatorId}-এর পরিবর্তে অন্য Creator-এর ইমেজ পাঠিয়েছে। Apify API সেটিংস থেকে অন্য Actor (যেমন clearpath~adobe-stock-scraper) বাছুন অথবা সরাসরি Adobe contributor URL দিন।`,
      });
      return;
    }

    const sorted = validated.assets;

    let totalDownloads = 0;
    let downloadsAvailableCount = 0;
    let totalViews = 0;
    let aiCount = 0;
    let humanCount = 0;
    let topDownloads = 0;

    for (const a of sorted) {
      if (typeof a.downloads === 'number') {
        totalDownloads += a.downloads;
        downloadsAvailableCount += 1;
        if (a.downloads > topDownloads) topDownloads = a.downloads;
      }
      if (typeof a.views === 'number') totalViews += a.views;
      if (a.isAi === true) aiCount += 1;
      else if (a.isAi === false) humanCount += 1;
    }

    res.json({
      ok: true,
      query: parsed,
      actorId,
      assets: sorted,
      summary: {
        totalAssets: sorted.length,
        downloadsAvailableCount,
        totalDownloads,
        totalViews,
        avgDownloads:
          downloadsAvailableCount > 0
            ? Math.round((totalDownloads / downloadsAvailableCount) * 10) / 10
            : 0,
        topDownloads,
        aiCount,
        humanCount,
      },
      meta: {
        requestedLimit: parsed.kind === 'asset' ? 1 : limitNum,
        rawCount: validated.rawCount,
        dedupedCount: validated.dedupedCount,
        creatorMismatchCount: validated.creatorMismatchCount,
        filteredOutCount: validated.filteredOutCount,
        downloadsMissingCount: validated.downloadsMissingCount,
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      res.status(504).json({
        code: 'TIMEOUT',
        message: 'সার্চ টাইমআউট হয়েছে। "Files to load" কমিয়ে (যেমন 10 বা 20) আবার চেষ্টা করুন।',
      });
      return;
    }
    res.status(502).json({
      code: 'NETWORK_ERROR',
      message: 'Apify সার্ভারে সংযোগ করতে সমস্যা হয়েছে। ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
    });
  } finally {
    clearTimeout(timeoutHandle);
  }
});

const ALLOWED_ADOBE_IMAGE_HOST_SUFFIXES = ['ftcdn.net', 'stock.adobe.com', 'adobestock.com', 'adobe.com'];

function isAllowedAdobeImageUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_ADOBE_IMAGE_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
    return ok ? parsed : null;
  } catch {
    return null;
  }
}

app.get('/api/adobe-tracker/image-download', requireAuth, async (req: AuthedRequest, res: Response) => {
  const rawUrl = String(req.query.url || '').trim();
  const safeId = String(req.query.id || 'asset').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'asset';
  const targetUrl = isAllowedAdobeImageUrl(rawUrl);
  if (!targetUrl) {
    res.status(400).json({ code: 'INVALID_IMAGE_URL', message: 'অনুমোদিত Adobe Stock ইমেজ URL নয়।' });
    return;
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 15_000);
  try {
    const imgRes = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RoyMetadataPro/1.0)',
        Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8',
      },
    });
    if (!imgRes.ok) {
      res.status(502).json({
        code: 'UPSTREAM_IMAGE_ERROR',
        message: `ইমেজ ডাউনলোড করা যায়নি (HTTP ${imgRes.status})।`,
      });
      return;
    }
    const contentType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      res.status(400).json({ code: 'NOT_AN_IMAGE', message: 'URL-টি বৈধ ইমেজ ফাইল নয়।' });
      return;
    }
    const contentLength = Number(imgRes.headers.get('content-length') || 0);
    if (contentLength > 15 * 1024 * 1024) {
      res.status(413).json({ code: 'IMAGE_TOO_LARGE', message: 'ইমেজ ফাইলটি অনেক বড় (সর্বোচ্চ ১৫ MB)।' });
      return;
    }

    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 15 * 1024 * 1024) {
      res.status(413).json({ code: 'IMAGE_TOO_LARGE', message: 'ইমেজ ফাইলটি অনেক বড় (সর্বোচ্চ ১৫ MB)।' });
      return;
    }

    const ext = contentType.includes('png')
      ? 'png'
      : contentType.includes('webp')
        ? 'webp'
        : contentType.includes('gif')
          ? 'gif'
          : 'jpg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="adobe-stock-${safeId}.${ext}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      res.status(504).json({ code: 'TIMEOUT', message: 'ইমেজ ডাউনলোড টাইমআউট হয়েছে।' });
      return;
    }
    res.status(502).json({ code: 'IMAGE_DOWNLOAD_FAILED', message: 'ইমেজ ডাউনলোড করা যায়নি।' });
  } finally {
    clearTimeout(timeoutHandle);
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client unconditionally in dev middleware mode and
    // attempts to open a WebSocket to port 24678 even with hmr: false / ws: false.
    // Replace only the WebSocket transport with a silent no-op transport so no
    // socket opens and plugins calling import.meta.hot.send() don't throw.
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest(req.originalUrl);
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Roy Metadata Pro server listening on http://localhost:${PORT} (model: ${GEMINI_MODEL})`);
  });
}

export { app };
export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
