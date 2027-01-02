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
  detectArchetypeFromText,
  enrichMotionSceneFromPrompt,
  hasExplicitPromptArchetype,
  LUXURY_COMMERCIAL_PALETTES,
  paletteFamilyKey,
  pickLuxuryCommercialPalette,
  sanitizeMotionScene,
  type CopySpaceSide,
  type MotionArchetype,
  type MotionHeroSubject,
  type MotionStyle,
} from './src/utils/motionEngine.ts';
import {
  diversifyMotionScene,
  paletteSimilarity,
} from './src/utils/stockUniqueness.ts';
import {
  ALL_MOTION_ART_STYLES,
  ALL_VECTOR_CAMERA_MODES,
  diversifyVectorScene,
  getVectorSceneSignature,
  isValidVectorScene,
  MOTION_ART_STYLES,
  type MotionArtStyle,
  normalizeMotionArtStyle,
  sanitizeVectorScene,
  scoreVectorSceneSimilarity,
  type VectorCameraMode,
  type VectorSceneSignature,
} from './src/utils/vectorSceneRenderer.ts';
import {
  promptHasSemanticColorOrMood,
  summarizeRecentSceneBlueprints,
  validateVectorSceneQualityAndFidelity,
} from './src/utils/motionQualityGate.ts';
import {
  ALL_MOTION_STYLE_MODE_IDS,
  buildDiversificationBlueprint,
  buildDiversificationDirectiveLines,
  buildUniqueProceduralVectorScene,
  computePromptHash,
  evaluateAntiSimilarityGate,
  generateMotionRequestId,
  MOTION_VECTOR_SPECS,
  type DiversificationBlueprint,
  type DiversificationSignatureRecord,
  type MotionDiversificationMeta,
  type MotionStyleModeId,
  type MotionVectorId,
} from './src/utils/motionDiversifier.ts';
import {
  auditVectorSceneAgainstPromptSpec,
  buildPromptIntegritySummary,
  buildStrictPromptAdherenceLines,
  enforcePromptLocksOnVectorScene,
  extractPromptIntegritySpec,
  verifyPromptIntegrity,
  type PromptIntegritySummary,
} from './src/utils/promptIntegrity.ts';
import { ensureCopyrightSafePrompt } from './src/utils/promptSafety.ts';
import {
  isMeaninglessFilename,
  sanitizeAndRankKeywords,
  sanitizeStockDescription,
  sanitizeStockTitle,
} from './src/utils/metadataQuality.ts';
import {
  buildUniquePromptDirectives,
  extractGroundedSources,
  extractJsonBlockFromText,
  getWindowEndDateIso,
  parseNicheAssetType,
  parseTrendAssetFilter,
  parseTrendWindow,
  sanitizeNichePrompts,
  sanitizeTrendingNiches,
  type TrendSourceLink,
  type TrendingNicheItem,
} from './src/utils/trendingNiches.ts';
import {
  buildLocalNichePrompts,
  buildLocalTrendingNiches,
} from './src/utils/localFallback.ts';
import {
  DEFAULT_FREE_QUOTA_SETTINGS,
  normalizeFreeQuotaSettings,
  type FreeQuotaSettingsShape,
} from './src/utils/quotaSettings.ts';
import {
  buildDailyLimitExhaustedMessage,
  evaluateDailyQuotaAllowance,
  evaluateMonthlyVideoAllowance,
  getLiveDailyScopeLimit,
  isFeatureEnabledForKind,
  resolvePlanEntitlements,
} from './src/utils/quotaTracking.ts';
import { detectExpiredPlansToDowngrade } from './src/utils/proExpiry.ts';
import {
  ACTIVITY_TOOL_FIELD_MAP_SHARED,
  buildActivityFieldsAndTransforms,
  buildDailyQuotaCommitWrite,
  buildLegacyProfileRepairWrite,
  buildVideoQuotaCommitWrite,
  diagnoseUserDocForRules,
  expandCommitWrites,
  extractSafeFirestoreCommitError,
  readFirestoreNonNegInt,
  type FirestoreRawValue,
  type FirestoreWritePayload,
} from './src/utils/quotaCommit.ts';
import {
  createQuotaChallengeToken,
  deriveQuotaSealSecret,
  sealQuotaPayload,
  unsealQuotaPayload,
  verifyFirestoreQuotaIncrement,
  verifyQuotaChallengeToken,
  type LiveFirestoreUserSnapshot,
  type QuotaBaselineSnapshot,
} from './src/utils/quotaSeal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'royutpol3@gmail.com';
const FREE_DAILY_METADATA_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeDailyMetadataLimit;
const FREE_DAILY_PROMPT_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeDailyPromptLimit;
const FREE_DAILY_TRACKER_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrackerLimit;
const FREE_DAILY_TRENDS_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeDailyTrendsLimit;
const FREE_DAILY_CHECKER_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeDailyCheckerLimit;
const DAILY_FREE_LIMIT = FREE_DAILY_METADATA_LIMIT;
const MONTHLY_FREE_VIDEO_LIMIT = DEFAULT_FREE_QUOTA_SETTINGS.freeMonthlyVideoLimit;

type DailyQuotaScope = 'metadata' | 'prompt' | 'tracker' | 'trends' | 'checker';
type QuotaKind = DailyQuotaScope | 'video';

const DAILY_SCOPE_CONFIG: Record<
  DailyQuotaScope,
  {
    field:
      | 'dailyMetadataCount'
      | 'dailyPromptCount'
      | 'dailyTrackerCount'
      | 'dailyTrendsCount'
      | 'dailyCheckerCount';
    limit: number;
    labelBn: string;
  }
> = {
  metadata: {
    field: 'dailyMetadataCount',
    limit: FREE_DAILY_METADATA_LIMIT,
    labelBn: 'মেটাডেটা ও CSV',
  },
  prompt: {
    field: 'dailyPromptCount',
    limit: FREE_DAILY_PROMPT_LIMIT,
    labelBn: 'ইমেজ টু প্রম্পট',
  },
  tracker: {
    field: 'dailyTrackerCount',
    limit: FREE_DAILY_TRACKER_LIMIT,
    labelBn: 'Stock Tracker',
  },
  trends: {
    field: 'dailyTrendsCount',
    limit: FREE_DAILY_TRENDS_LIMIT,
    labelBn: 'ট্রেন্ডিং নিস সিলেকশন',
  },
  checker: {
    field: 'dailyCheckerCount',
    limit: FREE_DAILY_CHECKER_LIMIT,
    labelBn: 'রিজেকশন চেকার',
  },
};
// gemini-3.5-flash-lite runs with no thinking by default (~0.7s latency, far higher free-tier quota than gemini-helium)
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_SEARCH_MODEL = 'gemini-3.5-flash-lite';
const TREND_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const TREND_FALLBACK_CACHE_TTL_MS = 10 * 60 * 1000;
const recentGlobalNicheConcepts = new Map<string, string[]>();
const MAX_TRACKED_NICHES = 80;
const MAX_TITLES_PER_NICHE = 40;

interface GlobalMotionSignature {
  uid: string;
  archetype: MotionArchetype;
  layoutVariant: number;
  palette: string[];
  paletteKey: string;
  copySpaceSide: CopySpaceSide;
  backgroundAngleDeg: number;
  title: string;
  vectorSig?: VectorSceneSignature;
  createdAt: number;
}

const recentGlobalMotionSignatures: GlobalMotionSignature[] = [];
const MAX_GLOBAL_MOTION_SIGNATURES = 140;

const recentGlobalDiversificationRecords: DiversificationSignatureRecord[] = [];
const recentPerPromptDiversificationMap = new Map<string, DiversificationSignatureRecord[]>();
const MAX_GLOBAL_DIV_RECORDS = 160;
const MAX_PROMPT_KEYS = 250;
const MAX_RECORDS_PER_PROMPT = 24;

function recordDiversificationLedger(sig: DiversificationSignatureRecord): void {
  recentGlobalDiversificationRecords.unshift(sig);
  if (recentGlobalDiversificationRecords.length > MAX_GLOBAL_DIV_RECORDS) {
    recentGlobalDiversificationRecords.length = MAX_GLOBAL_DIV_RECORDS;
  }
  const existing = recentPerPromptDiversificationMap.get(sig.prompt_hash) ?? [];
  existing.unshift(sig);
  if (existing.length > MAX_RECORDS_PER_PROMPT) {
    existing.length = MAX_RECORDS_PER_PROMPT;
  }
  // Re-insert so Map maintains LRU insertion order
  recentPerPromptDiversificationMap.delete(sig.prompt_hash);
  recentPerPromptDiversificationMap.set(sig.prompt_hash, existing);
  if (recentPerPromptDiversificationMap.size > MAX_PROMPT_KEYS) {
    const oldestKey = recentPerPromptDiversificationMap.keys().next().value;
    if (oldestKey) recentPerPromptDiversificationMap.delete(oldestKey);
  }
}

function recordGlobalMotionSignature(sig: GlobalMotionSignature): void {
  recentGlobalMotionSignatures.unshift(sig);
  if (recentGlobalMotionSignatures.length > MAX_GLOBAL_MOTION_SIGNATURES) {
    recentGlobalMotionSignatures.length = MAX_GLOBAL_MOTION_SIGNATURES;
  }
}

function scoreMotionSceneAgainstGlobal(
  candidate: {
    archetype: MotionArchetype;
    layoutVariant?: number;
    palette: string[];
    copySpaceSide?: CopySpaceSide;
    backgroundAngleDeg?: number;
    title?: string;
  },
  history: GlobalMotionSignature[]
): number {
  let worst = 0;
  const candTitle = (candidate.title || '').trim().toLowerCase();
  for (const prev of history) {
    const colSim = paletteSimilarity(candidate.palette, prev.palette);
    const sameArch = prev.archetype === candidate.archetype;
    const sameVariant =
      typeof candidate.layoutVariant === 'number' &&
      prev.layoutVariant % 8 === candidate.layoutVariant % 8;
    const sameCopy = prev.copySpaceSide === (candidate.copySpaceSide || 'none');
    const angleDiffRaw = Math.abs((candidate.backgroundAngleDeg ?? 0) - prev.backgroundAngleDeg) % 360;
    const angleDiff = Math.min(angleDiffRaw, 360 - angleDiffRaw);
    const closeAngle = angleDiff < 28 ? 1 - angleDiff / 28 : 0;
    const titleSame = candTitle && prev.title.toLowerCase() === candTitle ? 1 : 0;

    const score = Math.round(
      Math.min(
        100,
        (colSim * 0.42 +
          (sameArch ? 0.24 : 0) +
          (sameArch && sameVariant ? 0.16 : 0) +
          (sameArch && sameCopy ? 0.06 : 0) +
          closeAngle * 0.08 +
          titleSame * 0.04) *
          100
      )
    );
    if (score > worst) worst = score;
  }
  return worst;
}

function recordGlobalNicheConcepts(key: string, titles: string[]): void {
  const existing = recentGlobalNicheConcepts.get(key) ?? [];
  const merged = Array.from(
    new Set([...existing, ...titles.map((t) => t.trim()).filter(Boolean)])
  ).slice(-MAX_TITLES_PER_NICHE);
  recentGlobalNicheConcepts.set(key, merged);
  if (recentGlobalNicheConcepts.size > MAX_TRACKED_NICHES) {
    const oldest = recentGlobalNicheConcepts.keys().next().value;
    if (oldest) recentGlobalNicheConcepts.delete(oldest);
  }
}
const trendAnalysisCache = new Map<
  string,
  {
    expiresAtMs: number;
    payload: {
      windowDays: 30 | 60;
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

function computeCanonicalTrendSeed(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647;
}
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

let roundRobinKeySlot = 0;

type GeminiFailureReason =
  | 'INVALID_KEY'
  | 'DAILY_QUOTA'
  | 'RATE_LIMIT'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT'
  | 'SERVER_ERROR'
  | 'OTHER';

interface KeyCooldownEntry {
  expiresAtMs: number;
  reason: GeminiFailureReason;
}

// Ephemeral in-memory cooldown keyed strictly by a non-reversible SHA-256 prefix (never stores raw keys).
const KEY_COOLDOWN_MAX_ENTRIES = 500;
const keyCooldownByHash = new Map<string, KeyCooldownEntry>();

function hashApiKeyForCooldown(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

function pruneKeyCooldowns(now: number): void {
  for (const [hash, entry] of keyCooldownByHash) {
    if (entry.expiresAtMs <= now) {
      keyCooldownByHash.delete(hash);
    }
  }
  while (keyCooldownByHash.size > KEY_COOLDOWN_MAX_ENTRIES) {
    const oldestKey = keyCooldownByHash.keys().next().value;
    if (!oldestKey) break;
    keyCooldownByHash.delete(oldestKey);
  }
}

function getKeyCooldownRemainingMs(key: string, now = Date.now()): number {
  const hash = hashApiKeyForCooldown(key);
  const entry = keyCooldownByHash.get(hash);
  if (!entry) return 0;
  if (entry.expiresAtMs <= now) {
    keyCooldownByHash.delete(hash);
    return 0;
  }
  return entry.expiresAtMs - now;
}

function markKeyCooldown(key: string, reason: GeminiFailureReason, cooldownMs: number): void {
  if (cooldownMs <= 0) return;
  const now = Date.now();
  if (keyCooldownByHash.size >= KEY_COOLDOWN_MAX_ENTRIES) {
    pruneKeyCooldowns(now);
  }
  keyCooldownByHash.set(hashApiKeyForCooldown(key), {
    expiresAtMs: now + cooldownMs,
    reason,
  });
}

function clearKeyCooldown(key: string): void {
  keyCooldownByHash.delete(hashApiKeyForCooldown(key));
}

function readValidatedKeyHeader(raw: string | string[] | undefined): string | null {
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== 'string') return null;
  const trimmed = key.trim();
  if (trimmed.length < 20 || trimmed.length > 200) return null;
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}

function readUserApiKey(req: Request): string | null {
  return (
    readValidatedKeyHeader(req.headers['x-user-gemini-key']) ||
    readValidatedKeyHeader(req.headers['x-user-gemini-key-backup'])
  );
}

function readUserApiKeys(req: Request): Array<string | null> {
  const primary = readValidatedKeyHeader(req.headers['x-user-gemini-key']);
  const backup = readValidatedKeyHeader(req.headers['x-user-gemini-key-backup']);
  const list: string[] = [];
  if (primary) list.push(primary);
  if (backup && backup !== primary) list.push(backup);
  if (list.length === 0) return [null];
  if (list.length === 2) {
    const now = Date.now();
    const firstCooldown = getKeyCooldownRemainingMs(list[0], now);
    const secondCooldown = getKeyCooldownRemainingMs(list[1], now);

    // Always prefer the healthy key first when the other key is in cooldown
    if (firstCooldown > 0 && secondCooldown === 0) {
      return [list[1], list[0]];
    }
    if (secondCooldown > 0 && firstCooldown === 0) {
      return [list[0], list[1]];
    }
    // If both are cooling down, try the one closest to recovery first
    if (firstCooldown > 0 && secondCooldown > 0) {
      return firstCooldown <= secondCooldown ? [list[0], list[1]] : [list[1], list[0]];
    }
    // Both keys are healthy: active-active round-robin load balancing
    const startIdx = roundRobinKeySlot % 2;
    roundRobinKeySlot = (roundRobinKeySlot + 1) % 1_000_000;
    return startIdx === 0 ? [list[0], list[1]] : [list[1], list[0]];
  }
  return list;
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

// Short TTL cache for active Metadata Pro & Video Pro users; invalidated immediately by admin actions.
// Free users and ALL Video limit checks always read live so quotas and revocations stay strictly enforced.
const PRO_CACHE_TTL_MS = 5_000;
const activeProCache = new Map<string, { expiresAtMs: number; state: FirestoreUserState }>();
// Tracks concurrent in-flight free requests per (uid, quotaKind) to stop multi-tab burst bypasses before spending AI tokens.
const inFlightFreeRequests = new Map<string, number>();
// Per-UID async mutex serializing Firestore commits so parallel requests never race on midnight/activity rollovers.
const userCommitQueues = new Map<string, Promise<void>>();

async function withUserCommitLock<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const previous = userCommitQueues.get(uid) ?? Promise.resolve();
  let releaseNext!: () => void;
  const currentLock = new Promise<void>((resolve) => {
    releaseNext = resolve;
  });
  const chained = previous.then(
    () => currentLock,
    () => currentLock
  );
  userCommitQueues.set(uid, chained);
  await previous.catch(() => {});
  try {
    return await task();
  } finally {
    releaseNext();
    if (userCommitQueues.get(uid) === chained) {
      userCommitQueues.delete(uid);
    }
  }
}

function touchActiveProCache(
  uid: string,
  updates: Partial<
    Pick<
      FirestoreUserState,
      | 'activityDate'
      | 'totalJobsCompleted'
      | 'dailyUsageDate'
      | 'dailyUsageCount'
      | 'activityCounts'
      | 'updateTime'
    >
  >
): void {
  const hit = activeProCache.get(uid);
  if (!hit) return;
  hit.state = {
    ...hit.state,
    ...updates,
  };
}

function reserveInFlightFreeSlot(res: Response, uid: string, quotaKind: QuotaKind): void {
  const key = `${uid}:${quotaKind}`;
  inFlightFreeRequests.set(key, (inFlightFreeRequests.get(key) ?? 0) + 1);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const next = (inFlightFreeRequests.get(key) ?? 1) - 1;
    if (next <= 0) {
      inFlightFreeRequests.delete(key);
    } else {
      inFlightFreeRequests.set(key, next);
    }
  };
  res.once('finish', release);
  res.once('close', release);
}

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
  dailyMetadataCount: number;
  dailyPromptCount: number;
  dailyTrackerCount: number;
  dailyTrendsCount: number;
  dailyCheckerCount: number;
  lastUsageResetAtMs: number;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  lastVideoResetAtMs: number;
  totalJobsCompleted: number;
  activityDate: string;
  activityCounts?: Partial<Record<ActivityToolKey, number>>;
  updateTime?: string;
}

type ActivityToolKey =
  | 'metadata'
  | 'prompt'
  | 'seo'
  | 'tracker'
  | 'motion'
  | 'upscale'
  | 'trends'
  | 'calendar'
  | 'checker';

const ACTIVITY_TOOL_FIELD_MAP: Record<ActivityToolKey, string> = {
  metadata: 'activityMetadataToday',
  prompt: 'activityPromptToday',
  seo: 'activitySeoToday',
  tracker: 'activityTrackerToday',
  motion: 'activityMotionToday',
  upscale: 'activityUpscaleToday',
  trends: 'activityTrendsToday',
  calendar: 'activityCalendarToday',
  checker: 'activityCheckerToday',
};

function buildActivityWriteParts(
  currentActivityDate: string,
  todayDhaka: string,
  tool: ActivityToolKey,
  delta = 1
): {
  fields: Record<string, FirestoreValue>;
  fieldPaths: string[];
  transforms: Array<Record<string, unknown>>;
} {
  const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
  const activeField = ACTIVITY_TOOL_FIELD_MAP[tool];
  if (currentActivityDate === todayDhaka) {
    return {
      fields: {
        activityDate: { stringValue: todayDhaka },
        lastToolUsed: { stringValue: tool },
      },
      fieldPaths: ['activityDate', 'lastToolUsed'],
      transforms: [
        { fieldPath: activeField, increment: { integerValue: String(safeDelta) } },
        { fieldPath: 'lastToolUsedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    };
  }

  const fields: Record<string, FirestoreValue> = {
    activityDate: { stringValue: todayDhaka },
    lastToolUsed: { stringValue: tool },
  };
  const fieldPaths = ['activityDate', 'lastToolUsed'];
  for (const fieldName of Object.values(ACTIVITY_TOOL_FIELD_MAP)) {
    fields[fieldName] = { integerValue: fieldName === activeField ? String(safeDelta) : '0' };
    fieldPaths.push(fieldName);
  }
  return {
    fields,
    fieldPaths,
    transforms: [{ fieldPath: 'lastToolUsedAt', setToServerValue: 'REQUEST_TIME' }],
  };
}

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
const QUOTA_SEAL_SECRET_KEY = deriveQuotaSealSecret({
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
});
const QUOTA_SETTINGS_CACHE_TTL_MS = 5_000;
let freeQuotaSettingsCache: { expiresAtMs: number; value: FreeQuotaSettingsShape } | null = null;

function readFirestoreNum(val?: FirestoreValue): number | undefined {
  if (!val) return undefined;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return Number(val.doubleValue);
  return undefined;
}

async function fetchFreeQuotaSettingsServer(): Promise<FreeQuotaSettingsShape> {
  const now = Date.now();
  if (freeQuotaSettingsCache && freeQuotaSettingsCache.expiresAtMs > now) {
    return freeQuotaSettingsCache.value;
  }
  try {
    const res = await fetch(`${FIRESTORE_BASE}/settings/quotas`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) {
      freeQuotaSettingsCache = {
        expiresAtMs: now + QUOTA_SETTINGS_CACHE_TTL_MS,
        value: DEFAULT_FREE_QUOTA_SETTINGS,
      };
      return DEFAULT_FREE_QUOTA_SETTINGS;
    }
    if (!res.ok) {
      return freeQuotaSettingsCache?.value ?? DEFAULT_FREE_QUOTA_SETTINGS;
    }
    const doc = (await res.json()) as FirestoreDocResponse;
    const f = doc.fields ?? {};
    const parsed = normalizeFreeQuotaSettings(
      {
        freeDailyMetadataLimit: readFirestoreNum(f.freeDailyMetadataLimit),
        freeDailyPromptLimit: readFirestoreNum(f.freeDailyPromptLimit),
        freeDailyTrackerLimit: readFirestoreNum(f.freeDailyTrackerLimit),
        freeDailyTrendsLimit: readFirestoreNum(f.freeDailyTrendsLimit),
        freeDailyCheckerLimit: readFirestoreNum(f.freeDailyCheckerLimit),
        freeMonthlyVideoLimit: readFirestoreNum(f.freeMonthlyVideoLimit),
        featureMetadataEnabled: f.featureMetadataEnabled?.booleanValue,
        featureSeoEnabled: f.featureSeoEnabled?.booleanValue,
        featureTrackerEnabled: f.featureTrackerEnabled?.booleanValue,
        featureMotionEnabled: f.featureMotionEnabled?.booleanValue,
        featureUpscaleEnabled: f.featureUpscaleEnabled?.booleanValue,
        featureTrendsEnabled: f.featureTrendsEnabled?.booleanValue,
        featureCalendarEnabled: f.featureCalendarEnabled?.booleanValue,
        featureCheckerEnabled: f.featureCheckerEnabled?.booleanValue,
        allowOwnKeyBypassLimits: f.allowOwnKeyBypassLimits?.booleanValue,
      },
      DEFAULT_FREE_QUOTA_SETTINGS
    );
    freeQuotaSettingsCache = {
      expiresAtMs: now + QUOTA_SETTINGS_CACHE_TTL_MS,
      value: parsed,
    };
    return parsed;
  } catch {
    return freeQuotaSettingsCache?.value ?? DEFAULT_FREE_QUOTA_SETTINGS;
  }
}

function getLiveScopeLimit(limits: FreeQuotaSettingsShape, scope: DailyQuotaScope): number {
  return getLiveDailyScopeLimit(limits, scope);
}

function isFeatureEnabledForQuotaKind(
  limits: FreeQuotaSettingsShape,
  quotaKind: QuotaKind
): boolean {
  return isFeatureEnabledForKind(limits, quotaKind);
}

function getFeatureLabelBn(quotaKind: QuotaKind): string {
  switch (quotaKind) {
    case 'metadata':
    case 'prompt':
      return 'মেটাডেটা ও প্রম্পট';
    case 'tracker':
      return 'Stock Tracker';
    case 'video':
      return 'মোশন ভিডিও স্টুডিও';
    case 'trends':
      return 'ট্রেন্ডিং নিস';
    case 'checker':
      return 'রিজেকশন চেকার';
  }
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
}

interface FirestoreDocResponse {
  name?: string;
  updateTime?: string;
  fields?: Record<string, FirestoreValue>;
}

interface FirestoreCommitResponse {
  writeResults?: Array<{
    transformResults?: Array<{ integerValue?: string }>;
  }>;
}

function parseFirestoreUser(doc: FirestoreDocResponse, fallbackUid?: string): FirestoreUserState {
  const f = doc.fields ?? {};
  const proRaw = f.proExpiresAt?.timestampValue;
  const videoProRaw = f.videoExpiresAt?.timestampValue;
  const resetRaw = f.lastUsageResetAt?.timestampValue;
  const videoResetRaw = f.lastVideoResetAt?.timestampValue;
  const activityCounts: Partial<Record<ActivityToolKey, number>> = {};
  for (const [toolKey, fieldName] of Object.entries(ACTIVITY_TOOL_FIELD_MAP_SHARED)) {
    activityCounts[toolKey as ActivityToolKey] = readFirestoreNonNegInt(f[fieldName]);
  }
  return {
    uid: f.uid?.stringValue || fallbackUid || '',
    email: f.email?.stringValue ?? '',
    displayName: f.displayName?.stringValue ?? '',
    plan: f.plan?.stringValue === 'pro' ? 'pro' : 'free',
    proExpiresAtMs: proRaw ? Date.parse(proRaw) : null,
    videoPlan: f.videoPlan?.stringValue === 'pro' ? 'pro' : 'free',
    videoExpiresAtMs: videoProRaw ? Date.parse(videoProRaw) : null,
    dailyUsageDate: f.dailyUsageDate?.stringValue ?? '',
    dailyUsageCount: readFirestoreNonNegInt(f.dailyUsageCount),
    dailyMetadataCount: readFirestoreNonNegInt(f.dailyMetadataCount),
    dailyPromptCount: readFirestoreNonNegInt(f.dailyPromptCount),
    dailyTrackerCount: readFirestoreNonNegInt(f.dailyTrackerCount),
    dailyTrendsCount: readFirestoreNonNegInt(f.dailyTrendsCount),
    dailyCheckerCount: readFirestoreNonNegInt(f.dailyCheckerCount),
    lastUsageResetAtMs: resetRaw ? Date.parse(resetRaw) : 0,
    monthlyVideoMonth: f.monthlyVideoMonth?.stringValue ?? '',
    monthlyVideoCount: readFirestoreNonNegInt(f.monthlyVideoCount),
    lastVideoResetAtMs: videoResetRaw ? Date.parse(videoResetRaw) : 0,
    totalJobsCompleted: readFirestoreNonNegInt(f.totalJobsCompleted),
    activityDate: f.activityDate?.stringValue ?? '',
    activityCounts,
    updateTime: doc.updateTime,
  };
}

async function fetchUserDocWithToken(
  uid: string,
  idToken: string
): Promise<{ user: FirestoreUserState; rawFields: Record<string, FirestoreRawValue> } | null> {
  const res = await fetch(`${FIRESTORE_BASE}/users/${encodeURIComponent(uid)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`FIRESTORE_READ_FAILED:${res.status}:${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as FirestoreDocResponse;
  return {
    user: parseFirestoreUser(json, uid),
    rawFields: (json.fields ?? {}) as Record<string, FirestoreRawValue>,
  };
}

async function fetchUserProfileWithToken(
  uid: string,
  idToken: string
): Promise<FirestoreUserState | null> {
  const docResult = await fetchUserDocWithToken(uid, idToken);
  return docResult ? docResult.user : null;
}

async function ensureServerUserProfileWithToken(
  uid: string,
  idToken: string,
  email?: string,
  displayName?: string
): Promise<FirestoreUserState | null> {
  const existing = await fetchUserProfileWithToken(uid, idToken);
  if (existing) return existing;

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (normalizedEmail.length < 3) {
    console.warn(`Server profile auto-creation skipped for ${uid}: missing valid email`);
    return null;
  }

  const today = getTodayDhaka();
  const currentMonth = getCurrentMonthDhaka();
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(uid)}`;
  const safeName = (displayName || normalizedEmail.split('@')[0] || 'Contributor').slice(0, 120);

  try {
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
                uid: { stringValue: uid },
                email: { stringValue: normalizedEmail },
                displayName: { stringValue: safeName },
                plan: { stringValue: 'free' },
                proExpiresAt: { nullValue: null },
                proStartedAt: { nullValue: null },
                videoPlan: { stringValue: 'free' },
                videoExpiresAt: { nullValue: null },
                videoStartedAt: { nullValue: null },
                lastVideoPassKeyCode: { nullValue: null },
                dailyUsageDate: { stringValue: today },
                dailyUsageCount: { integerValue: '0' },
                dailyMetadataCount: { integerValue: '0' },
                dailyPromptCount: { integerValue: '0' },
                dailyTrackerCount: { integerValue: '0' },
                dailyTrendsCount: { integerValue: '0' },
                dailyCheckerCount: { integerValue: '0' },
                monthlyVideoMonth: { stringValue: currentMonth },
                monthlyVideoCount: { integerValue: '0' },
                totalJobsCompleted: { integerValue: '0' },
                lastPassKeyCode: { nullValue: null },
              },
            },
            updateTransforms: [
              { fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'lastVideoResetAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
        ],
      }),
    });
    if (res.ok) {
      return await fetchUserProfileWithToken(uid, idToken);
    }
    const errText = await res.text().catch(() => '');
    console.warn(`Server profile auto-creation failed for ${uid} (HTTP ${res.status}):`, errText.slice(0, 240));
  } catch (err) {
    console.warn(`Server profile auto-creation error for ${uid}:`, err);
  }
  return await fetchUserProfileWithToken(uid, idToken);
}

async function tryRepairLegacyProfileWithToken(params: {
  uid: string;
  idToken: string;
  docName: string;
  rawFields: Record<string, FirestoreRawValue>;
  email?: string;
  todayDhaka: string;
  currentMonthDhaka: string;
}): Promise<{ repaired: boolean; failedStatus?: number }> {
  const repairWrite = buildLegacyProfileRepairWrite({
    docName: params.docName,
    rawFields: params.rawFields,
    uid: params.uid,
    email: params.email,
    todayDhaka: params.todayDhaka,
    currentMonthDhaka: params.currentMonthDhaka,
  });
  if (!repairWrite) return { repaired: false };
  try {
    const res = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: expandCommitWrites(repairWrite, true) }),
    });
    if (res.ok) return { repaired: true };
    const errText = await res.text().catch(() => '');
    console.warn(
      `Legacy profile repair skipped (${params.uid}, HTTP ${res.status}):`,
      errText.slice(0, 240)
    );
    return { repaired: false, failedStatus: res.status };
  } catch (err) {
    console.warn(`Legacy profile repair error (${params.uid}):`, err);
    return { repaired: false };
  }
}

interface DailyUsageResult {
  dailyUsageDate: string;
  dailyUsageCount: number;
  dailyMetadataCount: number;
  dailyPromptCount: number;
  dailyTrackerCount: number;
  dailyTrendsCount: number;
  dailyCheckerCount: number;
  totalJobsCompleted: number;
}

interface ToolActivityCommitResult {
  totalJobsCompleted: number;
  activityDate: string;
}

function buildQuotaResponsePayload(
  quota: QuotaCheckResult,
  scope: DailyQuotaScope,
  limit: number,
  updatedUsage: DailyUsageResult | null,
  bypassActivity: ToolActivityCommitResult | null
) {
  if (updatedUsage) {
    return {
      dailyUsageDate: updatedUsage.dailyUsageDate,
      dailyUsageCount: updatedUsage.dailyUsageCount,
      dailyMetadataCount: updatedUsage.dailyMetadataCount,
      dailyPromptCount: updatedUsage.dailyPromptCount,
      dailyTrackerCount: updatedUsage.dailyTrackerCount,
      dailyTrendsCount: updatedUsage.dailyTrendsCount,
      dailyCheckerCount: updatedUsage.dailyCheckerCount,
      activityDate: quota.todayDhaka,
      lastToolUsed: scope,
      totalJobsCompleted: updatedUsage.totalJobsCompleted,
      limit,
      scope,
      unlimited: quota.bypassLimits,
    };
  }
  if (bypassActivity) {
    return {
      dailyUsageDate: quota.userDoc?.dailyUsageDate ?? quota.todayDhaka,
      dailyUsageCount: quota.userDoc?.dailyUsageCount ?? 0,
      dailyMetadataCount: quota.userDoc?.dailyMetadataCount ?? 0,
      dailyPromptCount: quota.userDoc?.dailyPromptCount ?? 0,
      dailyTrackerCount: quota.userDoc?.dailyTrackerCount ?? 0,
      dailyTrendsCount: quota.userDoc?.dailyTrendsCount ?? 0,
      dailyCheckerCount: quota.userDoc?.dailyCheckerCount ?? 0,
      activityDate: bypassActivity.activityDate,
      lastToolUsed: scope,
      totalJobsCompleted: bypassActivity.totalJobsCompleted,
      limit,
      scope,
      unlimited: quota.bypassLimits,
    };
  }
  return null;
}

function buildQuotaBaselineSnapshot(
  uid: string,
  scope: QuotaKind,
  quota: QuotaCheckResult
): QuotaBaselineSnapshot | null {
  if (!quota.userDoc) return null;
  if (scope === 'video') {
    return {
      uid,
      scope: 'video',
      totalJobsCompleted: quota.userDoc.totalJobsCompleted,
      scopeCount: quota.userDoc.monthlyVideoCount,
      periodKey: quota.userDoc.monthlyVideoMonth || '',
      todayDhaka: quota.todayDhaka,
      currentMonthDhaka: quota.currentMonthDhaka,
    };
  }
  const scopeCfg = DAILY_SCOPE_CONFIG[scope];
  return {
    uid,
    scope,
    totalJobsCompleted: quota.userDoc.totalJobsCompleted,
    scopeCount: quota.userDoc[scopeCfg.field],
    periodKey: quota.userDoc.dailyUsageDate || '',
    todayDhaka: quota.todayDhaka,
    currentMonthDhaka: quota.currentMonthDhaka,
  };
}

function sendSealedQuotaFallback(params: {
  res: Response;
  uid: string;
  quota: QuotaCheckResult;
  scope: QuotaKind;
  payload: Record<string, unknown>;
  fallbackFailureCodeDetail: string;
  fallbackFailureMessage: string;
}): void {
  const baseline = buildQuotaBaselineSnapshot(params.uid, params.scope, params.quota);
  if (!baseline) {
    console.warn(
      `[QuotaSync] Cannot issue sealed fallback (missing baseline doc for scope=${params.scope}, detail=${params.fallbackFailureCodeDetail})`
    );
    params.res.status(503).json({
      code: 'QUOTA_RECORD_FAILED',
      detail: params.fallbackFailureCodeDetail,
      message: `${params.fallbackFailureMessage} [${params.fallbackFailureCodeDetail}]`,
    });
    return;
  }
  console.info(
    `[QuotaSync] Issuing QUOTA_CLIENT_COMMIT_REQUIRED fallback (scope=${params.scope}, detail=${params.fallbackFailureCodeDetail})`
  );
  const { token, claims } = createQuotaChallengeToken(
    {
      uid: params.uid,
      scope: params.scope,
      baseline,
    },
    QUOTA_SEAL_SECRET_KEY
  );
  const sealedPayload = sealQuotaPayload(params.payload, claims, QUOTA_SEAL_SECRET_KEY);
  params.res.json({
    ok: false,
    code: 'QUOTA_CLIENT_COMMIT_REQUIRED',
    scope: params.scope,
    todayDhaka: params.quota.todayDhaka,
    currentMonthDhaka: params.quota.currentMonthDhaka,
    baseline,
    challengeToken: token,
    sealedPayload,
  });
}

async function commitRouteJobAndActivity(params: {
  req: AuthedRequest;
  res: Response;
  quota: QuotaCheckResult;
  scope: DailyQuotaScope;
  delta?: number;
  failureMessage?: string;
}): Promise<{
  ok: boolean;
  needsClientCommit?: boolean;
  safeDetail?: string;
  updatedUsage: DailyUsageResult | null;
  bypassActivity: ToolActivityCommitResult | null;
}> {
  const { req, quota, scope } = params;
  const safeDelta = Math.max(1, Math.min(50, Math.round(params.delta ?? 1)));
  let updatedUsage: DailyUsageResult | null = null;
  let bypassActivity: ToolActivityCommitResult | null = null;

  if (
    !quota.isAdmin &&
    quota.userDoc &&
    req.idToken &&
    !(quota.usingUserKey && quota.limits.allowOwnKeyBypassLimits)
  ) {
    try {
      updatedUsage = await recordJobUsageWithToken(
        quota.userDoc,
        req.idToken,
        quota.isProActive,
        quota.todayDhaka,
        quota.shouldResetDay,
        scope,
        safeDelta,
        req.authUser?.email
      );
    } catch (usageErr) {
      const safeDetail = extractSafeFirestoreCommitError(usageErr);
      const errMsg = usageErr instanceof Error ? usageErr.message : String(usageErr);
      console.error(`[QuotaSync] Usage update error (${scope}, ${safeDetail}):`, errMsg);
      const raceMatch = errMsg.match(/^QUOTA_EXCEEDED_RACE:([a-z]+):(\d+)/);
      if (raceMatch) {
        const raceScope = raceMatch[1] as DailyQuotaScope;
        const raceLimit = Number(raceMatch[2]);
        params.res.status(402).json({
          code: 'QUOTA_EXCEEDED',
          quotaType: raceScope,
          message: buildDailyLimitExhaustedMessage(raceScope, raceLimit),
          usedToday: raceLimit,
          limit: raceLimit,
        });
        return {
          ok: false,
          updatedUsage: null,
          bypassActivity: null,
        };
      }
      if (!quota.bypassLimits) {
        return {
          ok: true,
          needsClientCommit: true,
          safeDetail,
          updatedUsage: null,
          bypassActivity: null,
        };
      }
      if (req.authUser && req.idToken) {
        bypassActivity = await recordToolActivityWithToken(
          req.authUser.uid,
          req.idToken,
          scope,
          safeDelta,
          quota.userDoc,
          req.authUser.email
        );
      }
    }
  } else if (req.authUser && req.idToken) {
    bypassActivity = await recordToolActivityWithToken(
      req.authUser.uid,
      req.idToken,
      scope,
      safeDelta,
      quota.userDoc,
      req.authUser.email
    );
  }

  return { ok: true, needsClientCommit: false, updatedUsage, bypassActivity };
}

async function downgradeExpiredPlanWithToken(
  uid: string,
  idToken: string,
  userDoc: FirestoreUserState,
  nowMs: number
): Promise<void> {
  const check = detectExpiredPlansToDowngrade({
    plan: userDoc.plan,
    proExpiresAtMs: userDoc.proExpiresAtMs,
    videoPlan: userDoc.videoPlan,
    videoExpiresAtMs: userDoc.videoExpiresAtMs,
    nowMs,
  });
  if (!check.anyExpired) return;
  activeProCache.delete(uid);
  await withUserCommitLock(uid, async () => {
    try {
      const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(uid)}`;
      const fields: Record<string, FirestoreValue> = {};
      const fieldPaths: string[] = [];
      if (check.downgradePro) {
        fields.plan = { stringValue: 'free' };
        fieldPaths.push('plan');
      }
      if (check.downgradeVideo) {
        fields.videoPlan = { stringValue: 'free' };
        fieldPaths.push('videoPlan');
      }
      await fetch(`${FIRESTORE_BASE}:commit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              update: { name: docName, fields },
              updateMask: { fieldPaths },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            },
          ],
        }),
      });
    } catch {
      // Non-fatal: server enforcement already rejects expired Pro synchronously
    }
  });
}

async function recordToolActivityWithToken(
  uid: string,
  idToken: string,
  tool: ActivityToolKey,
  delta = 1,
  existingUser?: FirestoreUserState | null,
  fallbackEmail?: string
): Promise<ToolActivityCommitResult | null> {
  const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
  return withUserCommitLock(uid, async () => {
    try {
      const todayDhaka = getTodayDhaka();
      const currentMonthDhaka = todayDhaka.slice(0, 7);
      const cachedInit = activeProCache.get(uid);
      let currentUser: FirestoreUserState | null =
        cachedInit && cachedInit.state.activityDate === todayDhaka && cachedInit.state.updateTime
          ? cachedInit.state
          : existingUser && existingUser.activityDate === todayDhaka && existingUser.updateTime
            ? existingUser
            : await fetchUserProfileWithToken(uid, idToken);

      // Brief retry in case profile creation right after Google sign-in finished milliseconds later
      if (!currentUser) {
        await new Promise((r) => setTimeout(r, 250));
        currentUser = await fetchUserProfileWithToken(uid, idToken);
      }
      if (!currentUser) return null;

      const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(currentUser.uid)}`;
      let repairedOnce = false;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const stripPrecondition = attempt >= 1;
        const nextTotal = Math.max(0, Math.floor(currentUser.totalJobsCompleted)) + safeDelta;
        const currentToolCount = currentUser.activityCounts?.[tool] ?? 0;
        const act = buildActivityFieldsAndTransforms(
          currentUser.activityDate,
          todayDhaka,
          tool,
          safeDelta,
          currentToolCount
        );
        const writePayload: FirestoreWritePayload = {
          update: {
            name: docName,
            fields: {
              totalJobsCompleted: { integerValue: String(nextTotal) },
              ...act.fields,
            },
          },
          updateMask: {
            fieldPaths: ['totalJobsCompleted', ...act.fieldPaths],
          },
          updateTransforms: [
            ...act.transforms,
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          ...(currentUser.updateTime ? { currentDocument: { updateTime: currentUser.updateTime } } : {}),
        };
        const res = await fetch(`${FIRESTORE_BASE}:commit`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ writes: expandCommitWrites(writePayload, stripPrecondition) }),
        });
        if (res.ok) {
          const nextActivityCount =
            currentUser.activityDate === todayDhaka ? currentToolCount + safeDelta : safeDelta;
          touchActiveProCache(uid, {
            activityDate: todayDhaka,
            totalJobsCompleted: nextTotal,
            activityCounts: {
              ...(currentUser.activityDate === todayDhaka ? currentUser.activityCounts : {}),
              [tool]: nextActivityCount,
            },
            updateTime: undefined,
          });
          return { totalJobsCompleted: nextTotal, activityDate: todayDhaka };
        }
        if ((res.status === 400 || res.status === 403 || res.status === 409) && attempt < 2) {
          activeProCache.delete(uid);
          const freshDoc = await fetchUserDocWithToken(uid, idToken);
          if (!freshDoc) break;
          if (!repairedOnce && (res.status === 400 || res.status === 403)) {
            repairedOnce = true;
            const repairRes = await tryRepairLegacyProfileWithToken({
              uid,
              idToken,
              docName,
              rawFields: freshDoc.rawFields,
              email: freshDoc.user.email || fallbackEmail,
              todayDhaka,
              currentMonthDhaka,
            });
            currentUser = repairRes.repaired
              ? ((await fetchUserProfileWithToken(uid, idToken)) ?? freshDoc.user)
              : freshDoc.user;
          } else {
            currentUser = freshDoc.user;
          }
          continue;
        }
        const errText = await res.text().catch(() => '');
        console.warn(`Server tool activity commit failed (${res.status}):`, errText.slice(0, 180));
        break;
      }
      return null;
    } catch (err) {
      console.warn('Server tool activity update skipped:', err);
      return null;
    }
  });
}

async function recordJobUsageWithToken(
  user: FirestoreUserState,
  idToken: string,
  isProActive: boolean,
  todayDhaka: string,
  shouldResetDay: boolean,
  scope: DailyQuotaScope = 'metadata',
  activityDelta = 1,
  fallbackEmail?: string
): Promise<DailyUsageResult> {
  const safeDelta = Math.max(1, Math.min(50, Math.round(activityDelta)));
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;
  const scopeCfg = DAILY_SCOPE_CONFIG[scope];
  const currentMonthDhaka = todayDhaka.slice(0, 7);

  return withUserCommitLock(user.uid, async () => {
    let currentUser = user;
    let resetDay = shouldResetDay;
    let lastError = 'FIRESTORE_COMMIT_FAILED:500:Retry exhausted';
    let firstError = '';
    let lastDiag = '';
    let repairedOnce = false;
    const formatThrown = () => {
      const baseErr = firstError || lastError;
      return lastDiag ? `${baseErr} [${lastDiag}]` : baseErr;
    };

    const commitOnce = async (write: FirestoreWritePayload, stripPrecondition = false) =>
      fetch(`${FIRESTORE_BASE}:commit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ writes: expandCommitWrites(write, stripPrecondition) }),
      });

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const includeActivity = attempt < 3;
      const stripPrecondition = attempt >= 1;

      if (isProActive) {
        const nextTotal = Math.max(0, Math.floor(currentUser.totalJobsCompleted)) + safeDelta;
        const currentToolCount = currentUser.activityCounts?.[scope] ?? 0;
        const act = buildActivityFieldsAndTransforms(
          currentUser.activityDate,
          todayDhaka,
          scope,
          safeDelta,
          currentToolCount
        );
        const proWrite: FirestoreWritePayload = {
          update: {
            name: docName,
            fields: {
              totalJobsCompleted: { integerValue: String(nextTotal) },
              ...act.fields,
            },
          },
          updateMask: {
            fieldPaths: ['totalJobsCompleted', ...act.fieldPaths],
          },
          updateTransforms: [
            ...act.transforms,
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          ...(currentUser.updateTime ? { currentDocument: { updateTime: currentUser.updateTime } } : {}),
        };
        const res = await commitOnce(proWrite, stripPrecondition);
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          lastError = `FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 240)}`;
          if (!firstError && res.status !== 409) firstError = lastError;
          console.warn(
            `Pro job commit failed (${scope}, stripPrecond=${stripPrecondition}, attempt ${attempt + 1}, HTTP ${res.status}):`,
            text.slice(0, 240)
          );
          if ((res.status === 400 || res.status === 403 || res.status === 409) && attempt < 3) {
            activeProCache.delete(user.uid);
            const freshDoc = await fetchUserDocWithToken(user.uid, idToken);
            if (freshDoc) {
              const diag = diagnoseUserDocForRules(freshDoc.rawFields, user.uid);
              if (diag) lastDiag = diag;
              if (!repairedOnce && (res.status === 400 || res.status === 403)) {
                repairedOnce = true;
                const repairRes = await tryRepairLegacyProfileWithToken({
                  uid: user.uid,
                  idToken,
                  docName,
                  rawFields: freshDoc.rawFields,
                  email: freshDoc.user.email || fallbackEmail,
                  todayDhaka,
                  currentMonthDhaka,
                });
                if (!repairRes.repaired && (repairRes.failedStatus === 403 || repairRes.failedStatus === 400)) {
                  const tag = `REPAIR_${repairRes.failedStatus}`;
                  lastDiag = lastDiag ? `${lastDiag},${tag}` : tag;
                }
                currentUser = repairRes.repaired
                  ? ((await fetchUserProfileWithToken(user.uid, idToken)) ?? freshDoc.user)
                  : freshDoc.user;
              } else {
                currentUser = freshDoc.user;
              }
              continue;
            }
          }
          if (!lastDiag && (res.status === 400 || res.status === 403)) {
            const diagDoc = await fetchUserDocWithToken(user.uid, idToken).catch(() => null);
            if (diagDoc) lastDiag = diagnoseUserDocForRules(diagDoc.rawFields, user.uid);
          }
          throw new Error(formatThrown());
        }
        touchActiveProCache(user.uid, {
          activityDate: todayDhaka,
          totalJobsCompleted: nextTotal,
          updateTime: undefined,
        });
        return {
          dailyUsageDate: currentUser.dailyUsageDate,
          dailyUsageCount: currentUser.dailyUsageCount,
          dailyMetadataCount: currentUser.dailyMetadataCount,
          dailyPromptCount: currentUser.dailyPromptCount,
          dailyTrackerCount: currentUser.dailyTrackerCount,
          dailyTrendsCount: currentUser.dailyTrendsCount,
          dailyCheckerCount: currentUser.dailyCheckerCount,
          totalJobsCompleted: nextTotal,
        };
      }

      const evalDaily = evaluateDailyQuotaAllowance({
        todayDhaka,
        dailyUsageDate: currentUser.dailyUsageDate,
        currentScopeCount: currentUser[scopeCfg.field],
        scopeLimit: 1,
        inFlightCount: 0,
      });
      const isNewDay =
        resetDay || evalDaily.shouldResetDay || currentUser.lastUsageResetAtMs <= 0;
      const writePayload = buildDailyQuotaCommitWrite({
        docName,
        scope,
        todayDhaka,
        currentActivityDate: currentUser.activityDate,
        isNewDay,
        includeActivity,
        currentDailyUsageCount: currentUser.dailyUsageCount,
        currentScopeCount: currentUser[scopeCfg.field],
        currentTotalJobsCompleted: currentUser.totalJobsCompleted,
        currentActivityCount: currentUser.activityCounts?.[scope] ?? 0,
        docUpdateTime: currentUser.updateTime,
      });

      const res = await commitOnce(writePayload, stripPrecondition);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        lastError = `FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 240)}`;
        if (!firstError && res.status !== 409) firstError = lastError;
        console.warn(
          `Daily quota commit failed (${scope}, newDay=${isNewDay}, act=${includeActivity}, stripPrecond=${stripPrecondition}, attempt ${attempt + 1}, HTTP ${res.status}):`,
          text.slice(0, 240)
        );
        if ((res.status === 400 || res.status === 403 || res.status === 409) && attempt < 3) {
          const freshDoc = await fetchUserDocWithToken(user.uid, idToken);
          if (freshDoc) {
            const diag = diagnoseUserDocForRules(freshDoc.rawFields, user.uid);
            if (diag) lastDiag = diag;
            if (!repairedOnce && (res.status === 400 || res.status === 403)) {
              repairedOnce = true;
              const repairRes = await tryRepairLegacyProfileWithToken({
                uid: user.uid,
                idToken,
                docName,
                rawFields: freshDoc.rawFields,
                email: freshDoc.user.email || fallbackEmail,
                todayDhaka,
                currentMonthDhaka,
              });
              if (!repairRes.repaired && (repairRes.failedStatus === 403 || repairRes.failedStatus === 400)) {
                const tag = `REPAIR_${repairRes.failedStatus}`;
                lastDiag = lastDiag ? `${lastDiag},${tag}` : tag;
              }
              currentUser = repairRes.repaired
                ? ((await fetchUserProfileWithToken(user.uid, idToken)) ?? freshDoc.user)
                : freshDoc.user;
            } else {
              currentUser = freshDoc.user;
            }
            const liveLimits = await fetchFreeQuotaSettingsServer();
            const liveScopeLimit = getLiveScopeLimit(liveLimits, scope);
            const evalDailyRetry = evaluateDailyQuotaAllowance({
              todayDhaka,
              dailyUsageDate: currentUser.dailyUsageDate,
              currentScopeCount: currentUser[scopeCfg.field],
              scopeLimit: liveScopeLimit,
              inFlightCount: 0,
            });
            if (!evalDailyRetry.allowed) {
              throw new Error(`QUOTA_EXCEEDED_RACE:${scope}:${liveScopeLimit}`);
            }
            resetDay = evalDailyRetry.shouldResetDay;
            continue;
          }
        }
        if (!lastDiag && (res.status === 400 || res.status === 403)) {
          const diagDoc = await fetchUserDocWithToken(user.uid, idToken).catch(() => null);
          if (diagDoc) lastDiag = diagnoseUserDocForRules(diagDoc.rawFields, user.uid);
        }
        throw new Error(formatThrown());
      }

      const nextTotal = Math.max(0, Math.floor(currentUser.totalJobsCompleted)) + 1;
      if (!isNewDay) {
        const nextDaily = Math.max(0, Math.floor(currentUser.dailyUsageCount)) + 1;
        const nextScopeValue = Math.max(0, Math.floor(currentUser[scopeCfg.field])) + 1;
        return {
          dailyUsageDate: currentUser.dailyUsageDate,
          dailyUsageCount: nextDaily,
          dailyMetadataCount: scope === 'metadata' ? nextScopeValue : currentUser.dailyMetadataCount,
          dailyPromptCount: scope === 'prompt' ? nextScopeValue : currentUser.dailyPromptCount,
          dailyTrackerCount: scope === 'tracker' ? nextScopeValue : currentUser.dailyTrackerCount,
          dailyTrendsCount: scope === 'trends' ? nextScopeValue : currentUser.dailyTrendsCount,
          dailyCheckerCount: scope === 'checker' ? nextScopeValue : currentUser.dailyCheckerCount,
          totalJobsCompleted: nextTotal,
        };
      }

      const nextCounts = {
        dailyMetadataCount: scope === 'metadata' ? 1 : 0,
        dailyPromptCount: scope === 'prompt' ? 1 : 0,
        dailyTrackerCount: scope === 'tracker' ? 1 : 0,
        dailyTrendsCount: scope === 'trends' ? 1 : 0,
        dailyCheckerCount: scope === 'checker' ? 1 : 0,
      };
      return {
        dailyUsageDate: todayDhaka,
        dailyUsageCount: 1,
        ...nextCounts,
        totalJobsCompleted: nextTotal,
      };
    }

    throw new Error(formatThrown());
  });
}

async function recordVideoUsageWithToken(
  user: FirestoreUserState,
  idToken: string,
  isProActive: boolean,
  currentMonthDhaka: string,
  shouldResetMonth: boolean,
  fallbackEmail?: string
): Promise<{
  dailyUsageDate: string;
  dailyUsageCount: number;
  monthlyVideoMonth: string;
  monthlyVideoCount: number;
  totalJobsCompleted: number;
}> {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;
  const todayDhaka = getTodayDhaka();

  return withUserCommitLock(user.uid, async () => {
    let currentUser = user;
    let resetMonth = shouldResetMonth;
    let lastError = 'FIRESTORE_COMMIT_FAILED:500:Retry exhausted';
    let firstError = '';
    let lastDiag = '';
    let repairedOnce = false;
    const formatThrown = () => {
      const baseErr = firstError || lastError;
      return lastDiag ? `${baseErr} [${lastDiag}]` : baseErr;
    };

    const commitOnce = async (write: FirestoreWritePayload, stripPrecondition = false) =>
      fetch(`${FIRESTORE_BASE}:commit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ writes: expandCommitWrites(write, stripPrecondition) }),
      });

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const includeActivity = attempt < 3;
      const stripPrecondition = attempt >= 1;

      if (isProActive) {
        const nextTotal = Math.max(0, Math.floor(currentUser.totalJobsCompleted)) + 1;
        const currentToolCount = currentUser.activityCounts?.motion ?? 0;
        const act = buildActivityFieldsAndTransforms(
          currentUser.activityDate,
          todayDhaka,
          'motion',
          1,
          currentToolCount
        );
        const proWrite: FirestoreWritePayload = {
          update: {
            name: docName,
            fields: {
              totalJobsCompleted: { integerValue: String(nextTotal) },
              ...act.fields,
            },
          },
          updateMask: { fieldPaths: ['totalJobsCompleted', ...act.fieldPaths] },
          updateTransforms: [
            ...act.transforms,
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          ...(currentUser.updateTime ? { currentDocument: { updateTime: currentUser.updateTime } } : {}),
        };
        const res = await commitOnce(proWrite, stripPrecondition);
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          lastError = `FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 240)}`;
          if (!firstError && res.status !== 409) firstError = lastError;
          console.warn(
            `Pro video commit failed (stripPrecond=${stripPrecondition}, attempt ${attempt + 1}, HTTP ${res.status}):`,
            text.slice(0, 240)
          );
          if ((res.status === 400 || res.status === 403 || res.status === 409) && attempt < 3) {
            const freshDoc = await fetchUserDocWithToken(user.uid, idToken);
            if (freshDoc) {
              const diag = diagnoseUserDocForRules(freshDoc.rawFields, user.uid);
              if (diag) lastDiag = diag;
              if (!repairedOnce && (res.status === 400 || res.status === 403)) {
                repairedOnce = true;
                const repairRes = await tryRepairLegacyProfileWithToken({
                  uid: user.uid,
                  idToken,
                  docName,
                  rawFields: freshDoc.rawFields,
                  email: freshDoc.user.email || fallbackEmail,
                  todayDhaka,
                  currentMonthDhaka,
                });
                if (!repairRes.repaired && (repairRes.failedStatus === 403 || repairRes.failedStatus === 400)) {
                  const tag = `REPAIR_${repairRes.failedStatus}`;
                  lastDiag = lastDiag ? `${lastDiag},${tag}` : tag;
                }
                currentUser = repairRes.repaired
                  ? ((await fetchUserProfileWithToken(user.uid, idToken)) ?? freshDoc.user)
                  : freshDoc.user;
              } else {
                currentUser = freshDoc.user;
              }
              continue;
            }
          }
          if (!lastDiag && (res.status === 400 || res.status === 403)) {
            const diagDoc = await fetchUserDocWithToken(user.uid, idToken).catch(() => null);
            if (diagDoc) lastDiag = diagnoseUserDocForRules(diagDoc.rawFields, user.uid);
          }
          throw new Error(formatThrown());
        }
        touchActiveProCache(user.uid, {
          activityDate: todayDhaka,
          totalJobsCompleted: nextTotal,
          updateTime: undefined,
        });
        return {
          dailyUsageDate: currentUser.dailyUsageDate,
          dailyUsageCount: currentUser.dailyUsageCount,
          monthlyVideoMonth: currentUser.monthlyVideoMonth,
          monthlyVideoCount: currentUser.monthlyVideoCount,
          totalJobsCompleted: nextTotal,
        };
      }

      const isNewMonth =
        resetMonth || !currentUser.monthlyVideoMonth || currentMonthDhaka > currentUser.monthlyVideoMonth;
      const writePayload = buildVideoQuotaCommitWrite({
        docName,
        currentMonthDhaka,
        todayDhaka,
        currentActivityDate: currentUser.activityDate,
        isNewMonth,
        includeActivity,
        currentMonthlyVideoCount: currentUser.monthlyVideoCount,
        currentTotalJobsCompleted: currentUser.totalJobsCompleted,
        currentActivityCount: currentUser.activityCounts?.motion ?? 0,
        docUpdateTime: currentUser.updateTime,
      });

      const res = await commitOnce(writePayload, stripPrecondition);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        lastError = `FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 240)}`;
        if (!firstError && res.status !== 409) firstError = lastError;
        console.warn(
          `Video quota commit failed (newMonth=${isNewMonth}, act=${includeActivity}, stripPrecond=${stripPrecondition}, attempt ${attempt + 1}, HTTP ${res.status}):`,
          text.slice(0, 240)
        );
        if ((res.status === 400 || res.status === 403 || res.status === 409) && attempt < 3) {
          const freshDoc = await fetchUserDocWithToken(user.uid, idToken);
          if (freshDoc) {
            const diag = diagnoseUserDocForRules(freshDoc.rawFields, user.uid);
            if (diag) lastDiag = diag;
            if (!repairedOnce && (res.status === 400 || res.status === 403)) {
              repairedOnce = true;
              const repairRes = await tryRepairLegacyProfileWithToken({
                uid: user.uid,
                idToken,
                docName,
                rawFields: freshDoc.rawFields,
                email: freshDoc.user.email || fallbackEmail,
                todayDhaka,
                currentMonthDhaka,
              });
              if (!repairRes.repaired && (repairRes.failedStatus === 403 || repairRes.failedStatus === 400)) {
                const tag = `REPAIR_${repairRes.failedStatus}`;
                lastDiag = lastDiag ? `${lastDiag},${tag}` : tag;
              }
              currentUser = repairRes.repaired
                ? ((await fetchUserProfileWithToken(user.uid, idToken)) ?? freshDoc.user)
                : freshDoc.user;
            } else {
              currentUser = freshDoc.user;
            }
            const liveLimits = await fetchFreeQuotaSettingsServer();
            const liveVideoLimit = liveLimits.freeMonthlyVideoLimit;
            const evalV = evaluateMonthlyVideoAllowance({
              currentMonthDhaka,
              monthlyVideoMonth: currentUser.monthlyVideoMonth,
              monthlyVideoCount: currentUser.monthlyVideoCount,
              lastVideoResetAtMs: currentUser.lastVideoResetAtMs,
              videoLimit: liveVideoLimit,
              inFlightCount: 0,
              nowMs: Date.now(),
            });
            if (!evalV.allowed) {
              throw new Error(`QUOTA_EXCEEDED_RACE:video:${liveVideoLimit}`);
            }
            resetMonth = evalV.shouldResetMonth;
            continue;
          }
        }
        if (!lastDiag && (res.status === 400 || res.status === 403)) {
          const diagDoc = await fetchUserDocWithToken(user.uid, idToken).catch(() => null);
          if (diagDoc) lastDiag = diagnoseUserDocForRules(diagDoc.rawFields, user.uid);
        }
        throw new Error(formatThrown());
      }

      const nextTotal = Math.max(0, Math.floor(currentUser.totalJobsCompleted)) + 1;
      if (!isNewMonth) {
        const nextVideoCount = Math.max(0, Math.floor(currentUser.monthlyVideoCount)) + 1;
        return {
          dailyUsageDate: currentUser.dailyUsageDate,
          dailyUsageCount: currentUser.dailyUsageCount,
          monthlyVideoMonth: currentUser.monthlyVideoMonth,
          monthlyVideoCount: nextVideoCount,
          totalJobsCompleted: nextTotal,
        };
      }

      return {
        dailyUsageDate: currentUser.dailyUsageDate,
        dailyUsageCount: currentUser.dailyUsageCount,
        monthlyVideoMonth: currentMonthDhaka,
        monthlyVideoCount: 1,
        totalJobsCompleted: nextTotal,
      };
    }

    throw new Error(formatThrown());
  });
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
    const provider = decoded.firebase?.sign_in_provider;
    if (!decoded.email_verified && provider !== 'google.com') {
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
  bypassLimits: boolean;
  isAdmin: boolean;
  isProActive: boolean;
  shouldResetDay: boolean;
  shouldResetMonth: boolean;
  todayDhaka: string;
  currentMonthDhaka: string;
  userDoc: FirestoreUserState | null;
  limits: FreeQuotaSettingsShape;
}

async function enforceFeatureOnlyOrReject(
  req: AuthedRequest,
  res: Response,
  quotaKind: QuotaKind
): Promise<boolean> {
  const decoded = req.authUser!;
  if (isAdminUser(decoded)) return true;
  const limits = await fetchFreeQuotaSettingsServer();
  if (!isFeatureEnabledForQuotaKind(limits, quotaKind)) {
    const label = getFeatureLabelBn(quotaKind);
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      feature: quotaKind,
      message: `অ্যাডমিন সাময়িকভাবে "${label}" ফিচারটি বন্ধ রেখেছেন। চালু হলে আপনি আবার ব্যবহার করতে পারবেন।`,
    });
    return false;
  }
  return true;
}

async function enforceQuotaOrReject(
  req: AuthedRequest,
  res: Response,
  userKey: string | null,
  quotaKind: QuotaKind = 'metadata'
): Promise<QuotaCheckResult> {
  const decoded = req.authUser!;
  const idToken = req.idToken!;
  const todayDhaka = getTodayDhaka();
  const currentMonthDhaka = getCurrentMonthDhaka();
  const nowMs = Date.now();
  const admin = isAdminUser(decoded);

  if (admin) {
    const limits = await fetchFreeQuotaSettingsServer();
    return {
      allowed: true,
      usingUserKey: Boolean(userKey),
      bypassLimits: true,
      isAdmin: true,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
      limits,
    };
  }

  // Fast-path when both settings/quotas cache AND active Pro cache (Metadata Pro or Video Pro) are warm for the current Dhaka day.
  const cachedPro = quotaKind === 'video' ? undefined : activeProCache.get(decoded.uid);
  const proCacheHitValid =
    cachedPro !== undefined &&
    cachedPro.expiresAtMs > nowMs &&
    cachedPro.state.activityDate === todayDhaka &&
    resolvePlanEntitlements({ ...cachedPro.state, nowMs }).hasAnyProActive;

  const cachedLimits =
    freeQuotaSettingsCache && freeQuotaSettingsCache.expiresAtMs > nowMs
      ? freeQuotaSettingsCache.value
      : null;

  if (cachedLimits && !isFeatureEnabledForQuotaKind(cachedLimits, quotaKind)) {
    const label = getFeatureLabelBn(quotaKind);
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      feature: quotaKind,
      message: `অ্যাডমিন সাময়িকভাবে "${label}" ফিচারটি বন্ধ রেখেছেন। চালু হলে আপনি আবার ব্যবহার করতে পারবেন।`,
    });
    return {
      allowed: false,
      usingUserKey: false,
      bypassLimits: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
      limits: cachedLimits,
    };
  }

  let limits: FreeQuotaSettingsShape;
  let userDoc: FirestoreUserState | null = null;

  if (proCacheHitValid && cachedPro) {
    limits = cachedLimits ?? (await fetchFreeQuotaSettingsServer());
    userDoc = cachedPro.state;
  } else {
    // Run quota settings read + user profile fetch / auto-creation in parallel so cold requests cost only 1 network round-trip.
    const [fetchedLimits, initialUser] = await Promise.all([
      cachedLimits ? Promise.resolve(cachedLimits) : fetchFreeQuotaSettingsServer(),
      ensureServerUserProfileWithToken(decoded.uid, idToken, decoded.email, decoded.name),
    ]);
    limits = fetchedLimits;
    userDoc = initialUser;
  }

  // Strictly enforce admin ON/OFF feature toggle for all non-admin users (live from settings/quotas)
  if (!isFeatureEnabledForQuotaKind(limits, quotaKind)) {
    const label = getFeatureLabelBn(quotaKind);
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      feature: quotaKind,
      message: `অ্যাডমিন সাময়িকভাবে "${label}" ফিচারটি বন্ধ রেখেছেন। চালু হলে আপনি আবার ব্যবহার করতে পারবেন।`,
    });
    return {
      allowed: false,
      usingUserKey: false,
      bypassLimits: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
      limits,
    };
  }

  const entitlements = userDoc ? resolvePlanEntitlements({ ...userDoc, nowMs }) : null;
  if (entitlements?.hasAnyProActive && userDoc) {
    if (!proCacheHitValid) {
      activeProCache.set(decoded.uid, {
        expiresAtMs: nowMs + PRO_CACHE_TTL_MS,
        state: userDoc,
      });
    }
  } else {
    activeProCache.delete(decoded.uid);
  }
  if (userDoc) {
    const expiredCheck = detectExpiredPlansToDowngrade({
      plan: userDoc.plan,
      proExpiresAtMs: userDoc.proExpiresAtMs,
      videoPlan: userDoc.videoPlan,
      videoExpiresAtMs: userDoc.videoExpiresAtMs,
      nowMs,
    });
    if (expiredCheck.anyExpired) {
      void downgradeExpiredPlanWithToken(decoded.uid, idToken, userDoc, nowMs);
      if (expiredCheck.downgradePro) userDoc = { ...userDoc, plan: 'free' };
      if (expiredCheck.downgradeVideo) userDoc = { ...userDoc, videoPlan: 'free' };
    }
  }

  // Only allow users' own Google API key to bypass limits when admin EXPLICITLY enables allowOwnKeyBypassLimits.
  // Video quota is ALWAYS strictly enforced — only Admin or active Video Pro can exceed the monthly video limit.
  if (quotaKind !== 'video' && userKey && limits.allowOwnKeyBypassLimits) {
    return {
      allowed: true,
      usingUserKey: true,
      bypassLimits: true,
      isAdmin: false,
      isProActive: entitlements?.hasAnyProActive ?? false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
      limits,
    };
  }

  if (!userDoc || !entitlements) {
    res.status(403).json({
      code: 'PROFILE_MISSING',
      message: 'অ্যাকাউন্ট প্রোফাইল তৈরি হয়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
    });
    return {
      allowed: false,
      usingUserKey: false,
      bypassLimits: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null,
      limits,
    };
  }

  const { metadataProActive, videoProActive } = entitlements;
  const entitledForThisKind =
    quotaKind === 'video' ? videoProActive : metadataProActive || videoProActive;
  if (entitledForThisKind) {
    return {
      allowed: true,
      usingUserKey: Boolean(userKey),
      bypassLimits: true,
      isAdmin: false,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
      limits,
    };
  }

  if (quotaKind === 'video') {
    const videoLimit = limits.freeMonthlyVideoLimit;
    const inFlightVideos = inFlightFreeRequests.get(`${decoded.uid}:video`) ?? 0;
    const videoEval = evaluateMonthlyVideoAllowance({
      currentMonthDhaka,
      monthlyVideoMonth: userDoc.monthlyVideoMonth,
      monthlyVideoCount: userDoc.monthlyVideoCount,
      lastVideoResetAtMs: userDoc.lastVideoResetAtMs,
      videoLimit,
      inFlightCount: inFlightVideos,
      nowMs,
    });

    if (!videoEval.allowed) {
      res.status(402).json({
        code: 'QUOTA_EXCEEDED',
        quotaType: 'video',
        message: metadataProActive
          ? `আপনার মেটাডেটা প্রো চালু আছে, তবে এই মাসের ${videoLimit}টি ভিডিও লিমিট শেষ! আনলিমিটেড ভিডিওর জন্য আলাদা ভিডিও প্রো পাস-কি নিন।`
          : `এই মাসের ${videoLimit}টি ফ্রি ভিডিও শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো পাস-কি নিন অথবা হোয়াটসঅ্যাপে যোগাযোগ করুন।`,
        usedThisMonth: videoEval.effectiveUsed,
        limit: videoLimit,
      });
      return {
        allowed: false,
        usingUserKey: Boolean(userKey),
        bypassLimits: false,
        isAdmin: false,
        isProActive: false,
        shouldResetDay: false,
        shouldResetMonth: false,
        todayDhaka,
        currentMonthDhaka,
        userDoc,
        limits,
      };
    }

    reserveInFlightFreeSlot(res, decoded.uid, 'video');
    return {
      allowed: true,
      usingUserKey: Boolean(userKey),
      bypassLimits: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: videoEval.shouldResetMonth,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
      limits,
    };
  }

  const scope: DailyQuotaScope = quotaKind;
  const scopeCfg = DAILY_SCOPE_CONFIG[scope];
  const scopeLimit = getLiveScopeLimit(limits, scope);
  const inFlightCount = inFlightFreeRequests.get(`${decoded.uid}:${scope}`) ?? 0;
  const dailyEval = evaluateDailyQuotaAllowance({
    todayDhaka,
    dailyUsageDate: userDoc.dailyUsageDate,
    currentScopeCount: userDoc[scopeCfg.field],
    scopeLimit,
    inFlightCount,
  });

  if (!dailyEval.allowed) {
    res.status(402).json({
      code: 'QUOTA_EXCEEDED',
      quotaType: scope,
      message: buildDailyLimitExhaustedMessage(scope, scopeLimit),
      usedToday: dailyEval.effectiveUsed,
      limit: scopeLimit,
    });
    return {
      allowed: false,
      usingUserKey: Boolean(userKey),
      bypassLimits: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc,
      limits,
    };
  }

  reserveInFlightFreeSlot(res, decoded.uid, scope);
  return {
    allowed: true,
    usingUserKey: Boolean(userKey),
    bypassLimits: false,
    isAdmin: false,
    isProActive: false,
    shouldResetDay: dailyEval.shouldResetDay,
    shouldResetMonth: false,
    todayDhaka,
    currentMonthDhaka,
    userDoc,
    limits,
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

function classifyGeminiFailure(err: unknown): {
  reason: GeminiFailureReason;
  statusCode: number | null;
  cooldownMs: number;
  isRetryable: boolean;
} {
  const details = extractGeminiErrorDetails(err);
  if (
    details.statusCode === 401 ||
    details.statusCode === 403 ||
    /UNAUTHENTICATED|API_KEY_INVALID|API key not valid|ACCESS_TOKEN_TYPE_UNSUPPORTED|PERMISSION_DENIED/i.test(
      details.combined
    )
  ) {
    return {
      reason: 'INVALID_KEY',
      statusCode: details.statusCode,
      cooldownMs: 10 * 60_000,
      isRetryable: false,
    };
  }
  if (isDailyQuotaMessage(details.combined)) {
    return {
      reason: 'DAILY_QUOTA',
      statusCode: details.statusCode ?? 429,
      cooldownMs: 30 * 60_000,
      isRetryable: false,
    };
  }
  if (
    details.statusCode === 429 ||
    /RESOURCE_EXHAUSTED|rate limit|quota exceeded/i.test(details.combined)
  ) {
    return {
      reason: 'RATE_LIMIT',
      statusCode: details.statusCode ?? 429,
      cooldownMs: 45_000,
      isRetryable: false,
    };
  }
  if (
    details.statusCode === 404 ||
    /model.{0,24}(not found|not supported|unavailable)/i.test(details.combined)
  ) {
    // Do not cool down a healthy key when only a specific model alias is unavailable.
    return {
      reason: 'MODEL_UNAVAILABLE',
      statusCode: details.statusCode ?? 404,
      cooldownMs: 0,
      isRetryable: false,
    };
  }
  if (/AI_REQUEST_TIMEOUT|timeout|ETIMEDOUT/i.test(details.combined)) {
    return {
      reason: 'TIMEOUT',
      statusCode: details.statusCode,
      cooldownMs: 15_000,
      isRetryable: true,
    };
  }
  if (
    details.statusCode === 500 ||
    details.statusCode === 502 ||
    details.statusCode === 503 ||
    details.statusCode === 504 ||
    /500|502|503|504|overloaded|ECONNRESET|fetch failed|UNAVAILABLE/i.test(details.combined)
  ) {
    return {
      reason: 'SERVER_ERROR',
      statusCode: details.statusCode,
      cooldownMs: 15_000,
      isRetryable: true,
    };
  }
  return {
    reason: 'OTHER',
    statusCode: details.statusCode,
    cooldownMs: 0,
    isRetryable: false,
  };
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
      const failure = classifyGeminiFailure(err);
      if (!failure.isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 + Math.random() * 250));
    }
  }
  throw lastError;
}

async function callGeminiWithFailover<T>(
  keys: Array<string | null>,
  fn: (ai: GoogleGenAI) => Promise<T>,
  opts?: { timeoutMs?: number; maxAttempts?: number }
): Promise<T> {
  const candidates = keys.length > 0 ? keys : [null];
  let lastError: unknown;
  for (let i = 0; i < candidates.length; i += 1) {
    const key = candidates[i];
    const hasBackup = i < candidates.length - 1;
    const ai = getGeminiClientForKey(key);
    try {
      const result = await callGeminiWithRetry(() => fn(ai), {
        timeoutMs: opts?.timeoutMs,
        // Fail over immediately when a healthy backup key is waiting.
        maxAttempts: hasBackup ? 1 : opts?.maxAttempts,
      });
      if (key) {
        clearKeyCooldown(key);
      }
      return result;
    } catch (err) {
      lastError = err;
      const failure = classifyGeminiFailure(err);
      if (key && failure.cooldownMs > 0) {
        markKeyCooldown(key, failure.reason, failure.cooldownMs);
      }
      if (hasBackup) {
        console.info(
          `Gemini API key slot ${i + 1}/${candidates.length} hit ${failure.reason}${failure.statusCode ? ` (${failure.statusCode})` : ''}; switched to backup key.`
        );
        continue;
      }
      throw err;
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
  let title = sanitizeStockTitle(parsed.title ?? '', maxTitleLength);
  const description = sanitizeStockDescription(parsed.description || '', title, 200);
  if (!title && description) {
    title = sanitizeStockTitle(description, maxTitleLength);
  }
  const keywords = sanitizeAndRankKeywords({
    topKeywords: parsed.topKeywords,
    keywords: parsed.keywords,
    title,
    assetType,
    bannedList,
    targetCount: keywordCount,
  });
  if (!title && keywords.length > 0) {
    const fallbackLabel =
      assetType === 'vector'
        ? 'vector illustration'
        : assetType === 'video'
          ? 'looping background'
          : 'editorial scene';
    title = sanitizeStockTitle(`${keywords.slice(0, 3).join(' ')} ${fallbackLabel}`, maxTitleLength);
  }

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
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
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

app.get('/api/ai/status', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const limits = await fetchFreeQuotaSettingsServer();
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    model: GEMINI_MODEL,
    dailyFreeLimit: limits.freeDailyMetadataLimit,
    dailyLimits: {
      metadata: limits.freeDailyMetadataLimit,
      prompt: limits.freeDailyPromptLimit,
      tracker: limits.freeDailyTrackerLimit,
      trends: limits.freeDailyTrendsLimit,
      checker: limits.freeDailyCheckerLimit,
    },
    features: {
      metadata: limits.featureMetadataEnabled,
      seo: limits.featureSeoEnabled,
      tracker: limits.featureTrackerEnabled,
      motion: limits.featureMotionEnabled,
      upscale: limits.featureUpscaleEnabled,
      trends: limits.featureTrendsEnabled,
      calendar: limits.featureCalendarEnabled,
      checker: limits.featureCheckerEnabled,
    },
    allowOwnKeyBypassLimits: limits.allowOwnKeyBypassLimits,
    monthlyFreeVideoLimit: limits.freeMonthlyVideoLimit,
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
    clearKeyCooldown(userKey);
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
  const userKeys = readUserApiKeys(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'metadata');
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
      .split(/[,;\n]+/)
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
      `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer optimizing metadata to maximize buyer conversions and pass strict moderation with ZERO rejections. Analyze this ${assetLabel} carefully and produce accurate, commercial-grade English metadata.`,
      hasImage
        ? 'STRICT PIXEL GROUNDING: First fill "visibleSubject" with a short, literal inventory of what you clearly see (subject count, objects, action/pose, setting, dominant colors, medium). Base EVERY word of title, description, and keywords ONLY on what is clearly visible in the pixels. Do NOT guess brands, logos, trademarks, celebrities, exact ages/genders/professions/species/dishes/cities/countries/nationalities (unless unmistakably identifiable), fake seasons, unseen off-frame objects, "copy space" when cluttered, or random filenames. When uncertain, always choose the accurate broader term.'
        : useFilenameHint
          ? `No image pixels provided. First summarize the asset in "visibleSubject", using only this meaningful filename hint conservatively without inventing unseen details: "${cleanFileHint}".`
          : 'No image pixels provided and filename is generic. Output safe, neutral descriptive metadata based strictly on asset type.',
      mediumRule,
      styleHint ? `Creator context hint (use only if visibly consistent with the pixels): ${styleHint}` : '',
      bannedList.length ? `Strictly exclude these banned terms and any phrases containing them: ${bannedList.join(', ')}` : '',
      `TITLE RULES (CRITICAL FOR SALES): Write a natural, grammatical, buyer-ready English title in sentence case (NO ALL CAPS, NO colons, NO pipes, NO trailing period, NO keyword stuffing). Format: [Main Subject] + [Action / State / Key Visual Trait] + [Setting / Lighting / Composition]. Target ${Math.min(maxTitleLength, 120)} chars max (hard cap <= ${maxTitleLength}). NEVER include "4K", "8K", "HD", "UHD", "royalty-free", "stock photo", "free download", "AI generated", "masterpiece", "ultra realistic", "beautiful", "stunning", "amazing", camera/software names, or brand names.`,
      `DESCRIPTION RULES: Write 1 clear factual English sentence (90-175 chars) expanding naturally on the visible subject, lighting, mood, framing, and commercial context without repeating spam adjectives.`,
      `TOP 5 KEYWORDS ("topKeywords") — HIGHEST ADOBE STOCK RANK WEIGHT: Provide EXACTLY 5 concrete, high-buyer-intent lowercase English terms (1-2 words each) strictly visible in the asset:`,
      `  1) Exact primary subject (e.g. "golden retriever", "coffee cup", "businesswoman")`,
      `  2) Core visible action/state/pose (e.g. "running", "pouring", "smiling") or defining visual trait`,
      `  3) Secondary key visible object/detail (e.g. "autumn leaves", "ceramic mug", "laptop")`,
      `  4) Visible setting/environment (e.g. "city park", "wooden table", "modern office")`,
      `  5) Most specific visible concept, view, or aesthetic (e.g. "morning light", "aerial view", "flat design")`,
      `  NEVER put weak fillers ("background", "concept", "design", "modern", "color", "colorful", "beautiful", "nice", "image", "photo", "stock", "wallpaper", "template", "view", "shot") in topKeywords unless literally no concrete subject exists.`,
      `REMAINING KEYWORDS ("keywords"): Provide ${remainingKwCount} ADDITIONAL unique lowercase English terms ordered by relevance (slots 6-10 matter most on Adobe Stock!).`,
      `  - STRICT QUALITY: 1-2 words each (max 3). NO duplicate singular/plural pairs (e.g. never both "flower" and "flowers"). NO bloated noun+adjective echoes (do not output "red apple", "fresh red apple", "bright red apple" together — include distinct angles, synonyms, lighting, mood, dominant visible colors, and realistic commercial buyer concepts).`,
      `  - ZERO UNWANTED TAGS: NO brands/trademarks, NO camera/lens/software/render-engine words, NO AI-tool words ("midjourney", "dalle", "firefly", "prompt"), NO resolution/format/extension words ("4k", "hd", "1080p", "300dpi", "jpg", "png", "eps", "svg", "mp4"), NO licensing/agency words ("free", "royalty free", "stock photo", "shutterstock", "adobe stock"), NO subjective fluff ("amazing", "stunning", "best", "nice", "cool", "perfect", "masterpiece", "ultra realistic", "viral", "bestseller"), NO irrelevant words ("horizon" when no horizon, "studio" when outdoor, "copy space" when cluttered).`,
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

    const interaction = await callGeminiWithFailover(userKeys, (ai) =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputContent,
        store: false,
        generation_config: { temperature: 0.1 },
        system_instruction:
          'You are a strict commercial microstock metadata auditor. Precision beats quantity: first inventory only literally visible pixels in visibleSubject, then output ONLY accurate, high-converting English titles in sentence case and zero-spam buyer-search keywords strictly grounded in those pixels. Never hallucinate unseen objects, guess uncertain details, or output unwanted fillers, duplicate variations, brands, subjective fluff, AI/tool terms, or mismatched medium tags.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              visibleSubject: {
                type: 'string',
                description:
                  'Concise literal inventory of only what is visibly present in the pixels (subject count, action, key props, setting, dominant colors, medium).',
              },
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
              'visibleSubject',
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

    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'metadata',
      delta: 1,
    });
    if (!commitRes.ok) return;
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'metadata',
        payload: { metadata, model: GEMINI_MODEL },
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      metadata,
      model: GEMINI_MODEL,
      quota: buildQuotaResponsePayload(
        quota,
        'metadata',
        quota.limits.freeDailyMetadataLimit,
        updatedUsage,
        bypassActivity
      ),
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// High-speed multi-image batch endpoint (up to 5 images per single Gemini call!)
app.post('/api/ai/metadata-batch', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'metadata');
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

    // Free users (including own-key users in strict mode) are capped to 1 item per request
    if (!quota.bypassLimits && rawItems.length > 1) {
      res.status(400).json({
        code: 'FREE_BATCH_LIMIT',
        message: 'ফ্রি প্ল্যানে একবারে ১টি ফাইল প্রসেস হয়। ফাস্ট ব্যাচের জন্য প্রো পাস-কি নিন।',
      });
      return;
    }

    const maxTitleLength = Math.min(200, Math.max(40, Number(body.maxTitleLength) || 75));
    const keywordCount = Math.min(50, Math.max(15, Number(body.keywordCount) || 40));
    const styleHint = String(body.styleHint || '').trim().slice(0, 240);
    const bannedList = String(body.bannedKeywords || '')
      .slice(0, 500)
      .split(/[,;\n]+/)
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
          `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer optimizing commercial metadata to maximize sales with ZERO rejections. Analyze ALL ${normalizedInputs.length} assets below INDEPENDENTLY and return a JSON array with EXACTLY ${normalizedInputs.length} objects matching "index" 0..${normalizedInputs.length - 1}.`,
          'ISOLATION RULE: NEVER copy or bleed titles, subjects, colors, or keywords from one asset index into another asset index.',
          'STRICT PIXEL GROUNDING: For every asset with an image/video frame, FIRST fill "visibleSubject" with a literal pixel inventory of THAT specific asset, then describe ONLY what is visibly present in that frame. Do NOT guess brands, logos, celebrities, exact ages/genders/professions/species/cities/countries/seasons (unless unmistakable), unseen objects, "copy space" when cluttered, or filenames. When uncertain, use the accurate broader term.',
          styleHint ? `Creator context hint (use only where visually true): ${styleHint}` : '',
          bannedList.length ? `Strictly exclude these banned terms and phrases containing them: ${bannedList.join(', ')}` : '',
          `TITLE RULES: Natural, grammatical, buyer-ready English sentence-case title (NO ALL CAPS, NO colons/pipes, NO trailing dot, NO fluff like beautiful/stunning/4K/HD/free/stock/AI generated/brands). Format: [Subject] + [Action/Trait] + [Setting/Lighting]. Target <= ${maxTitleLength} chars.`,
          `DESCRIPTION RULES: Clear factual English sentence (90-175 chars) strictly matching THAT asset.`,
          `TOP 5 KEYWORDS ("topKeywords"): EXACTLY 5 concrete, highest buyer-intent lowercase English terms (1-2 words) strictly visible in THAT asset (primary subject, action/trait, key visible object, setting, specific concept/view). NEVER waste slots 1-5 on fillers (background, concept, design, modern, color, colorful, beautiful, nice, image, photo, stock, template, wallpaper, view, shot).`,
          `REMAINING KEYWORDS ("keywords"): ${remainingKwCount} ADDITIONAL unique lowercase English terms ordered by relevance (slots 6-10 matter most!). NO singular/plural duplicates, NO bloated adjective+noun echoes, NO brands/cameras/software/AI tools/extensions/4k/hd/free/royalty-free/subject fluff/irrelevant tags. Strictly isolate medium: no "vector/eps/clipart/flat icon" on photo, no "photo/camera/lens/dslr/bokeh" on vector, no "vector/photo/still/print/4k/mp4" on video.`,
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

    const interaction = await callGeminiWithFailover(userKeys, (ai) =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: contentParts,
        store: false,
        generation_config: { temperature: 0.1 },
        system_instruction:
          'Output ONLY a JSON array matching every asset index in order. Strictly isolate each asset — zero cross-image leakage, zero hallucinations, zero unwanted/spam/duplicate tags. First inventory visible pixels in visibleSubject for each asset, then output clean sentence-case commercial titles and rank the 5 most exact visible buyer-search keywords in topKeywords.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                visibleSubject: {
                  type: 'string',
                  description:
                    'Concise literal inventory of only what is visibly present in THIS specific asset index.',
                },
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
                'visibleSubject',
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

    const parseRowIndex = (val: unknown): number | null => {
      if (val === undefined || val === null || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? Math.round(n) : null;
    };

    const explicitIndices = parsedList
      .map((r) => parseRowIndex(r?.index))
      .filter((n): n is number => n !== null);
    const hasExplicitIndices = explicitIndices.length > 0;
    const isOneBased =
      hasExplicitIndices &&
      !explicitIndices.includes(0) &&
      explicitIndices.every((n) => n >= 1 && n <= normalizedInputs.length);

    const results = normalizedInputs.map((inp) => {
      const targetIdx = isOneBased ? inp.index + 1 : inp.index;
      const match = hasExplicitIndices
        ? parsedList.find((r) => parseRowIndex(r?.index) === targetIdx) ?? parsedList[inp.index]
        : parsedList[inp.index];
      if (!match) {
        return { id: inp.id, ok: false as const, message: 'এই ফাইলের সঠিক উত্তর আসেনি — আবার চেষ্টা করুন।' };
      }
      return {
        id: inp.id,
        ok: true as const,
        metadata: normalizeMetadata(match, inp.assetType, maxTitleLength, keywordCount, bannedList),
      };
    });

    const succeededBatchCount = Math.max(1, results.filter((r) => r.ok).length);
    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'metadata',
      delta: succeededBatchCount,
    });
    if (!commitRes.ok) return;
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'metadata',
        payload: { results, model: GEMINI_MODEL },
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      results,
      model: GEMINI_MODEL,
      quota: buildQuotaResponsePayload(
        quota,
        'metadata',
        quota.limits.freeDailyMetadataLimit,
        updatedUsage,
        bypassActivity
      ),
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side Image-to-Prompt reverse engineer (supports built-in key OR user's own key)
app.post('/api/ai/prompt', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'prompt');
    if (!quota.allowed) return;

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      imageWidth?: unknown;
      imageHeight?: unknown;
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

    const imgW = Number(body.imageWidth);
    const imgH = Number(body.imageHeight);
    let detectedOrientation = '';
    if (Number.isFinite(imgW) && Number.isFinite(imgH) && imgW > 0 && imgH > 0) {
      const r = imgW / imgH;
      if (r >= 1.6) detectedOrientation = 'wide horizontal 16:9 composition';
      else if (r >= 1.2) detectedOrientation = 'horizontal 3:2/4:3 landscape framing';
      else if (r <= 0.65) detectedOrientation = 'tall vertical 9:16 portrait framing';
      else if (r <= 0.85) detectedOrientation = 'vertical 4:5/2:3 portrait framing';
      else detectedOrientation = 'balanced 1:1 square framing';
    }

    const styleGuidance =
      detailLevel === 'vector'
        ? 'VECTOR / ILLUSTRATION LOCK: Describe exact flat/vector shapes, line weights, stroke vs fill style, layer hierarchy, exact hex-like color names, isolated background color, and clean commercial layout so the recreated vector matches ~85%+ of the reference layout and style. Target 75-120 words per prompt.'
        : detailLevel === 'concise'
          ? 'CONCISE FIDELITY LOCK: Keep each prompt tightly structured (40-65 words) while locking the EXACT primary subject, count, pose/expression/clothing, left/center/right placement, background, lighting, colors, and medium.'
          : 'HIGH-FIDELITY LOCK (90-150 words per prompt): Recreate ~85%+ visual similarity with the reference image. Write one cohesive, natural descriptive paragraph covering EVERY visible lock in order: (1) Exact medium & visual style (photo vs 3D render vs watercolor vs vector vs cinematic still), (2) Subject identity/count/pose/expression/action/clothing/material details, (3) Spatial layout (foreground, midground, background, left/center/right placement, negative space), (4) Camera framing, angle, shot distance, and depth of field, (5) Exact lighting direction, softness/hardness, shadows, highlights, and time/atmosphere, (6) Exact dominant & accent color palette and surface textures, (7) Exact background objects and environment.';

    const arInstruction =
      aspectRatio !== 'auto'
        ? `Explicitly include aspect ratio framing (${aspectRatio}) naturally in the composition description.`
        : detectedOrientation
          ? `Match the reference image's natural framing: ${detectedOrientation}.`
          : '';

    const promptText = [
      'Your task is HIGH-FIDELITY reverse-engineering (~85%+ visual match to the uploaded reference image) so regenerating the image in Google Flow (Imagen) or Adobe Firefly reproduces the SAME subject, layout, framing, lighting, colors, background, and medium — NOT a loose reinterpretation.',
      'STEP 1 — Fill "visualAudit" with a strictly literal pixel-by-pixel inventory BEFORE writing prompts. Never skip visible details or guess unseen elements.',
      'STEP 2 — Write two ready-to-paste, faithful prompts based STRICTLY on your visualAudit:',
      '  - "googleFlow": Natural-language, ultra-faithful descriptive paragraph optimized for Google Flow / Imagen 3. Lead with exact medium and main subject, then exact pose/clothing/materials, spatial left/center/right & foreground/background arrangement, camera angle/shot size, lighting direction & quality, exact color tones, and textures. Explicitly include at the end: no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text.',
      '  - "adobeFirefly": Clean commercial stock phrasing optimized for Adobe Firefly with the SAME ~85%+ layout, subject, color, lighting, and style fidelity. Explicitly include at the end: no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text.',
      'STRICT COPYRIGHT, SAFETY & ANTI-HALLUCINATION RULES:',
      '  - MANDATORY IN BOTH PROMPTS: Explicitly forbid human faces, identifiable people, brand names, logos, trademarks, celebrity names, artist names, copyrighted characters/elements, watermarks, and readable text. If any human appears in the reference image, frame them anonymously from behind, silhouette, or cropped hands/body without any identifiable facial features.',
      '  - Do NOT invent extra people, animals, logos, readable text, weather, neon lights, dramatic clouds, flowers, props, or backgrounds that are not clearly in the image.',
      '  - Do NOT use empty buzzwords or fluff ("masterpiece", "8k", "4k", "ultra realistic", "hyperdetailed", "trending on artstation", "award-winning", "stunning", "breathtaking", "photorealistic perfection").',
      '  - If the image has plain/minimal/clean background or negative space, state that explicitly (e.g., "isolated on a clean solid white background" or "soft uncluttered beige wall on the right").',
      '  - If signage/labels/text are visible in the reference image, replace them with clean blank unbranded surfaces (never quote readable text, brand marks, or words).',
      '  - IGNORE stock preview watermarks, diagonal logos, and ID overlays (e.g., "Adobe Stock", "Shutterstock", "iStock", file numbers) — never include watermarks in either prompt.',
      '  - NEVER substitute vague generic phrases like "abstract editorial composition" when a concrete subject is visible; explicitly describe every visible garment/accessory, fabric texture, stripe/pattern color order, button/trim count, and exact isolated or environmental background (while omitting identifiable faces, brands, logos, or readable text).',
      '  - Preserve exact object counts (e.g., "two ceramic mugs", "three unbranded boxes", "a single red apple", "three white icing buttons").',
      styleGuidance,
      arInstruction,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await callGeminiWithFailover(userKeys, (ai) =>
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
            text: promptText,
          },
        ],
        store: false,
        generation_config: { temperature: 0.1 },
        system_instruction:
          'You are a precision visual reverse-engineer for Google Flow (Imagen) and Adobe Firefly. Your #1 goal is faithful recreation of composition, lighting, colors, objects, and style while keeping EVERY generated prompt 100% copyright-safe: explicitly forbid human faces, identifiable people, brands, logos, trademarks, copyrighted characters, watermarks, and readable text inside both googleFlow and adobeFirefly outputs.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              visualAudit: {
                type: 'object',
                properties: {
                  subjectAndCount: { type: 'string' },
                  poseExpressionClothing: { type: 'string' },
                  layoutAndCamera: { type: 'string' },
                  lightingAndAtmosphere: { type: 'string' },
                  backgroundAndProps: { type: 'string' },
                  colorPalette: { type: 'string' },
                  mediumAndStyle: { type: 'string' },
                },
                required: [
                  'subjectAndCount',
                  'poseExpressionClothing',
                  'layoutAndCamera',
                  'lightingAndAtmosphere',
                  'backgroundAndProps',
                  'colorPalette',
                  'mediumAndStyle',
                ],
              },
              googleFlow: { type: 'string' },
              adobeFirefly: { type: 'string' },
            },
            required: ['visualAudit', 'googleFlow', 'adobeFirefly'],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '';
    const parsed = parseJsonSafe<{ googleFlow?: string; adobeFirefly?: string }>(rawText);

    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'prompt',
      delta: 1,
    });
    if (!commitRes.ok) return;
    const rawGoogleFlow = String(parsed.googleFlow || '').trim();
    const rawAdobeFirefly = String(parsed.adobeFirefly || '').trim();
    const promptsPayload = {
      prompts: {
        googleFlow: rawGoogleFlow ? ensureCopyrightSafePrompt(rawGoogleFlow, 1200) : '',
        adobeFirefly: rawAdobeFirefly ? ensureCopyrightSafePrompt(rawAdobeFirefly, 1200) : '',
      },
    };
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'prompt',
        payload: promptsPayload,
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      ...promptsPayload,
      quota: buildQuotaResponsePayload(
        quota,
        'prompt',
        quota.limits.freeDailyPromptLimit,
        updatedUsage,
        bypassActivity
      ),
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side Pre-Submission AI Visual Rejection Scan (optional, uses built-in key OR user's own key)
app.post('/api/ai/rejection-scan', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'checker');
    if (!quota.allowed) return;

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      title?: unknown;
      keywords?: unknown;
      platform?: unknown;
      assetType?: unknown;
      containsGenerativeAI?: unknown;
      forcePrompt?: unknown;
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
        message: 'সঠিক JPG অথবা PNG প্রিভিউ ইমেজ দিন।',
      });
      return;
    }

    const title = String(body.title || '').trim().slice(0, 300);
    const keywords = String(body.keywords || '').trim().slice(0, 2000);
    const platform = String(body.platform || 'adobe').trim().slice(0, 32);
    const assetType =
      body.assetType === 'vector_pack'
        ? 'Vector Icon Pack'
        : body.assetType === 'video'
          ? 'Stock Video Frame'
          : 'Photo/AI Image';
    const containsGenerativeAI = Boolean(body.containsGenerativeAI);
    const forcePrompt = Boolean(body.forcePrompt);

    const promptText = [
      `You are reviewing a real stock submission for ${platform} (${assetType}, Generative AI declared: ${containsGenerativeAI ? 'Yes' : 'No'}).`,
      `Provided Title: ${title || '(none provided)'}`,
      `Provided Keywords: ${keywords || '(none provided)'}`,
      'Perform a REAL, STRICT, HONEST senior stock-agency moderator audit (Adobe Stock, Shutterstock, Freepik acceptance standards). Do NOT rubber-stamp images as safe — most rejected stock files fail on subtle real flaws, AI telltales, weak commercial value, or metadata problems.',
      'Carefully inspect EVERY pixel area and check ALL 7 criteria:',
      '1. Artifacts, Anatomy & AI Telltales (artifactsFound): Check hands/fingers, faces/eyes/teeth/ears, hair merging, limbs, crooked/melted geometry, impossible perspective or reflections, unnatural plastic/waxy skin or textures, repeating grid/clone patterns, soft focus/blur, heavy noise, chroma artifacts, over-sharpening halos, blown highlights, crushed shadows, or flat/muddy lighting. List every real flaw you see with where it appears in the image.',
      '2. Text Quality (textQualityIssues): Check ALL letters, signage, labels, screens, packaging, or UI text for garbled AI glyphs, spelling errors, or fake gibberish text.',
      '3. Logos, Trademarks, Watermarks & IP (visibleBrandsOrCharacters): Check for visible brand logos, distinctive trademarked product designs (phones, cars, shoes, apparel, beverage bottles), watermarks, or copyrighted characters.',
      '4. Model / Property Release Risks (releaseRisks): Flag clearly recognizable human faces/people, tattoos, famous landmarks, or distinctive private interiors/artworks that require a release.',
      '5. Title & Keyword Audit (metadataMismatch): If Title/Keywords were provided, strictly check if they accurately match the visible image, whether key visible subjects are missing, whether irrelevant/misleading/spam words exist, or whether the title is vague/generic/stuffed. If Title and Keywords were NOT provided, note briefly in summary that metadata should be added.',
      '6. Overall Stock Verdict (verdict):',
      '   - "pass": Truly crisp, clean, commercially useful, zero logos/artifacts/garbled text, good lighting/composition, accurate metadata.',
      '   - "borderline": Minor caution items (slight softness, busy background, missing release caution, minor metadata mismatch, mild AI look, or mediocre commercial appeal).',
      '   - "likely_reject": Clear rejection risk (AI artifacts, extra/weird fingers, warped face, visible blur/noise, blown/bad exposure, garbled text, logo/trademark/watermark, or severe title/keyword mismatch).',
      '7. Realistic Risk Score (scoreAdjustment integer 0 to 90):',
      '   - 0 to 20: Genuinely clean commercial quality, safe to submit.',
      '   - 26 to 49: Noticeable caution issues (borderline review needed).',
      '   - 50 to 70: Strong rejection risk (clear quality/AI flaw, release issue, or serious metadata mismatch).',
      '   - 71 to 90: Almost certain rejection (severe distorted anatomy, garbled text, visible brand logo/watermark, heavy blur/artifacts, or Shutterstock AI violation).',
      'Write a concise, honest, specific "summary" explaining WHY it passed or could be rejected (mention actual visible details from the image!). Use plain, direct language.',
      '8. Similar Content Rejection Likelihood (similarContentRisk): Honestly estimate how likely Adobe Stock / Shutterstock / Freepik are to reject THIS image as "Similar Content" (or oversaturated/generic duplicate). Judge based on real market saturation, cliché stock/AI composition, overused subject/pose/lighting, generic AI aesthetic (e.g. glossy neon waves, plain glowing tech brains, standard smiling business handshake, generic coffee+laptop flat-lay, plain white-bg cliché icons, repetitive sunset/bokeh portraits), and lack of distinctive storytelling:',
      '   - likelihood "low" (percent 0 to 34): Fresh, specific, authentic angle, uncommon setting or genuine visual storytelling — unlikely to trigger Similar Content.',
      '   - likelihood "medium" (percent 35 to 64): Fairly common stock concept; stands a chance if sharp, but benefits from a more distinctive angle, prop, or mood.',
      '   - likelihood "high" (percent 65 to 100): Heavily oversaturated stock or AI cliché with high chance of Similar Content rejection.',
      '   - reason: 1 short, honest sentence referencing what is visibly shown (why it feels unique OR saturated on stock sites).',
      '   - tip: 1 short practical tip to differentiate it (angle, crop, color mood, real-world detail, or framing).',
      forcePrompt
        ? '9. alternativePrompt (REQUIRED): Using this exact image as a visual reference, write ONE complete, fresh, unique, rejection-passing prompt that preserves the commercial niche/subject appeal while upgrading lighting, composition, camera angle, framing, and background simplicity so it looks distinctly original and passes strict stock moderation. Explicitly include in the prompt: no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text, plus tack-sharp focus, clean lighting, and zero AI artifacts or blur.'
        : '9. alternativePrompt: If verdict is NOT "pass" OR scoreAdjustment >= 26, look closely at this uploaded image as a visual reference and write ONE complete, fresh, unique, rejection-passing prompt (preserve niche appeal, change angle/lighting/framing/details to be original and clean, tack-sharp focus, generous copy space, zero blur/artifacts, and explicitly include: no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text). Return "" ONLY if verdict is "pass" AND scoreAdjustment < 26.',
      'Be honest and grounded strictly in what is visible in the image — never fabricate invisible defects, but never ignore real quality, AI-look, release, IP, saturation, or metadata weaknesses.',
    ].join('\n');

    const interaction = await callGeminiWithFailover(userKeys, (ai) =>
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
            text: promptText,
          },
        ],
        store: false,
        system_instruction:
          'You are a strict senior stock photography and AI-asset quality reviewer at Adobe Stock and Shutterstock. Be accurate, honest, and specific about visible flaws, AI artifacts, lighting/focus quality, commercial viability, release risks, IP, and metadata accuracy.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              verdict: {
                type: 'string',
                enum: ['pass', 'borderline', 'likely_reject'],
              },
              artifactRisk: {
                type: 'string',
                enum: ['none', 'low', 'medium', 'high'],
              },
              artifactsFound: { type: 'array', items: { type: 'string' } },
              visibleBrandsOrCharacters: { type: 'array', items: { type: 'string' } },
              textQualityIssues: { type: 'array', items: { type: 'string' } },
              releaseRisks: { type: 'array', items: { type: 'string' } },
              metadataMismatch: { type: 'array', items: { type: 'string' } },
              suggestedFixes: { type: 'array', items: { type: 'string' } },
              scoreAdjustment: { type: 'integer' },
              alternativePrompt: { type: 'string' },
              similarContentRisk: {
                type: 'object',
                properties: {
                  likelihood: { type: 'string', enum: ['low', 'medium', 'high'] },
                  percent: { type: 'integer' },
                  reason: { type: 'string' },
                  tip: { type: 'string' },
                },
                required: ['likelihood', 'percent', 'reason', 'tip'],
              },
            },
            required: [
              'summary',
              'verdict',
              'artifactRisk',
              'artifactsFound',
              'visibleBrandsOrCharacters',
              'textQualityIssues',
              'releaseRisks',
              'metadataMismatch',
              'suggestedFixes',
              'scoreAdjustment',
              'alternativePrompt',
              'similarContentRisk',
            ],
          },
        },
      })
    );

    const rawText = interaction.output_text?.trim() || '{}';
    const parsed = parseJsonSafe<{
      summary?: string;
      verdict?: string;
      artifactRisk?: string;
      artifactsFound?: unknown;
      visibleBrandsOrCharacters?: unknown;
      textQualityIssues?: unknown;
      releaseRisks?: unknown;
      metadataMismatch?: unknown;
      suggestedFixes?: unknown;
      scoreAdjustment?: unknown;
      alternativePrompt?: unknown;
      similarContentRisk?: {
        likelihood?: unknown;
        percent?: unknown;
        reason?: unknown;
        tip?: unknown;
      };
    }>(rawText);

    const toStringArray = (val: unknown): string[] =>
      Array.isArray(val)
        ? val
            .map((x) => String(x || '').trim())
            .filter(Boolean)
            .slice(0, 8)
        : [];

    const rawVerdict = String(parsed.verdict || '').toLowerCase();
    const rawRisk = String(parsed.artifactRisk || 'none').toLowerCase();
    const artifactRisk: 'none' | 'low' | 'medium' | 'high' =
      rawRisk === 'high' || rawRisk === 'medium' || rawRisk === 'low' ? rawRisk : 'none';
    const rawAdj = Number(parsed.scoreAdjustment);
    const scoreAdjustment = Number.isFinite(rawAdj)
      ? Math.max(0, Math.min(90, Math.round(rawAdj)))
      : 0;
    const verdict: 'pass' | 'borderline' | 'likely_reject' =
      rawVerdict === 'likely_reject' || rawVerdict === 'borderline' || rawVerdict === 'pass'
        ? rawVerdict
        : scoreAdjustment >= 50
          ? 'likely_reject'
          : scoreAdjustment >= 26
            ? 'borderline'
            : 'pass';
    const rawAlternativePrompt = String(parsed.alternativePrompt || '').trim();
    const alternativePrompt = rawAlternativePrompt
      ? ensureCopyrightSafePrompt(rawAlternativePrompt, 1400)
      : '';
    const rawSim = parsed.similarContentRisk;
    const rawSimPct = Number(rawSim?.percent);
    const simPercent = Number.isFinite(rawSimPct)
      ? Math.max(0, Math.min(100, Math.round(rawSimPct)))
      : 0;
    const rawSimLevel = String(rawSim?.likelihood || '').toLowerCase();
    const simLikelihood: 'low' | 'medium' | 'high' =
      rawSimLevel === 'high' || rawSimLevel === 'medium' || rawSimLevel === 'low'
        ? rawSimLevel
        : simPercent >= 65
          ? 'high'
          : simPercent >= 35
            ? 'medium'
            : 'low';
    const similarContentRisk = rawSim
      ? {
          likelihood: simLikelihood,
          percent: simPercent,
          reason: String(rawSim.reason || '').trim().slice(0, 260),
          tip: String(rawSim.tip || '').trim().slice(0, 220),
        }
      : undefined;

    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'checker',
      delta: 1,
    });
    if (!commitRes.ok) return;
    const scanPayload = {
      scan: {
        checkedAt: new Date().toISOString(),
        summary: String(parsed.summary || 'Visual QA scan completed.').trim(),
        verdict,
        artifactRisk,
        artifactsFound: toStringArray(parsed.artifactsFound),
        visibleBrandsOrCharacters: toStringArray(parsed.visibleBrandsOrCharacters),
        textQualityIssues: toStringArray(parsed.textQualityIssues),
        releaseRisks: toStringArray(parsed.releaseRisks),
        metadataMismatch: toStringArray(parsed.metadataMismatch),
        suggestedFixes: toStringArray(parsed.suggestedFixes),
        scoreAdjustment,
        alternativePrompt,
        ...(similarContentRisk ? { similarContentRisk } : {}),
      },
    };
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'checker',
        payload: scanPayload,
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      ...scanPayload,
      quota: buildQuotaResponsePayload(
        quota,
        'checker',
        quota.limits.freeDailyCheckerLimit,
        updatedUsage,
        bypassActivity
      ),
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side 4K Seamless Motion Scene Generator (supports Image-to-Motion & Text-to-Motion)
app.post('/api/ai/motion-scene', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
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
      request_id?: unknown;
      prompt?: unknown;
      original_prompt?: unknown;
      notes?: unknown;
      imageBase64?: unknown;
      mimeType?: unknown;
      variationHint?: unknown;
      artStyle?: unknown;
      artStyleLocked?: unknown;
      avoidArtStyles?: unknown;
      avoidStyleModes?: unknown;
      avoidLightings?: unknown;
      avoidFramings?: unknown;
      avoidColorGrades?: unknown;
      avoidMotionVectors?: unknown;
      avoidBgAngles?: unknown;
      lastBgType?: unknown;
      avoidPaletteKeys?: unknown;
      recentVectorSigs?: unknown;
      avoidCameraModes?: unknown;
    };

    const requestedArtStyle = normalizeMotionArtStyle(body.artStyle);
    const artStyleLocked = body.artStyleLocked === true;
    const clientAvoidArtStyles: MotionArtStyle[] = Array.isArray(body.avoidArtStyles)
      ? body.avoidArtStyles.filter(
          (s): s is MotionArtStyle => typeof s === 'string' && ALL_MOTION_ART_STYLES.includes(s as MotionArtStyle)
        )
      : [];
    const clientAvoidStyleModes: MotionStyleModeId[] = Array.isArray(body.avoidStyleModes)
      ? body.avoidStyleModes.filter(
          (s): s is MotionStyleModeId =>
            typeof s === 'string' && ALL_MOTION_STYLE_MODE_IDS.includes(s as MotionStyleModeId)
        )
      : [];
    const clientAvoidLightings: string[] = Array.isArray(body.avoidLightings)
      ? body.avoidLightings.filter((s): s is string => typeof s === 'string').slice(0, 12)
      : [];
    const clientAvoidFramings: string[] = Array.isArray(body.avoidFramings)
      ? body.avoidFramings.filter((s): s is string => typeof s === 'string').slice(0, 12)
      : [];
    const clientAvoidColorGrades: string[] = Array.isArray(body.avoidColorGrades)
      ? body.avoidColorGrades.filter((s): s is string => typeof s === 'string').slice(0, 12)
      : [];
    const validMotionVectorIds = new Set<string>(MOTION_VECTOR_SPECS.map((m) => m.id));
    const clientAvoidMotionVectors: MotionVectorId[] = Array.isArray(body.avoidMotionVectors)
      ? body.avoidMotionVectors.filter(
          (v): v is MotionVectorId => typeof v === 'string' && validMotionVectorIds.has(v)
        )
      : [];
    const clientAvoidBgAngles: number[] = Array.isArray(body.avoidBgAngles)
      ? body.avoidBgAngles.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 16)
      : [];
    const clientLastBgType: 'linear' | 'radial' | undefined =
      body.lastBgType === 'linear' || body.lastBgType === 'radial' ? body.lastBgType : undefined;
    const rawRequestId =
      typeof body.request_id === 'string' ? body.request_id.trim().slice(0, 80) : '';
    const requestId =
      rawRequestId && /^[a-zA-Z0-9_-]{8,80}$/.test(rawRequestId)
        ? rawRequestId
        : generateMotionRequestId();
    const clientAvoidPaletteKeys: string[] = Array.isArray(body.avoidPaletteKeys)
      ? body.avoidPaletteKeys.filter((k): k is string => typeof k === 'string').slice(0, 24)
      : [];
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
          .filter((a): a is MotionArchetype => typeof a === 'string' && ALL_MOTION_ARCHETYPES.includes(a as MotionArchetype))
          .slice(0, 8)
      : [];
    const recentTitles = Array.isArray(body.recentTitles)
      ? body.recentTitles.filter((t): t is string => typeof t === 'string').slice(0, 12)
      : [];
    const clientVectorSigs: VectorSceneSignature[] = Array.isArray(body.recentVectorSigs)
      ? body.recentVectorSigs
          .filter((s): s is VectorSceneSignature => Boolean(s && typeof s === 'object' && typeof (s as VectorSceneSignature).elementKey === 'string'))
          .slice(0, 30)
      : [];
    const clientAvoidCams: VectorCameraMode[] = Array.isArray(body.avoidCameraModes)
      ? body.avoidCameraModes.filter(
          (m): m is VectorCameraMode => typeof m === 'string' && ALL_VECTOR_CAMERA_MODES.includes(m as VectorCameraMode)
        )
      : [];
    const reqUid = req.authUser?.uid || 'anon';
    const clientNonce = Math.abs(Math.floor(Number(body.nonce) || 0));
    const rawBodyPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const prompt = rawBodyPrompt.slice(0, 4000);
    const originalPrompt =
      typeof body.original_prompt === 'string' && body.original_prompt.trim()
        ? body.original_prompt.trim()
        : rawBodyPrompt;
    const integrityCheck = verifyPromptIntegrity(originalPrompt, prompt);
    const promptSpec = extractPromptIntegritySpec(prompt);
    const notes = String(body.notes || '').trim().slice(0, 1000);
    const variationHint = String(body.variationHint || '').trim().slice(0, 200);

    const promptHash = computePromptHash(prompt);
    const samePromptDivHistory = recentPerPromptDiversificationMap.get(promptHash) ?? [];
    const globalDivHistory = recentGlobalDiversificationRecords.slice(0, 48);

    // Cross-user global anti-similar ledger snapshot (ALL users, most recent first)
    const globalRecent = recentGlobalMotionSignatures.slice(0, 48);
    const combinedRecentVectorSigs: VectorSceneSignature[] = [
      ...clientVectorSigs,
      ...globalRecent.map((s) => s.vectorSig).filter((s): s is VectorSceneSignature => Boolean(s)),
    ].slice(0, 40);

    // Build strictly isolated, multi-style rotated diversification blueprint
    // (respecting ALL explicit user prompt locks!)
    let activeBlueprint: DiversificationBlueprint = buildDiversificationBlueprint({
      prompt,
      requestId,
      nonce: clientNonce,
      uid: reqUid,
      attempt: 1,
      requestedArtStyle,
      artStyleLocked,
      samePromptHistory: samePromptDivHistory,
      globalHistory: globalDivHistory,
      clientHistory: {
        avoidStyleModes: clientAvoidStyleModes,
        avoidArtStyles: clientAvoidArtStyles,
        avoidCameraModes: clientAvoidCams,
        avoidLightings: clientAvoidLightings,
        avoidFramings: clientAvoidFramings,
        avoidColorGrades: clientAvoidColorGrades,
        avoidMotionVectors: clientAvoidMotionVectors,
        avoidBgAngles: clientAvoidBgAngles,
        lastBgType: clientLastBgType,
      },
      avoidCameraModes: clientAvoidCams,
      avoidArtStyles: clientAvoidArtStyles,
      recentVectorSigs: combinedRecentVectorSigs,
      promptSpec,
    });

    const creativeSeed = activeBlueprint.seed;
    const globalAvoidTitles = Array.from(
      new Set([...recentTitles, ...globalRecent.slice(0, 18).map((s) => s.title)])
    ).slice(0, 20);
    const globalAvoidPaletteKeys = Array.from(
      new Set(globalRecent.slice(0, 20).map((s) => s.paletteKey))
    );
    const globalRecentArchCounts = new Map<MotionArchetype, number>();
    for (const s of globalRecent.slice(0, 24)) {
      globalRecentArchCounts.set(s.archetype, (globalRecentArchCounts.get(s.archetype) || 0) + 1);
    }
    const explicitPromptArch = mode === 'text' && hasExplicitPromptArchetype(prompt);
    const lockedArchetype: MotionArchetype | null =
      archetypePreference || (explicitPromptArch ? detectArchetypeFromText(prompt, creativeSeed) : null);

    // Assign a guaranteed non-colliding executive commercial blueprint across ALL users
    const combinedAvoidArchetypes = Array.from(
      new Set<MotionArchetype>([
        ...avoidArchetypes,
        ...globalRecent.slice(0, 6).map((s) => s.archetype),
      ])
    );
    let assignedArchetype: MotionArchetype;
    if (lockedArchetype) {
      assignedArchetype = lockedArchetype;
    } else {
      const leastUsed = ALL_MOTION_ARCHETYPES
        .filter((a) => !combinedAvoidArchetypes.includes(a))
        .sort((a, b) => (globalRecentArchCounts.get(a) || 0) - (globalRecentArchCounts.get(b) || 0));
      const pool = leastUsed.length > 0 ? leastUsed : ALL_MOTION_ARCHETYPES;
      assignedArchetype = pool[creativeSeed % pool.length];
    }

    const usedVariantsForArch = new Set(
      globalRecent.filter((s) => s.archetype === assignedArchetype).slice(0, 6).map((s) => s.layoutVariant % 8)
    );
    const freeVariants = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => !usedVariantsForArch.has(v));
    const assignedVariant =
      freeVariants.length > 0
        ? freeVariants[creativeSeed % freeVariants.length]
        : creativeSeed % 8;

    const combinedAvoidPaletteKeys = Array.from(
      new Set<string>([
        ...clientAvoidPaletteKeys,
        ...samePromptDivHistory.map((h) => h.palette_key || '').filter(Boolean),
        ...combinedRecentVectorSigs
          .slice(0, 12)
          .map((s) => paletteFamilyKey(s.bgColors.length >= 4 ? s.bgColors : [...s.bgColors, s.bgColors[0] || '#0b1220', s.bgColors[1] || '#1e293b'])),
        ...globalAvoidPaletteKeys,
      ])
    ).slice(0, 32);

    const assignedPalette = pickLuxuryCommercialPalette(prompt, creativeSeed, combinedAvoidPaletteKeys);
    const assignedPaletteName =
      LUXURY_COMMERCIAL_PALETTES.find((p) => paletteFamilyKey(p.colors) === paletteFamilyKey(assignedPalette))?.label ||
      'Bespoke Studio Harmony';

    // Sync blueprint style/camera/gradient axes cleanly with existing vector pipeline variables
    const recentArtStyles = Array.from(
      new Set<MotionArtStyle>([
        ...samePromptDivHistory.map((h) => h.art_style),
        ...clientAvoidArtStyles.slice(0, 4),
        ...combinedRecentVectorSigs.slice(0, 4).map((s) => s.artStyle),
      ])
    );
    const artStyle: MotionArtStyle = activeBlueprint.art_style;
    const artStyleMeta =
      MOTION_ART_STYLES.find((s) => s.id === artStyle) || MOTION_ART_STYLES[0];

    const usedAngles = globalRecent.slice(0, 12).map((s) => s.backgroundAngleDeg);
    const assignedAngleDeg = activeBlueprint.bg_angle_deg;
    const assignedCopyOptions: CopySpaceSide[] = ['left', 'right', 'none', 'center'];
    const assignedCopySpace: CopySpaceSide =
      requestedCopySpace || assignedCopyOptions[(creativeSeed >> 3) % assignedCopyOptions.length];
    const assignedRollDeg = activeBlueprint.camera_roll_deg;
    const assignedPolygonSides = 3 + (creativeSeed % 8);
    const assignedDepthLayers = 3 + (creativeSeed % 2);
    const assignedLighting = activeBlueprint.lighting_profile;
    const blockedCamModes = new Set<VectorCameraMode>([
      ...samePromptDivHistory.slice(0, 7).map((h) => h.camera_mode),
      ...clientAvoidCams.slice(0, 7),
      ...combinedRecentVectorSigs.slice(0, 7).map((s) => s.cameraMode),
    ]);
    const assignedCameraMode: VectorCameraMode = activeBlueprint.camera_mode;
    const recentVectorAngles = [
      ...samePromptDivHistory.slice(0, 12).map((h) => h.bg_angle_deg),
      ...usedAngles,
      ...combinedRecentVectorSigs.slice(0, 12).map((s) => s.bgAngleDeg),
    ];
    const assignedVecAngle = activeBlueprint.bg_angle_deg;
    const assignedBgType: 'linear' | 'radial' = activeBlueprint.bg_type;
    const assignedFraming = activeBlueprint.framing_profile;
    const assignedDriftX = activeBlueprint.camera_drift_x;
    const assignedDriftY = activeBlueprint.camera_drift_y;
    const assignedZoom = activeBlueprint.camera_zoom;
    const recentElementCombos = Array.from(
      new Set(combinedRecentVectorSigs.slice(0, 6).map((s) => s.elementKey).filter(Boolean))
    );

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

      const wantsVectorScene = !(mode === 'image' && visualMatch === 'exact');
      const hasSemanticColorOrMood = mode === 'image' || promptHasSemanticColorOrMood(prompt);
      const recentBlueprintSummaries = summarizeRecentSceneBlueprints(combinedRecentVectorSigs);
      const vectorGuideLines = wantsVectorScene
        ? [
            `ART STYLE: ${artStyleMeta.label} — ${artStyleMeta.promptHint}`,
            'You are designing an ADOBE STOCK & SHUTTERSTOCK APPROVAL-READY, BESPOKE, 100% PROMPT-FAITHFUL 4K seamless-loop motion artwork on a 1920x1080 coordinate canvas (x: 0..1920, y: 0..1080).',
            'CRITICAL FIDELITY & COMMERCIAL QUALITY RULES:',
            '1. Read EVERY noun, adjective, subject, time of day, weather, light source, material, and motion cue in the user prompt slowly and thoroughly before composing. Illustrate ALL requested elements faithfully — ZERO off-prompt hallucinations.',
            '2. NEVER insert unrequested elements! Do NOT add trees/buildings/roads into space or underwater scenes, and do NOT add generic rivers/jetties/suns/mountains unless the prompt implies them.',
            '3. Group your 14 to 24 high-impact elements (ordered back-to-front for rich 2.5D depth) into 3 to 5 clear, prompt-specific "layer" names (e.g. "Sky & Distant Glow", "Midground Atmosphere", "Hero Focal Subjects", "Foreground FX" — list the ordered names in vectorScene.layers).',
            '4. Every scene MUST include at least 4 animated/kinetic elements (via anim: {kind, ampX, ampY, ampDeg, ampOpacity, ampScale, cycles:1..4} or kinetic weather/light/wave types) and multi-stop depth gradients so the 4K loop feels alive, luminous, and balanced.',
            '5. Every element may include: layer, label, blendMode ("source-over"|"screen"|"lighter"|"multiply"|"overlay"), fill, gradTo, gradDir ("v"|"h"|"r"), sideColor, accentColor, colors (array of #RRGGBB), stroke, strokeWidth, opacity (0..1), glow (0..1), glowColor, anim ({kind, ampX, ampY, ampDeg, ampOpacity, ampScale, cycles:1..4}).',
            'AVAILABLE HIGH-CLASS PROCEDURAL & GEOMETRIC ELEMENT TYPES:',
            '- Sky & Atmospheric: "sun" (cx,cy,r,fill,gradTo,glowColor), "moon" (cx,cy,r,fill,shape:"full"|"crescent",sideColor,glowColor), "rays" (cx,cy,r,count,spreadDeg,angleDeg,fill,blendMode:"screen"), "stars" (count,h,fill), "aurora" (y,h,count,fill,gradTo,accentColor,blendMode:"screen"), "cloud" (cx,cy,rx,ry,fill,opacity), "fogBand" (x,y,w,h,fill,opacity), "lightning" (cx,y,fill)',
            '- Environments & Surfaces: "water" (x,y,w,h,fill,gradTo,accentColor,sunX,rippleCount), "wetRoad" (x,y,w,h,fill,gradTo,sideColor,colors:[neon reflection hexes],speed,direction), "grid" (y,stroke,count,speed), "mountainRange" (x,y,w,h,count,fill,sideColor,accentColor(snow)), "mountain" (x,y,w,h,fill,sideColor), "pineRow" (x,y,w,h,count,fill,sideColor,treeStyle:"pine"|"round"), "tree" (cx,y,h,fill,sideColor,treeStyle)',
            '- Architecture & Urban: "cityRow" (x,y,w,h,count,fill,gradTo,sideColor,accentColor(windows),litRatio), "building" (x,y,w,h,fill,gradTo,sideColor,accentColor,cols,rows,litRatio,antenna), "jetty" (x,y,w,h,fill,sideColor,accentColor,pilingCount,pilingHeight,railing), "neonSign" (x,y,w,h,stroke(neon),accentColor,rx,glow:1)',
            '- Hero Subjects & Motion: "umbrellaPerson" (cx,y,h,accentColor(umbrella),sideColor(coat),direction:-1|1,speed:1..2), "vehicle" (cx,y,w,h,fill,accentColor(headlight),glowColor(taillight),direction:-1|1,speed:1..3), "boat" (cx,cy,rx,ry,fill,accentColor), "bird" (cx,cy,rx,ry,fill), "card" (x,y,w,h,rx,fill,stroke,accentColor,cols), "helix" (cx,cy,w,amp,count,fill,accentColor,speed), "ringOrbit" (cx,cy,rx,ry,count,stroke,accentColor,rotateDeg,speed), "waveRibbon" (y,h,amp,freq,fill,gradTo,accentColor(glow edge),shape:"ribbon"|"fill",speed)',
            '- Weather & FX: "rain" (count:80..180,fill,angleDeg:12..25,size:35..75,speed:2..3,opacity), "snow" (count,fill,size,speed), "steam" (cx,cy,r,h,count,fill,speed,opacity), "smoke" (cx,cy,r,fill,opacity), "bokeh" (count:12..28,colors,size,opacity,blendMode:"screen"), "particles" (count,shape:"dot"|"spark"|"bubble"|"petal"|"leaf"|"diamond"|"firefly"|"dust",colors,size,speed,opacity), "lanterns" (count,fill,glowColor,speed)',
            '- Custom Drawing & Meta-Repeats: "repeat" (x,y,dx,dy,count,shape:"circle"|"rect"|"line",size,h,amp,freq,fill,stroke), "rect" (x,y,w,h,rx), "circle" (cx,cy,r), "ellipse" (cx,cy,rx,ry), "line" (x1,y1,x2,y2,stroke,strokeWidth), "polygon" (pts:"x1,y1 x2,y2 ..."), "path" (d: valid SVG path)',
            'DIVERSE COMPOSITION APPROACH (pick ONLY what fits the prompt):',
            '- Rainy neon night street -> dark twilight sky + cityRow + wetRoad (neon reflection colors) + 2-4 neonSign frames + 2-4 umbrellaPerson walking + steam rising from road + rain streaks + bokeh.',
            '- Corporate frosted glass / silk abstract -> rich tonal bg + 3-6 layered waveRibbon (blendMode:"screen") + soft bokeh/particles + subtle grid/cards.',
            '- Sunrise forest / misty peaks -> warm gold/amber sky gradient + rotating rays + mountainRange with snow caps + 2-3 depth pineRow layers + fogBand + drifting dust particles.',
            '- Waterfront / harbor / coast -> sky gradient + sun/moon + clouds/birds + water with ripples aligned to sunX + structures/boats/jetty requested by prompt.',
            '- Space / sci-fi / biotech -> deep cosmic radial bg + stars/aurora + ringOrbit or helix + glowing particles + subtle bokeh (NEVER add trees/buildings/roads).',
            '- ZERO text labels inside artwork! All colors MUST be valid #RRGGBB hex strings with clean Adobe Stock commercial contrast (never muddy/flat).',
            `- MANDATORY UNIQUE VISUAL BLUEPRINT (run seed #${creativeSeed}; DO NOT copy defaults or prior runs):`,
            `  * artStyle: "${artStyleMeta.id}" (deliver unmistakable ${artStyleMeta.label} craft, depth & lighting)`,
            `  * cameraMode: "${assignedCameraMode}" (MUST differ from recent runs${blockedCamModes.size > 0 ? `: avoid ${Array.from(blockedCamModes).join(', ')}` : ''})`,
            `  * bgType: "${assignedBgType}", bgAngleDeg: ${assignedVecAngle} (never hardcode 180)`,
            `  * cameraDriftX: ${assignedDriftX}, cameraDriftY: ${assignedDriftY}, cameraZoom: ${assignedZoom}`,
            `  * Composition & framing: ${assignedFraming}`,
            `  * Lighting & atmospheric polish: ${assignedLighting}`,
            hasSemanticColorOrMood
              ? `  * COLOR STORY (PROMPT-DRIVEN HARMONY): Strictly extract & craft a rich, luminous 4-color #RRGGBB gradient & accent harmony matching the exact prompt colors, time-of-day, weather, and mood. Ensure clear luminance separation between deep shadow, midtone, and crisp highlights (never flatten into dark grey/navy unless requested).`
              : `  * SUGGESTED STUDIO COLOR STORY (${assignedPaletteName}) for generic prompt: bgColors [${assignedPalette.slice(0, 3).join(', ')}], luminous accent ${assignedPalette[3] ?? assignedPalette[2]}. AVOID collapsing into generic dark navy/blue!`,
            ...(recentBlueprintSummaries.length > 0
              ? [
                  '  * RECENT SCENES TO ACTIVELY DIVERGE FROM (every video must look unmistakably original):',
                  ...recentBlueprintSummaries.map((line) => `    - ${line}`),
                ]
              : []),
            ...(recentElementCombos.length > 0
              ? [`  * NEVER repeat these recent element/layer combinations verbatim: ${recentElementCombos.slice(0, 5).join(' || ')}`]
              : []),
            ...buildDiversificationDirectiveLines(activeBlueprint, samePromptDivHistory, globalDivHistory, 1),
            '  * Vary horizon height, focal quadrant, element scale, layer count, and motion rhythm so each prompt feels like an original studio commission.',
          ]
        : [
            'EXACT MATCH mode: output dominant hex palette and concise title/description/matchedElements. Leave vectorScene empty.',
          ];

    const strictAdherenceLines =
      mode === 'text' ? buildStrictPromptAdherenceLines(promptSpec) : [];

    const instructionLines = [
      'You are an award-winning 4K procedural motion-graphics director for Adobe Stock & Shutterstock.',
      ...strictAdherenceLines,
      ...vectorGuideLines,
      mode === 'image'
        ? visualMatch === 'exact'
          ? 'Analyze the reference image palette and mood.'
          : 'Analyze the reference image mood, subjects, layout, lighting, and exact colors, then design a faithful bespoke layered vectorScene closely matching it.'
        : `EXACT USER PROMPT (HIGHEST PRIORITY — illustrate 100% faithfully with ZERO hallucinations or unrequested extras): "${prompt}".`,
      notes ? `Extra direction: ${notes}.` : '',
      variationHint ? `Variation direction (only for unspecified details; NEVER alter prompt facts): ${variationHint}.` : '',
      globalAvoidTitles.length > 0
        ? `Avoid repeating previous titles verbatim: ${globalAvoidTitles.slice(0, 6).join(' | ')}.`
        : '',
      'Return ONLY valid JSON with: title (<=50 chars), description (1 concise sentence), archetype (best tag), palette (3-5 #RRGGBB hex strictly matching prompt colors), promptMatchScore (accurate honest score), matchedElements (4-8 exact drawn elements from the prompt), and vectorScene.',
    ].filter(Boolean);

    const primaryModel = GEMINI_SEARCH_MODEL;
    const contractPalette = hasSemanticColorOrMood
      ? ['#HEX_DEEP_TONE', '#HEX_MID_TONE', '#HEX_KEY_COLOR', '#HEX_ACCENT_GLOW']
      : assignedPalette.slice(0, 4);
    const contractBgColors = hasSemanticColorOrMood
      ? ['#HEX_BG_STOP_1', '#HEX_BG_STOP_2', '#HEX_BG_STOP_3']
      : assignedPalette.slice(0, 3);
    const jsonContractHint = wantsVectorScene
      ? `JSON FORMAT (no markdown fences, compact valid JSON only; replace #HEX_* tokens with real #RRGGBB hex codes): {"title":"<=45 chars","description":"1 sentence","archetype":"${assignedArchetype}","palette":${JSON.stringify(contractPalette)},"promptMatchScore":96,"matchedElements":["obj1","obj2","obj3","obj4"],"vectorScene":{"artStyle":"${artStyleMeta.id}","bgType":"${assignedBgType}","bgAngleDeg":${assignedVecAngle},"bgColors":${JSON.stringify(contractBgColors)},"cameraMode":"${assignedCameraMode}","cameraRollDeg":${assignedRollDeg},"cameraDriftX":${assignedDriftX},"cameraDriftY":${assignedDriftY},"cameraZoom":${assignedZoom},"layers":["Layer 1","Layer 2","Layer 3","Layer 4"],"elements":[{"type":"...","layer":"Layer 1",...}]}}`
      : 'JSON FORMAT (no markdown fences, compact valid JSON only): {"title":"<=45 chars","description":"1 sentence","archetype":"tag","palette":["#hex","#hex","#hex"],"promptMatchScore":95,"matchedElements":["obj1","obj2"]}';

    const buildInputPayload = (extraDirective: string) => {
      const dynamicHint = wantsVectorScene
        ? `JSON FORMAT (no markdown fences, compact valid JSON only; replace #HEX_* tokens with real #RRGGBB hex codes): {"title":"<=45 chars","description":"1 sentence","archetype":"${assignedArchetype}","palette":${JSON.stringify(contractPalette)},"promptMatchScore":96,"matchedElements":["obj1","obj2","obj3","obj4"],"vectorScene":{"artStyle":"${activeBlueprint.art_style}","bgType":"${activeBlueprint.bg_type}","bgAngleDeg":${activeBlueprint.bg_angle_deg},"bgColors":${JSON.stringify(contractBgColors)},"cameraMode":"${activeBlueprint.camera_mode}","cameraRollDeg":${activeBlueprint.camera_roll_deg},"cameraDriftX":${activeBlueprint.camera_drift_x},"cameraDriftY":${activeBlueprint.camera_drift_y},"cameraZoom":${activeBlueprint.camera_zoom},"layers":["Layer 1","Layer 2","Layer 3","Layer 4"],"elements":[{"type":"...","layer":"Layer 1",...}]}}`
        : jsonContractHint;
      return hasImage
        ? [
            {
              type: 'image' as const,
              mime_type: cleanMimeType,
              data: cleanImageBase64,
            },
            {
              type: 'text' as const,
              text: `${instructionLines.join('\n')}${extraDirective ? `\n${extraDirective}` : ''}\n${dynamicHint}`,
            },
          ]
        : `${instructionLines.join('\n')}${extraDirective ? `\n${extraDirective}` : ''}\n${dynamicHint}`;
    };

    const systemInstruction =
      'Output ONLY a single raw valid JSON object (no markdown fences, no commentary). You are a meticulous, cinema-grade 4K Adobe Stock motion-graphics director. Think deeply about the user prompt so every single object, setting, lighting, color story, and motion fits 100% faithfully with rich commercial polish and zero repetitive templates.';

    let rawText = '{}';
    let parsed: Record<string, unknown> = {};
    let generationSource: 'ai_director' | 'procedural_synthesizer' = 'ai_director';
    let attemptCount = 0;
    let lastSimScore = 0;
    let lastFidelityIssues: string[] = [];
    let bestCandidateParsed: Record<string, unknown> | null = null;
    let bestCandidateFidelity = -1;
    let bestCandidateBlueprint = activeBlueprint;
    let lastPromptAudit = auditVectorSceneAgainstPromptSpec(null, promptSpec);
    const MAX_GEN_ATTEMPTS = 3;

    for (let attempt = 1; attempt <= MAX_GEN_ATTEMPTS; attempt++) {
      attemptCount = attempt;
      if (attempt >= 2) {
        // Keep ALL explicit prompt locks intact while rotating only unlocked axes on retry
        activeBlueprint = buildDiversificationBlueprint({
          prompt,
          requestId,
          nonce: clientNonce + attempt * 7919,
          uid: reqUid,
          attempt,
          requestedArtStyle,
          artStyleLocked,
          samePromptHistory: [
            ...samePromptDivHistory,
            {
              request_id: `${requestId}-a${attempt - 1}`,
              seed: activeBlueprint.seed,
              prompt_hash: promptHash,
              applied_style_mode: activeBlueprint.applied_style_mode,
              art_style: activeBlueprint.art_style,
              camera_mode: activeBlueprint.camera_mode,
              lighting_profile: activeBlueprint.lighting_profile,
              framing_profile: activeBlueprint.framing_profile,
              color_grade: activeBlueprint.color_grade,
              motion_vector: activeBlueprint.motion_vector,
              bg_type: activeBlueprint.bg_type,
              bg_angle_deg: activeBlueprint.bg_angle_deg,
              created_at: Date.now(),
            },
          ],
          globalHistory: globalDivHistory,
          avoidCameraModes: clientAvoidCams,
          avoidArtStyles: clientAvoidArtStyles,
          recentVectorSigs: combinedRecentVectorSigs,
          promptSpec,
        });
      }

      const fidelityFixDirective =
        lastFidelityIssues.length > 0
          ? `CRITICAL FIDELITY CORRECTIONS REQUIRED FOR ATTEMPT #${attempt} (FIX EVERY ITEM):\n${lastFidelityIssues
              .map((iss) => `- ${iss}`)
              .join('\n')}`
          : '';
      const retryEscalation =
        attempt >= 2
          ? [
              fidelityFixDirective,
              ...buildDiversificationDirectiveLines(
                activeBlueprint,
                samePromptDivHistory,
                globalDivHistory,
                attempt
              ),
            ]
              .filter(Boolean)
              .join('\n')
          : '';

      try {
        const interaction = await callGeminiWithFailover(
          userKeys,
          (ai) =>
            ai.interactions.create({
              model: primaryModel,
              input: buildInputPayload(retryEscalation),
              store: false,
              generation_config: {
                seed: activeBlueprint.seed % 2147483647,
                thinking_level: 'high',
                max_output_tokens: 6144,
              },
              system_instruction:
                'Output ONLY a single raw valid JSON object (no markdown fences, no commentary). You are a meticulous, zero-hallucination 4K motion-graphics director. Exact adherence to every detail of the user prompt (subjects, quantities, colors, clothing, positions, actions, setting, lighting, camera, speed) has ABSOLUTE PRIORITY over creative flourishes or templates.',
            }),
          { timeoutMs: 55_000, maxAttempts: 1 }
        );
        rawText = interaction.output_text?.trim() || '{}';
        const candidateParsed = parseJsonSafe<Record<string, unknown>>(
          extractJsonBlockFromText(rawText) || rawText
        );

        if (wantsVectorScene) {
          const rawCandidateVs = sanitizeVectorScene(candidateParsed.vectorScene);
          const lockedCandidateVs = rawCandidateVs
            ? enforcePromptLocksOnVectorScene(rawCandidateVs, promptSpec)
            : null;
          const qualityAudit = validateVectorSceneQualityAndFidelity(
            lockedCandidateVs,
            prompt,
            mode,
            visualMatch
          );
          const specAudit = auditVectorSceneAgainstPromptSpec(lockedCandidateVs, promptSpec);
          const combinedIssues = Array.from(
            new Set([...specAudit.issues, ...qualityAudit.issues])
          );
          const combinedScore = Math.round(specAudit.score * 0.65 + qualityAudit.score * 0.35);

          if (lockedCandidateVs && isValidVectorScene(lockedCandidateVs)) {
            if (combinedScore > bestCandidateFidelity) {
              bestCandidateFidelity = combinedScore;
              bestCandidateParsed = { ...candidateParsed, vectorScene: lockedCandidateVs };
              bestCandidateBlueprint = activeBlueprint;
              lastPromptAudit = specAudit;
            }
          }

          if (!specAudit.ok || !qualityAudit.ok) {
            lastFidelityIssues = combinedIssues;
            throw new Error(`STRICT_FIDELITY_FAILED: ${combinedIssues.join(' | ')}`);
          }

          const candElemKey = lockedCandidateVs
            ? getVectorSceneSignature(lockedCandidateVs).elementKey
            : '';
          const gateCheck = evaluateAntiSimilarityGate(
            {
              request_id: requestId,
              seed: activeBlueprint.seed,
              prompt_hash: promptHash,
              applied_style_mode: activeBlueprint.applied_style_mode,
              art_style: lockedCandidateVs?.artStyle ?? activeBlueprint.art_style,
              camera_mode: lockedCandidateVs?.cameraMode ?? activeBlueprint.camera_mode,
              lighting_profile: activeBlueprint.lighting_profile,
              framing_profile: activeBlueprint.framing_profile,
              color_grade: activeBlueprint.color_grade,
              motion_vector: activeBlueprint.motion_vector,
              bg_type: lockedCandidateVs?.bgType ?? activeBlueprint.bg_type,
              bg_angle_deg: lockedCandidateVs?.bgAngleDeg ?? activeBlueprint.bg_angle_deg,
              element_key: candElemKey,
              created_at: Date.now(),
            },
            samePromptDivHistory,
            globalDivHistory,
            { styleLocked: artStyleLocked || promptSpec.lockedAxes.style, lockedAxes: promptSpec.lockedAxes }
          );
          lastSimScore = gateCheck.worstScore;
          if (gateCheck.rejected && attempt < MAX_GEN_ATTEMPTS) {
            console.warn(
              `[motion-scene] Anti-similarity gate rejected attempt ${attempt} (${gateCheck.reasons.join('; ')}), retrying unlocked axes...`
            );
            continue;
          }
          parsed = { ...candidateParsed, vectorScene: lockedCandidateVs };
          lastPromptAudit = specAudit;
          lastFidelityIssues = [];
        } else {
          parsed = candidateParsed;
        }
        generationSource = 'ai_director';
        break;
      } catch (genErr) {
        const errMsg = genErr instanceof Error ? genErr.message : 'unknown';
        console.warn(
          `[motion-scene] Attempt ${attempt}/${MAX_GEN_ATTEMPTS} failed (request_id=${requestId}): ${errMsg}`
        );
      }
    }

    if (!parsed || typeof parsed !== 'object' || (wantsVectorScene && !isValidVectorScene(sanitizeVectorScene(parsed.vectorScene)))) {
      if (bestCandidateParsed && bestCandidateFidelity >= 68) {
        // Use highest-fidelity verified AI attempt rather than any generic fallback
        parsed = bestCandidateParsed;
        activeBlueprint = bestCandidateBlueprint;
        generationSource = 'ai_director';
      } else if (wantsVectorScene && mode === 'text' && prompt.length > 0) {
        // Strict Prompt Adherence Rule #4: NEVER silently return a generic shortcut video when all AI attempts failed!
        res.status(502).json({
          code: 'STRICT_FIDELITY_FAILED',
          request_id: requestId,
          seed: activeBlueprint.seed,
          applied_style_mode: activeBlueprint.applied_style_mode,
          message:
            'প্রম্পটের সাথে ১০০% নির্ভুল মিল নিশ্চিত করা যায়নি। কোনো জেনেরিক ভিডিও দেওয়া হয়নি—অনুগ্রহ করে আবার Generate করুন।',
          fidelity_issues: lastFidelityIssues,
        });
        return;
      } else {
        generationSource = 'procedural_synthesizer';
        const proceduralPalette = pickLuxuryCommercialPalette(
          prompt,
          activeBlueprint.seed,
          combinedAvoidPaletteKeys
        );
        const uniqueVs = enforcePromptLocksOnVectorScene(
          buildUniqueProceduralVectorScene({
            prompt,
            blueprint: activeBlueprint,
            palette: proceduralPalette,
          }),
          promptSpec
        );
        parsed = {
          title: prompt.length > 3 ? `${prompt.slice(0, 32)} · ${activeBlueprint.applied_style_label.split(' ')[0]}` : `Unique ${activeBlueprint.applied_style_label}`,
          description: `Unique 4K ${activeBlueprint.applied_style_label} motion scene for "${prompt || assignedArchetype}" (seed ${activeBlueprint.seed}).`,
          archetype: assignedArchetype,
          palette: proceduralPalette.slice(0, 4),
          promptMatchScore: 90,
          matchedElements: [activeBlueprint.applied_style_label, activeBlueprint.motionVector.label, activeBlueprint.camera_mode, 'Unique Seed'],
          vectorScene: uniqueVs,
        };
      }
    }

    const normalizedInput = {
      ...parsed,
      seed: activeBlueprint.seed,
      request_id: requestId,
      applied_style_mode: activeBlueprint.applied_style_mode,
      layoutVariant: assignedVariant,
      backgroundAngleDeg: activeBlueprint.bg_angle_deg,
      cameraRollDeg: activeBlueprint.camera_roll_deg,
      polygonSides: assignedPolygonSides,
      depthLayers: assignedDepthLayers,
      ...(lockedArchetype ? { archetype: lockedArchetype } : { archetype: parsed.archetype || assignedArchetype }),
      ...(heroSubjectPreference ? { heroSubject: heroSubjectPreference } : {}),
      ...(requestedCopySpace ? { copySpaceSide: requestedCopySpace } : { copySpaceSide: parsed.copySpaceSide || assignedCopySpace }),
      ...(mode === 'image' && visualMatch === 'exact' ? { heroSubject: 'none' } : {}),
    };
    let scene = enrichMotionSceneFromPrompt(
      sanitizeMotionScene(normalizedInput, motionStyle),
      archetypePreference ? '' : prompt,
      mode === 'image' && visualMatch === 'exact'
    );

    // Hard server-side anti-echo guard (STRICTLY preserves all prompt-locked axes!)
    let recordedVectorSig: VectorSceneSignature | undefined;
    let finalPromptIntegrity: PromptIntegritySummary = buildPromptIntegritySummary(
      promptSpec,
      lastPromptAudit,
      integrityCheck.intact
    );
    if (isValidVectorScene(scene.vectorScene)) {
      let bestVs: typeof scene.vectorScene = enforcePromptLocksOnVectorScene(
        {
          ...scene.vectorScene,
          artStyle: promptSpec.lockedAxes.style
            ? promptSpec.style.artStyle || activeBlueprint.art_style
            : artStyleLocked
              ? requestedArtStyle
              : scene.vectorScene.artStyle || artStyleMeta.id,
          cameraMode: promptSpec.lockedAxes.camera
            ? promptSpec.camera.mode || activeBlueprint.camera_mode
            : scene.vectorScene.cameraMode ?? assignedCameraMode,
        },
        promptSpec
      );
      const evalVsSim = (cand: typeof bestVs): number => {
        if (combinedRecentVectorSigs.length === 0) return 0;
        const candSig = getVectorSceneSignature(cand);
        let worst = 0;
        for (const prev of combinedRecentVectorSigs) {
          const s = scoreVectorSceneSimilarity(candSig, prev);
          if (s > worst) worst = s;
        }
        return worst;
      };

      const hasStrictSpatialOrMotionLock =
        promptSpec.lockedAxes.camera ||
        promptSpec.lockedAxes.framing ||
        promptSpec.lockedAxes.speed ||
        promptSpec.lockedAxes.motionDirection;
      let bestSim = evalVsSim(bestVs);
      const mustDiversifyCam =
        !promptSpec.lockedAxes.camera && blockedCamModes.has(bestVs.cameraMode ?? 'orbit');
      const mustDiversifyStyle =
        !artStyleLocked &&
        !promptSpec.lockedAxes.style &&
        recentArtStyles.slice(0, 2).includes(bestVs.artStyle);
      const preservePromptColors =
        mode === 'image' || promptSpec.lockedAxes.color || promptHasSemanticColorOrMood(prompt);

      if (!hasStrictSpatialOrMotionLock && (bestSim >= 42 || mustDiversifyCam || mustDiversifyStyle)) {
        const usedTrialPalettes = [...combinedAvoidPaletteKeys, paletteFamilyKey(bestVs.bgColors)];
        for (let attempt = 0; attempt < 6 && (bestSim >= 40 || attempt === 0); attempt++) {
          const freshPal = !preservePromptColors
            ? pickLuxuryCommercialPalette(
                attempt >= 2 ? '' : prompt,
                creativeSeed + (attempt + 1) * 5381,
                usedTrialPalettes
              )
            : undefined;
          const trial = enforcePromptLocksOnVectorScene(
            diversifyVectorScene(bestVs, creativeSeed + (attempt + 1) * 7919, {
              cameraModes: Array.from(blockedCamModes),
              bgAngles: recentVectorAngles,
              avoidArtStyles: artStyleLocked || promptSpec.lockedAxes.style ? undefined : recentArtStyles,
              artStyle: promptSpec.lockedAxes.style
                ? promptSpec.style.artStyle || undefined
                : artStyleLocked
                  ? requestedArtStyle
                  : undefined,
              paletteOverride: freshPal,
              preserveColors: preservePromptColors,
              flipMirror: !promptSpec.lockedAxes.framing && attempt >= 1,
            }),
            promptSpec
          );
          if (freshPal) usedTrialPalettes.unshift(paletteFamilyKey(freshPal));
          const trialSim = evalVsSim(trial);
          if (attempt === 0 || trialSim < bestSim) {
            bestVs = trial;
            bestSim = trialSim;
          }
        }
      }
      bestVs = enforcePromptLocksOnVectorScene(bestVs, promptSpec);
      const finalSpecAudit = auditVectorSceneAgainstPromptSpec(bestVs, promptSpec);
      finalPromptIntegrity = buildPromptIntegritySummary(
        promptSpec,
        finalSpecAudit,
        integrityCheck.intact
      );
      recordedVectorSig = getVectorSceneSignature(bestVs);
      scene = {
        ...scene,
        palette: bestVs.bgColors.length >= 3 ? bestVs.bgColors.slice(0, 4) : scene.palette,
        vectorScene: bestVs,
        backgroundAngleDeg: bestVs.bgAngleDeg,
        promptMatchScore: finalSpecAudit.score,
        promptIntegrity: finalPromptIntegrity,
      };
    } else if (wantsVectorScene) {
      res.status(502).json({
        code: 'VECTOR_SCENE_FAILED',
        message: 'প্রম্পট অনুযায়ী কাস্টম 4K সিন তৈরি করতে পারেনি। অনুগ্রহ করে আবার Generate করুন অথবা একটু স্পষ্ট প্রম্পট দিন।',
      });
      return;
    } else if (!(mode === 'image' && visualMatch === 'exact') && globalRecent.length > 0) {
      let bestScene = scene;
      let bestScore = scoreMotionSceneAgainstGlobal(scene, globalRecent);
      const allowRotate = !lockedArchetype;
      for (let attempt = 0; attempt < 5 && bestScore >= 46; attempt++) {
        const trial = diversifyMotionScene(bestScene, creativeSeed + (attempt + 1) * 7919, {
          rotateArchetype: allowRotate,
          avoidArchetypes: combinedAvoidArchetypes,
          avoidPaletteKeys: globalAvoidPaletteKeys,
          useLuxuryPalette: true,
        });
        const trialScore = scoreMotionSceneAgainstGlobal(trial, globalRecent);
        if (trialScore < bestScore) {
          bestScore = trialScore;
          bestScene = trial;
        }
      }
      scene = bestScene;
    }

    const finalArtStyle: MotionArtStyle = isValidVectorScene(scene.vectorScene)
      ? scene.vectorScene.artStyle
      : activeBlueprint.art_style;
    const finalCameraMode: VectorCameraMode = isValidVectorScene(scene.vectorScene)
      ? scene.vectorScene.cameraMode ?? activeBlueprint.camera_mode
      : activeBlueprint.camera_mode;
    const finalBgType: 'linear' | 'radial' = isValidVectorScene(scene.vectorScene)
      ? scene.vectorScene.bgType
      : activeBlueprint.bg_type;
    const finalBgAngleDeg = isValidVectorScene(scene.vectorScene)
      ? Math.round(scene.vectorScene.bgAngleDeg) % 360
      : activeBlueprint.bg_angle_deg;

    // Enforce diversification tracking metadata on scene & record in both per-prompt and global ledgers
    const finalDivRecord: DiversificationSignatureRecord = {
      request_id: requestId,
      seed: activeBlueprint.seed,
      prompt_hash: promptHash,
      applied_style_mode: activeBlueprint.applied_style_mode,
      art_style: finalArtStyle,
      camera_mode: finalCameraMode,
      lighting_profile: activeBlueprint.lighting_profile,
      framing_profile: activeBlueprint.framing_profile,
      color_grade: activeBlueprint.color_grade,
      motion_vector: activeBlueprint.motion_vector,
      bg_type: finalBgType,
      bg_angle_deg: finalBgAngleDeg,
      palette_key: paletteFamilyKey(scene.palette),
      element_key: recordedVectorSig?.elementKey,
      title: scene.title,
      created_at: Date.now(),
    };
    const finalGate = evaluateAntiSimilarityGate(
      finalDivRecord,
      samePromptDivHistory,
      globalDivHistory,
      { styleLocked: artStyleLocked }
    );
    const diversificationMeta: MotionDiversificationMeta = {
      request_id: requestId,
      seed: activeBlueprint.seed,
      applied_style_mode: activeBlueprint.applied_style_mode,
      applied_style_label: activeBlueprint.applied_style_label,
      art_style: finalArtStyle,
      camera_mode: finalCameraMode,
      lighting_profile: activeBlueprint.lighting_profile,
      framing_profile: activeBlueprint.framing_profile,
      color_grade: activeBlueprint.color_grade,
      motion_vector: activeBlueprint.motion_vector,
      bg_type: finalBgType,
      bg_angle_deg: finalBgAngleDeg,
      prompt_hash: promptHash,
      style_locked: artStyleLocked || promptSpec.lockedAxes.style,
      attempt_count: attemptCount,
      similarity_score: Math.max(lastSimScore, finalGate.worstScore),
      generated_at: new Date().toISOString(),
      source: generationSource,
      prompt_integrity: finalPromptIntegrity,
    };
    scene = {
      ...scene,
      seed: activeBlueprint.seed,
      request_id: requestId,
      applied_style_mode: activeBlueprint.applied_style_mode,
      diversificationMeta,
      promptIntegrity: finalPromptIntegrity,
    };

    recordDiversificationLedger(finalDivRecord);
    console.info(
      `[motion-scene] request_id=${requestId} seed=${activeBlueprint.seed} applied_style_mode=${activeBlueprint.applied_style_mode} fidelity=${finalPromptIntegrity.fidelity_score} locked=[${finalPromptIntegrity.locked_axes.join(',')}] prompt_hash=${promptHash} camera=${finalCameraMode} motion=${activeBlueprint.motion_vector} bg=${finalBgType}@${finalBgAngleDeg}deg sim=${diversificationMeta.similarity_score} attempts=${attemptCount} source=${generationSource}`
    );

    // Record into global cross-user ring buffer so the NEXT user never receives a similar video
    recordGlobalMotionSignature({
      uid: reqUid,
      archetype: scene.archetype,
      layoutVariant: scene.layoutVariant ?? 0,
      palette: scene.palette,
      paletteKey: paletteFamilyKey(scene.palette),
      copySpaceSide: scene.copySpaceSide || 'none',
      backgroundAngleDeg: scene.backgroundAngleDeg ?? 0,
      title: scene.title,
      vectorSig: recordedVectorSig,
      createdAt: Date.now(),
    });

    let updatedUsage: {
      dailyUsageDate: string;
      dailyUsageCount: number;
      monthlyVideoMonth: string;
      monthlyVideoCount: number;
      totalJobsCompleted: number;
    } | null = null;
    let bypassVideoActivity: ToolActivityCommitResult | null = null;

    const motionResponseBody = {
      ok: true,
      request_id: requestId,
      seed: activeBlueprint.seed,
      applied_style_mode: activeBlueprint.applied_style_mode,
      diversificationMeta,
      promptIntegrity: finalPromptIntegrity,
      scene,
      vectorSceneUsed: isValidVectorScene(scene.vectorScene),
    };

    if (!quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordVideoUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.currentMonthDhaka,
          quota.shouldResetMonth,
          req.authUser?.email
        );
      } catch (usageErr) {
        const safeDetail = extractSafeFirestoreCommitError(usageErr);
        const errMsg = usageErr instanceof Error ? usageErr.message : String(usageErr);
        console.error(`[QuotaSync] Video usage update error (${safeDetail}):`, errMsg);
        const videoRaceMatch = errMsg.match(/^QUOTA_EXCEEDED_RACE:video:(\d+)/);
        if (videoRaceMatch) {
          const raceLimit = Number(videoRaceMatch[1]);
          res.status(402).json({
            code: 'QUOTA_EXCEEDED',
            quotaType: 'video',
            message: `এই মাসের ${raceLimit}টি ফ্রি ভিডিও শেষ হয়ে গেছে! আনলিমিটেড ভিডিও বানাতে আলাদা ভিডিও প্রো পাস-কি নিন অথবা হোয়াটসঅ্যাপে যোগাযোগ করুন।`,
            usedThisMonth: raceLimit,
            limit: raceLimit,
          });
          return;
        }
        // CRITICAL: Never return an uncounted free video when quota persistence fails.
        if (!quota.bypassLimits && req.authUser) {
          sendSealedQuotaFallback({
            res,
            uid: req.authUser.uid,
            quota,
            scope: 'video',
            payload: motionResponseBody,
            fallbackFailureCodeDetail: safeDetail,
            fallbackFailureMessage: 'ভিডিও কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
          });
          return;
        }
        if (req.authUser && req.idToken) {
          bypassVideoActivity = await recordToolActivityWithToken(
            req.authUser.uid,
            req.idToken,
            'motion',
            1,
            quota.userDoc,
            req.authUser.email
          );
        }
      }
    } else if (req.authUser && req.idToken) {
      bypassVideoActivity = await recordToolActivityWithToken(
        req.authUser.uid,
        req.idToken,
        'motion',
        1,
        quota.userDoc,
        req.authUser.email
      );
    }

    res.json({
      ok: true,
      request_id: requestId,
      seed: activeBlueprint.seed,
      applied_style_mode: activeBlueprint.applied_style_mode,
      diversificationMeta,
      promptIntegrity: finalPromptIntegrity,
      scene,
      vectorSceneUsed: isValidVectorScene(scene.vectorScene),
      quota: updatedUsage
        ? {
            dailyUsageDate: updatedUsage.dailyUsageDate,
            dailyUsageCount: updatedUsage.dailyUsageCount,
            monthlyVideoMonth: updatedUsage.monthlyVideoMonth,
            monthlyVideoCount: updatedUsage.monthlyVideoCount,
            monthlyVideoLimit: quota.limits.freeMonthlyVideoLimit,
            activityDate: quota.todayDhaka,
            lastToolUsed: 'motion',
            totalJobsCompleted: updatedUsage.totalJobsCompleted,
            limit: quota.limits.freeDailyMetadataLimit,
            unlimited: quota.bypassLimits,
          }
        : bypassVideoActivity
          ? {
              dailyUsageDate: quota.userDoc?.dailyUsageDate ?? quota.todayDhaka,
              dailyUsageCount: quota.userDoc?.dailyUsageCount ?? 0,
              monthlyVideoMonth: quota.userDoc?.monthlyVideoMonth ?? quota.currentMonthDhaka,
              monthlyVideoCount: quota.userDoc?.monthlyVideoCount ?? 0,
              monthlyVideoLimit: quota.limits.freeMonthlyVideoLimit,
              activityDate: bypassVideoActivity.activityDate,
              lastToolUsed: 'motion',
              totalJobsCompleted: bypassVideoActivity.totalJobsCompleted,
              limit: quota.limits.freeDailyMetadataLimit,
              unlimited: quota.bypassLimits,
            }
          : null,
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Server-side Microstock Market Trend Analyzer (upcoming 30 / 60 days, strictly 5 canonical shared niches)
app.post('/api/ai/trending-niches', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
  try {
    const allowed = await enforceFeatureOnlyOrReject(req, res, 'trends');
    if (!allowed) return;
    const limits = await fetchFreeQuotaSettingsServer();
    const isAdmin = req.authUser ? isAdminUser(req.authUser) : false;
    let trendUserDoc: FirestoreUserState | null = null;
    let trendHasProOrBypass = isAdmin;
    const todayDhakaForTrend = getTodayDhaka();
    if (req.authUser && req.idToken && !isAdmin) {
      const cachedPro = activeProCache.get(req.authUser.uid);
      const nowMs = Date.now();
      trendUserDoc =
        cachedPro &&
        cachedPro.expiresAtMs > nowMs &&
        cachedPro.state.activityDate === todayDhakaForTrend &&
        resolvePlanEntitlements({ ...cachedPro.state, nowMs }).hasAnyProActive
          ? cachedPro.state
          : await fetchUserProfileWithToken(req.authUser.uid, req.idToken);
      const hasPro = trendUserDoc
        ? resolvePlanEntitlements({ ...trendUserDoc, nowMs }).hasAnyProActive
        : false;
      const canBypassWithOwnKey = Boolean(userKey && limits.allowOwnKeyBypassLimits);
      trendHasProOrBypass = hasPro || canBypassWithOwnKey;
      if (!hasPro && !canBypassWithOwnKey && limits.freeDailyTrendsLimit <= 0) {
        res.status(402).json({
          code: 'QUOTA_EXCEEDED',
          quotaType: 'trends',
          message: buildDailyLimitExhaustedMessage('trends', 0),
          usedToday: 0,
          limit: 0,
        });
        return;
      }
    }

    const body = (req.body || {}) as {
      windowDays?: unknown;
      assetFilter?: unknown;
      focusTopic?: unknown;
    };

    const windowDays = parseTrendWindow(body.windowDays);
    const assetFilter = parseTrendAssetFilter(body.assetFilter);
    const focusTopic = String(body.focusTopic || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const forceRefresh = Boolean((body as { forceRefresh?: unknown }).forceRefresh);
    const todayDhaka = getTodayDhaka();
    const endDate = getWindowEndDateIso(todayDhaka, windowDays);
    const cacheKey = `upcoming|${todayDhaka}|${windowDays}|${assetFilter}|${focusTopic.toLowerCase()}`;
    const canonicalSeed = computeCanonicalTrendSeed(cacheKey);

    const recordTrendJob = async (): Promise<ToolActivityCommitResult | null> => {
      if (!req.authUser || !req.idToken) return null;
      return recordToolActivityWithToken(req.authUser.uid, req.idToken, 'trends', 1, trendUserDoc);
    };

    // Canonical 24h shared cache: ALL users searching the same (date, upcoming 30|60, format, topic) receive the exact same 5 upcoming niches
    const cached = trendAnalysisCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAtMs > Date.now()) {
      const act = await recordTrendJob();
      res.json({
        ...cached.payload,
        niches: cached.payload.niches.slice(0, 5),
        cached: true,
        quota: act
          ? {
              dailyUsageDate: trendUserDoc?.dailyUsageDate ?? todayDhaka,
              dailyUsageCount: trendUserDoc?.dailyUsageCount ?? 0,
              dailyTrendsCount: trendUserDoc?.dailyTrendsCount ?? 0,
              totalJobsCompleted: act.totalJobsCompleted,
              limit: limits.freeDailyTrendsLimit,
              scope: 'trends' as const,
              unlimited: trendHasProOrBypass,
            }
          : null,
      });
      return;
    }

    const assetFocusLine =
      assetFilter === 'all'
        ? 'Cover the full microstock market across Photo, Vector/Illustration, and Stock Video.'
        : `Focus strongly on microstock demand for ${assetFilter.toUpperCase()} assets.`;

    const promptText = [
      `Today's exact date: ${todayDhaka}.`,
      `Forecast window: UPCOMING NEXT ${windowDays} DAYS (${todayDhaka} to ${endDate}).`,
      `Use LIVE Google Search to forecast what microstock buyers (brands, ad agencies, editors, e-commerce marketers) WILL search for and download on Adobe Stock, Shutterstock, and Freepik during the UPCOMING ${windowDays} days (${todayDhaka} to ${endDate}) — so contributors can produce and upload files AHEAD OF TIME.`,
      `DO NOT report past trends or holidays/events that have ALREADY ended before ${todayDhaka}. Focus 100% on upcoming seasonal transitions, approaching global holidays/cultural events, upcoming commercial ad campaigns, early buyer prep (30-60 days lead time), and rising forward-looking industry forecasts.`,
      assetFocusLine,
      focusTopic ? `Special focus topic: "${focusTopic}". Keep every upcoming niche strictly relevant to this topic.` : '',
      `FORECAST ACCURACY RULES:`,
      `- ONLY include niches backed by real upcoming holidays, calendar events, seasonal shifts, or verified forward-looking creative/commercial trends inside or peaking immediately after ${todayDhaka} to ${endDate}.`,
      `- Return the single most authoritative, consistent top 5 upcoming ranking so every contributor sees the exact same top 5 forward-looking niches.`,
      `- NEVER invent fake download counts, fake exact percentages, or fabricated statistics in marketSignal.`,
      `- Keep marketSummary (1-2 crisp Bengali sentences summarizing what will trend in the upcoming ${windowDays} days from ${todayDhaka} to ${endDate} and reminding contributors to upload ahead), nameBn (3-6 natural Bengali words), and marketSignal (1 accurate Bengali sentence explaining WHY buyers will buy this in the upcoming ${windowDays} days and why uploading now matters).`,
      `Return ONLY valid JSON (no markdown commentary outside JSON) matching this exact shape:`,
      `{"marketSummary":"string","niches":[{"name":"English niche title","nameBn":"বাংলা নাম","category":"Category","demandLevel":"high|rising|steady","competitionLevel":"low|medium|high","bestAssetTypes":["photo","vector","video"],"marketSignal":"accurate Bengali forward-looking reason","keywords":["kw1","kw2","kw3","kw4","kw5"]}]}`,
      `Include EXACTLY 5 distinct, high-commercial-value upcoming niches (strictly 5, no more, no fewer).`,
    ]
      .filter(Boolean)
      .join('\n');

    let usedModel = GEMINI_SEARCH_MODEL;
    let sources: TrendSourceLink[] = [];
    let niches: TrendingNicheItem[] = [];
    let marketSummary = '';
    let usedFallback = false;

    try {
      let interaction: Awaited<ReturnType<GoogleGenAI['interactions']['create']>>;
      try {
        interaction = await callGeminiWithFailover(
          userKeys,
          (ai) =>
            ai.interactions.create({
              model: GEMINI_SEARCH_MODEL,
              input: promptText,
              tools: [{ type: 'google_search' }],
              store: false,
              generation_config: {
                thinking_level: 'low',
                max_output_tokens: 2048,
              },
              system_instruction:
                'You are a senior Microstock Market Forecast Analyst for Adobe Stock, Shutterstock, and Freepik. Always forecast UPCOMING buyer demand for the next 30-60 days using live Google Search — never list past/ended events. Return strictly 5 accurate forward-looking commercial niches as valid JSON with zero fabricated stats.',
            }),
          { timeoutMs: 14_000, maxAttempts: 1 }
        );
        sources = extractGroundedSources(interaction, 8);
      } catch (searchErr) {
        console.warn(
          'Grounded trend search unavailable, falling back to fast raw JSON:',
          searchErr instanceof Error ? searchErr.message : searchErr
        );
        usedModel = GEMINI_MODEL;
        interaction = await callGeminiWithFailover(
          userKeys,
          (ai) =>
            ai.interactions.create({
              model: GEMINI_MODEL,
              input: promptText.replace('Use LIVE Google Search to forecast', 'Carefully forecast'),
              store: false,
              generation_config: {
                seed: canonicalSeed,
                thinking_level: 'low',
                max_output_tokens: 2048,
              },
              system_instruction:
                'You are a senior Microstock Market Forecast Analyst for Adobe Stock, Shutterstock, and Freepik. Never list past/ended events and never fabricate exact percentages or fake download stats. Output ONLY raw valid JSON (no markdown fences) with EXACTLY 5 accurate UPCOMING commercial niches for the next 30-60 days from the given date.',
            }),
          { timeoutMs: 12_000, maxAttempts: 1 }
        );
        sources = [];
      }

      const rawText = interaction.output_text?.trim() || '';
      if (rawText) {
        const jsonBlock = extractJsonBlockFromText(rawText);
        const parsed = parseJsonSafe<{ marketSummary?: string; niches?: unknown }>(jsonBlock);
        niches = sanitizeTrendingNiches(parsed.niches, 5);
        marketSummary = String(parsed.marketSummary || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 320);
      }
    } catch (aiErr) {
      console.warn(
        'Both live trend models failed, using canonical curated 5 niches:',
        aiErr instanceof Error ? aiErr.message : aiErr
      );
    }

    if (niches.length === 0) {
      const curated = buildLocalTrendingNiches({
        windowDays,
        assetFilter,
        focusTopic,
        referenceDateIso: todayDhaka,
      });
      niches = curated.niches.slice(0, 5);
      marketSummary = curated.marketSummary;
      sources = [];
      usedModel = 'curated-canonical';
      usedFallback = true;
    } else if (!marketSummary) {
      marketSummary = `আগামী ${windowDays} দিনের (${todayDhaka} থেকে ${endDate}) সম্ভাব্য সেরা ${niches.length}টি ট্রেন্ডিং নিস দেখানো হচ্ছে — আগেভাগে ফাইল বানিয়ে আপলোড করে রাখুন। যেকোনো নিসে ক্লিক করলেই প্রতিবার আপনার জন্য সম্পূর্ণ ইউনিক ৫টি অটো প্রম্পট তৈরি হবে।`;
    }

    const payload = {
      windowDays,
      assetFilter,
      focusTopic,
      forecastStart: todayDhaka,
      forecastEnd: endDate,
      analyzedAt: new Date().toISOString(),
      marketSummary,
      niches: niches.slice(0, 5),
      sources,
      model: usedModel,
    };

    trendAnalysisCache.set(cacheKey, {
      expiresAtMs: Date.now() + (usedFallback ? TREND_FALLBACK_CACHE_TTL_MS : TREND_CACHE_TTL_MS),
      payload,
    });

    if (trendAnalysisCache.size > 40) {
      const oldestKey = trendAnalysisCache.keys().next().value;
      if (oldestKey) trendAnalysisCache.delete(oldestKey);
    }

    const act = await recordTrendJob();
    res.json({
      ...payload,
      cached: false,
      quota: act
        ? {
            dailyUsageDate: trendUserDoc?.dailyUsageDate ?? todayDhaka,
            dailyUsageCount: trendUserDoc?.dailyUsageCount ?? 0,
            dailyTrendsCount: trendUserDoc?.dailyTrendsCount ?? 0,
            totalJobsCompleted: act.totalJobsCompleted,
            limit: limits.freeDailyTrendsLimit,
            scope: 'trends' as const,
            unlimited: trendHasProOrBypass,
          }
        : null,
    });
  } catch (err) {
    const windowDays = parseTrendWindow((req.body as { windowDays?: unknown } | undefined)?.windowDays);
    const assetFilter = parseTrendAssetFilter((req.body as { assetFilter?: unknown } | undefined)?.assetFilter);
    const focusTopic = String((req.body as { focusTopic?: unknown } | undefined)?.focusTopic || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    const curated = buildLocalTrendingNiches({
      windowDays,
      assetFilter,
      focusTopic,
      referenceDateIso: getTodayDhaka(),
    });
    const fallbackAct =
      req.authUser && req.idToken
        ? await recordToolActivityWithToken(req.authUser.uid, req.idToken, 'trends', 1)
        : null;
    console.warn('Trending niches route recovered via curated fallback:', err instanceof Error ? err.message : err);
    const liveLimits = await fetchFreeQuotaSettingsServer();
    res.json({
      ...curated,
      niches: curated.niches.slice(0, 5),
      sources: [],
      model: 'curated-canonical',
      cached: false,
      quota: fallbackAct
        ? {
            dailyUsageDate: fallbackAct.activityDate,
            dailyUsageCount: 0,
            dailyTrendsCount: 0,
            totalJobsCompleted: fallbackAct.totalJobsCompleted,
            limit: liveLimits.freeDailyTrendsLimit,
            scope: 'trends' as const,
            unlimited: req.authUser ? isAdminUser(req.authUser) : false,
          }
        : null,
    });
  }
});

// Server-side 5 Unique Commercial Stock Prompts generator for any selected niche
app.post('/api/ai/niche-prompts', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userKey = readUserApiKey(req);
  const userKeys = readUserApiKeys(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, 'trends');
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
    const variationNonce = Math.abs(Math.floor(Number(body.variationNonce) || Date.now())) % 2147483647;
    const serverEntropy = crypto.randomBytes(4).readUInt32BE(0);
    const requesterId = req.authUser?.uid || req.authUser?.email || 'anon';
    const globalNicheKey = `${nicheName.toLowerCase()}|${assetType}`;
    const globalRecentTitles = recentGlobalNicheConcepts.get(globalNicheKey) ?? [];
    const mergedExclusionTitles = Array.from(
      new Set([...previousTitles, ...globalRecentTitles])
    ).slice(-35);

    const { seed: uniqueSeed, directives } = buildUniquePromptDirectives({
      seedStr: `${requesterId}|${nicheName}|${assetType}|${serverEntropy}`,
      assetType,
      nonce: variationNonce ^ serverEntropy,
      count: 5,
    });

    const directiveBlock = directives
      .map(
        (d) =>
          `  Prompt #${d.slot} (aspectRatio "${d.aspectRatio}"): angle="${d.angle}" | setting="${d.setting}" | lighting="${d.lighting}" | palette="${d.palette}" | focus="${d.focalTreatment}" | mediumStyle="${d.mediumStyle}" | layout="${d.useCase}"`
      )
      .join('\n');

    const mediumGuidance =
      assetType === 'vector'
        ? 'All 5 prompts must describe ULTRA-CLEAN commercial VECTOR/ILLUSTRATION artwork with crisp scalable vector paths, smooth flat or subtle gradient fills, sharp uniform edges, solid uncluttered background with generous buyer copy space, and ZERO raster grain, blur, banding, or garbled text.'
        : assetType === 'video'
          ? 'All 5 prompts must describe ULTRA-CLEAN, smooth, slow, loop-friendly commercial STOCK VIDEO shots with stable tripod/dolly motion, tack-sharp geometry, balanced natural lighting, clean copy space, and ZERO flicker, warping, noise, grain, or visual artifacts.'
          : 'All 5 prompts must describe CRISP, commercial-grade studio/editorial PHOTOGRAPHY scenes with tack-sharp focus, balanced natural lighting, accurate clean exposure, authentic crisp surface textures, uncluttered background with generous copy space, and ZERO film grain, noise, blur, distortion, or AI-plastic artifacts.';

    const promptText = [
      `Create EXACTLY 5 completely original, ready-to-paste, high-quality commercial microstock generation prompts for this UPCOMING trending niche (prepare and upload ahead for the next ${windowDays} days):`,
      `Niche: "${nicheName}"`,
      nicheCategory ? `Category: ${nicheCategory}` : '',
      marketSignal ? `Upcoming demand forecast context: ${marketSignal}` : '',
      keywords.length ? `Target keywords: ${keywords.join(', ')}` : '',
      `Asset medium: ${assetType.toUpperCase()}`,
      mediumGuidance,
      `ANTI-SIMILAR MANDATE (CRITICAL): Follow each of the 5 UNIQUE creative blueprints assigned specifically to this user (${uniqueSeed}) so NO TWO USERS ever receive the same prompt:`,
      directiveBlock,
      mergedExclusionTitles.length
        ? `CROSS-USER EXCLUSION LIST — Do NOT repeat, paraphrase, or closely resemble ANY of these concepts already issued to other users or previous turns: ${mergedExclusionTitles.join(' | ')}`
        : '',
      `STRICT COPYRIGHT, QUALITY & SAFETY RULES FOR ALL 5 PROMPTS:`,
      `- MANDATORY COPYRIGHT CLAUSE: Every single prompt MUST explicitly state at the end: "No human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text."`,
      `- NEVER ask for identifiable human faces, portraits, selfies, close-up hands, film grain, textured noise, lens flare haze, heavy bokeh muddiness, or cluttered backgrounds — prioritize object-driven, architectural, product, flat-lay, nature, or clean abstract/vector compositions that render sharply without AI artifacts.`,
      `- Use each blueprint's assigned angle, setting, lighting, color palette, focal treatment, mediumStyle, layout, and aspectRatio faithfully.`,
      `- Emphasize concrete visual clarity, crisp focus, balanced lighting, clean composition, and generous copy space so Google Flow / Adobe Firefly / Imagen / Veo produce rejection-free, crisp commercial stock assets.`,
      `- Keep each prompt concrete, buyer-ready, and 40-65 crisp English words (excluding the mandatory copyright clause).`,
      `- "title": unique English concept label (3-6 words) reflecting THAT specific blueprint.`,
      `- "styleNote": brief framing/lighting/quality note.`,
      `- "aspectRatio": exact aspect ratio assigned in that blueprint.`,
      `Return ONLY raw valid JSON (no markdown fences, no commentary) matching this exact shape:`,
      `{"prompts":[{"title":"string","prompt":"string","styleNote":"string","aspectRatio":"string","assetType":"${assetType}"}]}`,
    ]
      .filter(Boolean)
      .join('\n');

    let prompts = [] as ReturnType<typeof sanitizeNichePrompts>;
    let usedModel = GEMINI_MODEL;

    try {
      const interaction = await callGeminiWithFailover(
        userKeys,
        (ai) =>
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: promptText,
            store: false,
            generation_config: {
              seed: uniqueSeed % 2147483647,
              thinking_level: 'low',
              max_output_tokens: 2048,
            },
            system_instruction:
              'Output ONLY raw valid JSON containing 5 genuinely distinct, sharp, high-quality, artifact-free, copyright-safe commercial microstock prompts strictly following each unique assigned creative blueprint. Every prompt MUST explicitly state: no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text. Never reuse generic cliché concepts or any title from the cross-user exclusion list.',
          }),
        { timeoutMs: 20_000, maxAttempts: 1 }
      );

      const rawText = interaction.output_text?.trim() || '';
      if (rawText) {
        const jsonBlock = extractJsonBlockFromText(rawText);
        const parsed = parseJsonSafe<{ prompts?: unknown }>(jsonBlock);
        prompts = sanitizeNichePrompts(parsed.prompts, assetType, 5);
      }
    } catch (aiErr) {
      console.warn(
        'Live niche prompts failed, falling back to unique procedural generator:',
        aiErr instanceof Error ? aiErr.message : aiErr
      );
    }

    if (prompts.length === 0) {
      prompts = buildLocalNichePrompts({
        nicheName,
        keywords,
        assetType,
        previousTitles: mergedExclusionTitles,
        variationNonce: variationNonce ^ serverEntropy,
        userSeed: `${requesterId}|${serverEntropy}`,
      });
      usedModel = 'curated-unique';
    }

    // Track emitted concept titles globally so the next user/click on this niche gets fresh non-overlapping concepts
    recordGlobalNicheConcepts(
      globalNicheKey,
      prompts.map((p) => p.title)
    );

    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'trends',
      delta: 1,
    });
    if (!commitRes.ok) return;
    const nichePayload = {
      nicheName,
      assetType,
      prompts,
      model: usedModel,
    };
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'trends',
        payload: nichePayload,
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      ...nichePayload,
      quota: buildQuotaResponsePayload(
        quota,
        'trends',
        quota.limits.freeDailyTrendsLimit,
        updatedUsage,
        bypassActivity
      ),
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});

// Ensures the signed-in user's Firestore profile exists using their own ID token (fallback for post-login races)
app.post('/api/profile/ensure', async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ code: 'AUTH_REQUIRED', message: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ code: 'AUTH_REQUIRED', message: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return;
  }
  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    res.status(401).json({
      code: 'INVALID_TOKEN',
      message: 'লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
    });
    return;
  }
  try {
    const existing = await fetchUserProfileWithToken(decoded.uid, token);
    if (existing) {
      res.json({ ok: true, uid: decoded.uid, created: false, profile: existing });
      return;
    }
    const created = await ensureServerUserProfileWithToken(
      decoded.uid,
      token,
      decoded.email,
      decoded.name
    );
    if (!created) {
      res.status(403).json({
        code: 'PROFILE_CREATE_FAILED',
        message: 'অ্যাকাউন্ট প্রোফাইল তৈরি করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    res.json({ ok: true, uid: decoded.uid, created: true, profile: created });
  } catch (err) {
    console.warn('[ProfileEnsure] Fallback endpoint failed:', err);
    res.status(500).json({
      code: 'PROFILE_ENSURE_ERROR',
      message: 'অ্যাকাউন্ট প্রোফাইল তৈরি করতে সাময়িক সমস্যা হয়েছে।',
    });
  }
});

// Verifies client Web SDK Firestore quota increment and unseals sealed AI output when REST commit failed
app.post('/api/ai/claim-sealed-quota', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!req.authUser || !req.idToken) {
    res.status(401).json({ code: 'AUTH_REQUIRED', message: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return;
  }

  const body = (req.body || {}) as { challengeToken?: unknown; sealedPayload?: unknown };
  const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
  const sealedPayload = typeof body.sealedPayload === 'string' ? body.sealedPayload.trim() : '';

  const claims = verifyQuotaChallengeToken(
    challengeToken,
    req.authUser.uid,
    QUOTA_SEAL_SECRET_KEY
  );
  if (!claims) {
    console.warn('[QuotaSync] Invalid or expired challenge token on /api/ai/claim-sealed-quota');
    res.status(400).json({
      code: 'INVALID_QUOTA_CHALLENGE',
      message: 'কোটা যাচাইয়ের সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে আবার জেনারেট করুন।',
    });
    return;
  }

  const limits = await fetchFreeQuotaSettingsServer();
  const admin = isAdminUser(req.authUser);
  if (!admin && !isFeatureEnabledForQuotaKind(limits, claims.scope)) {
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      feature: claims.scope,
      message: `অ্যাডমিন সাময়িকভাবে "${getFeatureLabelBn(claims.scope)}" ফিচারটি বন্ধ রেখেছেন।`,
    });
    return;
  }

  const liveUserDoc =
    (await fetchUserProfileWithToken(req.authUser.uid, req.idToken)) ??
    (admin
      ? null
      : await ensureServerUserProfileWithToken(
          req.authUser.uid,
          req.idToken,
          req.authUser.email,
          req.authUser.name
        ));
  if (!admin && !liveUserDoc) {
    console.warn(`[QuotaSync] Profile missing during /api/ai/claim-sealed-quota for scope=${claims.scope}`);
    res.status(403).json({
      code: 'PROFILE_MISSING',
      message: 'অ্যাকাউন্ট প্রোফাইল পাওয়া যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
    });
    return;
  }

  if (liveUserDoc) {
    const liveSnapshot: LiveFirestoreUserSnapshot = {
      uid: liveUserDoc.uid,
      plan: liveUserDoc.plan,
      proExpiresAtMs: liveUserDoc.proExpiresAtMs,
      videoPlan: liveUserDoc.videoPlan,
      videoExpiresAtMs: liveUserDoc.videoExpiresAtMs,
      dailyUsageDate: liveUserDoc.dailyUsageDate,
      dailyMetadataCount: liveUserDoc.dailyMetadataCount,
      dailyPromptCount: liveUserDoc.dailyPromptCount,
      dailyTrackerCount: liveUserDoc.dailyTrackerCount,
      dailyTrendsCount: liveUserDoc.dailyTrendsCount,
      dailyCheckerCount: liveUserDoc.dailyCheckerCount,
      monthlyVideoMonth: liveUserDoc.monthlyVideoMonth,
      monthlyVideoCount: liveUserDoc.monthlyVideoCount,
      totalJobsCompleted: liveUserDoc.totalJobsCompleted,
    };

    const verif = verifyFirestoreQuotaIncrement({
      baseline: claims.baseline,
      liveUser: liveSnapshot,
      isAdmin: admin,
    });
    if (!verif.ok) {
      console.warn(
        `[QuotaSync] Claim verification rejected (scope=${claims.scope}, reason=${verif.reason || 'UNVERIFIED'})`
      );
      res.status(403).json({
        code: 'QUOTA_COMMIT_NOT_VERIFIED',
        detail: verif.reason || 'UNVERIFIED',
        message: 'আপনার ফ্রি কোটা আপডেট যাচাই করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
  }

  const unsealed = unsealQuotaPayload<Record<string, unknown>>(
    sealedPayload,
    claims,
    QUOTA_SEAL_SECRET_KEY
  );
  if (!unsealed) {
    res.status(400).json({
      code: 'INVALID_SEALED_PAYLOAD',
      message: 'সুরক্ষিত রেজাল্ট আনলক করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    });
    return;
  }

  const nowMs = Date.now();
  const entitlements = liveUserDoc ? resolvePlanEntitlements({ ...liveUserDoc, nowMs }) : null;
  const quotaResponse = liveUserDoc
    ? claims.scope === 'video'
      ? {
          dailyUsageDate: liveUserDoc.dailyUsageDate || claims.baseline.todayDhaka,
          dailyUsageCount: liveUserDoc.dailyUsageCount,
          monthlyVideoMonth: liveUserDoc.monthlyVideoMonth || claims.baseline.currentMonthDhaka,
          monthlyVideoCount: liveUserDoc.monthlyVideoCount,
          monthlyVideoLimit: limits.freeMonthlyVideoLimit,
          activityDate: liveUserDoc.activityDate || claims.baseline.todayDhaka,
          lastToolUsed: 'motion',
          totalJobsCompleted: liveUserDoc.totalJobsCompleted,
          limit: limits.freeDailyMetadataLimit,
          scope: 'video' as const,
          unlimited: admin || Boolean(entitlements?.videoProActive),
        }
      : {
          dailyUsageDate: liveUserDoc.dailyUsageDate || claims.baseline.todayDhaka,
          dailyUsageCount: liveUserDoc.dailyUsageCount,
          dailyMetadataCount: liveUserDoc.dailyMetadataCount,
          dailyPromptCount: liveUserDoc.dailyPromptCount,
          dailyTrackerCount: liveUserDoc.dailyTrackerCount,
          dailyTrendsCount: liveUserDoc.dailyTrendsCount,
          dailyCheckerCount: liveUserDoc.dailyCheckerCount,
          activityDate: liveUserDoc.activityDate || claims.baseline.todayDhaka,
          lastToolUsed: claims.scope,
          totalJobsCompleted: liveUserDoc.totalJobsCompleted,
          limit: getLiveScopeLimit(limits, claims.scope),
          scope: claims.scope,
          unlimited: admin || Boolean(entitlements?.hasAnyProActive),
        }
    : null;

  res.json({
    ...unsealed,
    quota: quotaResponse,
  });
});


app.post('/api/admin/invalidate-pro-cache', requireAuth, (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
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

app.post('/api/account/track-activity', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!req.authUser || !req.idToken) {
    res.status(401).json({ ok: false, code: 'AUTH_REQUIRED' });
    return;
  }
  const body = (req.body || {}) as { tool?: unknown; delta?: unknown };
  const toolRaw = typeof body.tool === 'string' ? body.tool.trim() : '';
  if (!(toolRaw in ACTIVITY_TOOL_FIELD_MAP)) {
    res.status(400).json({ ok: false, code: 'INVALID_TOOL' });
    return;
  }
  const tool = toolRaw as ActivityToolKey;
  const deltaNum = Number(body.delta);
  const safeDelta = Number.isFinite(deltaNum) ? Math.max(1, Math.min(50, Math.round(deltaNum))) : 1;
  const result = await recordToolActivityWithToken(req.authUser.uid, req.idToken, tool, safeDelta);
  res.json({
    ok: Boolean(result),
    tool,
    totalJobsCompleted: result?.totalJobsCompleted ?? null,
    activityDate: result?.activityDate ?? getTodayDhaka(),
  });
});

app.post('/api/admin/invalidate-quota-cache', requireAuth, (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!req.authUser || !isAdminUser(req.authUser)) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'Admin access required.' });
    return;
  }
  freeQuotaSettingsCache = null;
  activeProCache.clear();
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

  // Enforce 1/day free limit for Adobe Stock Tracker (Pro & Admin unlimited)
  const quota = await enforceQuotaOrReject(req, res, null, 'tracker');
  if (!quota.allowed) return;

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

    const commitRes = await commitRouteJobAndActivity({
      req,
      res,
      quota,
      scope: 'tracker',
      delta: 1,
      failureMessage: 'ট্র্যাকার কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
    });
    if (!commitRes.ok) return;
    const trackerPayload = {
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
    };
    if (commitRes.needsClientCommit && req.authUser) {
      sendSealedQuotaFallback({
        res,
        uid: req.authUser.uid,
        quota,
        scope: 'tracker',
        payload: trackerPayload,
        fallbackFailureCodeDetail: commitRes.safeDetail || 'DB_COMMIT_ERR',
        fallbackFailureMessage: 'ট্র্যাকার কোটা আপডেট করা যায়নি। পেজটি রিলোড করে আবার চেষ্টা করুন।',
      });
      return;
    }
    const { updatedUsage, bypassActivity } = commitRes;

    res.json({
      ...trackerPayload,
      quota: buildQuotaResponsePayload(
        quota,
        'tracker',
        quota.limits.freeDailyTrackerLimit,
        updatedUsage,
        bypassActivity
      ),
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
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/manifest.webmanifest') ||
            /\/workbox-[^/]+\.js$/.test(normalized)
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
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
