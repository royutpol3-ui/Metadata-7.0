import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  getAuthBearerToken,
  getUserGeminiApiKeys,
  QuotaExceededError,
  type QuotaUpdate,
} from './aiService';
import {
  resolveClientCommittedQuotaIfRequired,
  SealedQuotaClaimError,
} from './quotaClientService';
import {
  type CopySpaceSide,
  enrichMotionSceneFromPrompt,
  getTargetBitrate,
  type MotionArchetype,
  type MotionDraft,
  type MotionHeroSubject,
  type MotionMode,
  type MotionQualityPreset,
  type MotionRenderOverrides,
  type MotionResolution,
  type MotionScene,
  type MotionStyle,
  type MotionVisualMatch,
  renderMotionFrame,
  RESOLUTION_MAP,
  sanitizeMotionScene,
} from '../utils/motionEngine';
import type {
  MotionArtStyle,
  VectorCameraMode,
  VectorSceneSignature,
} from '../utils/vectorSceneRenderer';
import type { MotionFingerprintRecord } from '../utils/stockUniqueness';
import {
  computePromptHash,
  generateMotionRequestId,
  type DiversificationHistorySnapshot,
  type MotionDiversificationMeta,
  type MotionStyleModeId,
  type MotionVectorId,
} from '../utils/motionDiversifier';
import {
  extractPromptIntegritySpec,
  verifyPromptIntegrity,
  type PromptIntegritySummary,
} from '../utils/promptIntegrity';

const MOTION_DRAFTS_STORAGE_KEY = 'roy-metadata-pro:motion-drafts:v1';
const MOTION_FINGERPRINTS_KEY = 'roy-metadata-pro:motion-export-fingerprints:v1';
const MOTION_GENERATED_SIGS_KEY = 'roy-metadata-pro:motion-generated-sigs:v1';
const MOTION_PROMPT_DIV_HISTORY_KEY = 'metaloom:motion-prompt-div-history:v1';
const MAX_DRAFTS = 16;
const MAX_FINGERPRINTS = 60;
const MAX_GENERATED_SIGS = 60;
const MAX_PROMPT_DIV_KEYS = 60;
const MAX_DIV_ITEMS_PER_PROMPT = 12;

interface StoredPromptDivEntry {
  request_id: string;
  seed: number;
  applied_style_mode: MotionStyleModeId;
  art_style: MotionArtStyle;
  camera_mode: VectorCameraMode;
  lighting_profile: string;
  framing_profile: string;
  color_grade: string;
  motion_vector: MotionVectorId;
  bg_type: 'linear' | 'radial';
  bg_angle_deg: number;
  created_at: number;
}

function readPromptDivHistoryMap(): Record<string, StoredPromptDivEntry[]> {
  try {
    const raw = window.localStorage.getItem(MOTION_PROMPT_DIV_HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, StoredPromptDivEntry[]>)
      : {};
  } catch {
    return {};
  }
}

export function loadPromptDiversificationHistory(prompt: string): DiversificationHistorySnapshot {
  const hash = computePromptHash(prompt);
  const map = readPromptDivHistoryMap();
  const entries = Array.isArray(map[hash]) ? map[hash] : [];
  if (entries.length === 0) return {};
  return {
    avoidStyleModes: Array.from(new Set(entries.map((e) => e.applied_style_mode))).slice(0, 8),
    avoidArtStyles: Array.from(new Set(entries.map((e) => e.art_style))).slice(0, 5),
    avoidCameraModes: Array.from(new Set(entries.map((e) => e.camera_mode))).slice(0, 7),
    avoidLightings: Array.from(new Set(entries.map((e) => e.lighting_profile))).slice(0, 8),
    avoidFramings: Array.from(new Set(entries.map((e) => e.framing_profile))).slice(0, 8),
    avoidColorGrades: Array.from(new Set(entries.map((e) => e.color_grade))).slice(0, 8),
    avoidMotionVectors: Array.from(new Set(entries.map((e) => e.motion_vector))).slice(0, 7),
    avoidBgAngles: entries.map((e) => e.bg_angle_deg).filter((n) => typeof n === 'number').slice(0, 12),
    lastBgType: entries[0]?.bg_type,
  };
}

export function savePromptDiversificationRecord(
  prompt: string,
  meta: MotionDiversificationMeta
): void {
  try {
    const hash = meta.prompt_hash || computePromptHash(prompt);
    const map = readPromptDivHistoryMap();
    const current = Array.isArray(map[hash]) ? map[hash] : [];
    const next: StoredPromptDivEntry[] = [
      {
        request_id: meta.request_id,
        seed: meta.seed,
        applied_style_mode: meta.applied_style_mode,
        art_style: meta.art_style,
        camera_mode: meta.camera_mode,
        lighting_profile: meta.lighting_profile,
        framing_profile: meta.framing_profile,
        color_grade: meta.color_grade,
        motion_vector: meta.motion_vector,
        bg_type: meta.bg_type,
        bg_angle_deg: meta.bg_angle_deg,
        created_at: Date.now(),
      },
      ...current.filter((e) => e.request_id !== meta.request_id),
    ].slice(0, MAX_DIV_ITEMS_PER_PROMPT);
    map[hash] = next;

    const keys = Object.keys(map);
    if (keys.length > MAX_PROMPT_DIV_KEYS) {
      keys
        .sort((a, b) => (map[a]?.[0]?.created_at ?? 0) - (map[b]?.[0]?.created_at ?? 0))
        .slice(0, keys.length - MAX_PROMPT_DIV_KEYS)
        .forEach((k) => {
          delete map[k];
        });
    }
    window.localStorage.setItem(MOTION_PROMPT_DIV_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export interface GenerateMotionSceneParams {
  mode: MotionMode;
  visualMatch: MotionVisualMatch;
  motionStyle: MotionStyle;
  archetypePreference?: MotionArchetype | 'auto';
  heroSubjectPreference?: MotionHeroSubject | 'auto';
  copySpaceSide?: CopySpaceSide | 'auto';
  avoidArchetypes?: MotionArchetype[];
  avoidCameraModes?: VectorCameraMode[];
  avoidArtStyles?: MotionArtStyle[];
  avoidStyleModes?: MotionStyleModeId[];
  avoidLightings?: string[];
  avoidFramings?: string[];
  avoidColorGrades?: string[];
  avoidMotionVectors?: MotionVectorId[];
  avoidBgAngles?: number[];
  lastBgType?: 'linear' | 'radial';
  avoidPaletteKeys?: string[];
  artStyleLocked?: boolean;
  recentVectorSigs?: VectorSceneSignature[];
  recentTitles?: string[];
  nonce?: number;
  request_id?: string;
  prompt?: string;
  notes?: string;
  imageBase64?: string;
  mimeType?: string;
  variationHint?: string;
  artStyle?: MotionArtStyle;
  userApiKey?: string;
}

export interface GenerateMotionSceneResult {
  scene: MotionScene;
  quota: QuotaUpdate | null;
  request_id: string;
  seed: number;
  applied_style_mode?: MotionStyleModeId;
  diversificationMeta?: MotionDiversificationMeta;
  promptIntegrity?: PromptIntegritySummary;
}

export class MotionApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'MotionApiError';
    this.status = status;
    this.code = code;
  }
}

export async function generateMotionScene(
  params: GenerateMotionSceneParams
): Promise<GenerateMotionSceneResult> {
  const token = await getAuthBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    Authorization: `Bearer ${token}`,
  };
  const stored = getUserGeminiApiKeys();
  const explicitPrimary = (params.userApiKey ?? '').trim();
  const primary = explicitPrimary.length >= 20 ? explicitPrimary : stored.activeKeys[0] || '';
  const backup =
    stored.backup.length >= 20 && stored.backup !== primary
      ? stored.backup
      : stored.primary.length >= 20 && stored.primary !== primary
        ? stored.primary
        : '';
  if (primary.length >= 20) {
    headers['x-user-gemini-key'] = primary;
  }
  if (backup.length >= 20 && backup !== primary) {
    headers['x-user-gemini-key-backup'] = backup;
  }

  const explicitArchetype =
    params.archetypePreference && params.archetypePreference !== 'auto'
      ? params.archetypePreference
      : undefined;
  const explicitHero =
    params.heroSubjectPreference && params.heroSubjectPreference !== 'auto'
      ? params.heroSubjectPreference
      : undefined;
  const explicitCopySpace =
    params.copySpaceSide && params.copySpaceSide !== 'auto' ? params.copySpaceSide : undefined;

  const requestId = params.request_id || generateMotionRequestId();
  const promptHistory = loadPromptDiversificationHistory(params.prompt || '');
  const mergedStyleModes = Array.from(
    new Set<MotionStyleModeId>([
      ...(params.avoidStyleModes ?? []),
      ...(promptHistory.avoidStyleModes ?? []),
    ])
  ).slice(0, 8);
  const mergedArtStyles = Array.from(
    new Set<MotionArtStyle>([
      ...(params.avoidArtStyles ?? []),
      ...(promptHistory.avoidArtStyles ?? []),
    ])
  ).slice(0, 5);
  const mergedCameraModes = Array.from(
    new Set<VectorCameraMode>([
      ...(params.avoidCameraModes ?? []),
      ...(promptHistory.avoidCameraModes ?? []),
    ])
  ).slice(0, 7);
  const mergedLightings = Array.from(
    new Set<string>([...(params.avoidLightings ?? []), ...(promptHistory.avoidLightings ?? [])])
  ).slice(0, 10);
  const mergedFramings = Array.from(
    new Set<string>([...(params.avoidFramings ?? []), ...(promptHistory.avoidFramings ?? [])])
  ).slice(0, 10);
  const mergedColorGrades = Array.from(
    new Set<string>([
      ...(params.avoidColorGrades ?? []),
      ...(promptHistory.avoidColorGrades ?? []),
    ])
  ).slice(0, 10);
  const mergedMotionVectors = Array.from(
    new Set<MotionVectorId>([
      ...(params.avoidMotionVectors ?? []),
      ...(promptHistory.avoidMotionVectors ?? []),
    ])
  ).slice(0, 7);
  const mergedBgAngles = Array.from(
    new Set<number>([...(params.avoidBgAngles ?? []), ...(promptHistory.avoidBgAngles ?? [])])
  ).slice(0, 16);

  const highEntropyNonce =
    params.nonce ??
    ((Math.floor(Date.now() % 1_000_000) * 997 +
      (globalThis.crypto?.getRandomValues
        ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
        : Math.floor(Math.random() * 1_000_000_000))) %
      2_000_000_000);

  const verbatimPrompt = (params.prompt ?? '').trim();
  const clientSpec = extractPromptIntegritySpec(verbatimPrompt);
  const clientIntegrity = verifyPromptIntegrity(verbatimPrompt, verbatimPrompt);
  console.info('[prompt-integrity:request]', {
    request_id: requestId,
    intact: clientIntegrity.intact,
    char_count: clientSpec.charCount,
    locked_axes: Object.entries(clientSpec.lockedAxes)
      .filter(([, v]) => v)
      .map(([k]) => k),
    subjects: clientSpec.subjects,
    quantities: clientSpec.quantities.map((q) => `${q.count}× ${q.item}`),
    camera: clientSpec.camera.mode,
    speed: clientSpec.speed.kind,
    style: clientSpec.style.artStyle,
    lighting: clientSpec.lighting,
  });

  const requestBody = JSON.stringify({
    request_id: requestId,
    mode: params.mode,
    visualMatch: params.visualMatch,
    motionStyle: params.motionStyle,
    archetypePreference: explicitArchetype,
    heroSubjectPreference: explicitHero,
    copySpaceSide: explicitCopySpace,
    avoidArchetypes: params.avoidArchetypes,
    avoidCameraModes: mergedCameraModes,
    avoidArtStyles: mergedArtStyles,
    avoidStyleModes: mergedStyleModes,
    avoidLightings: mergedLightings,
    avoidFramings: mergedFramings,
    avoidColorGrades: mergedColorGrades,
    avoidMotionVectors: mergedMotionVectors,
    avoidBgAngles: mergedBgAngles,
    lastBgType: params.lastBgType ?? promptHistory.lastBgType,
    avoidPaletteKeys: params.avoidPaletteKeys?.slice(0, 24),
    artStyleLocked: Boolean(params.artStyleLocked),
    recentVectorSigs: params.recentVectorSigs?.slice(0, 32),
    recentTitles: params.recentTitles,
    nonce: highEntropyNonce,
    prompt: verbatimPrompt,
    original_prompt: verbatimPrompt,
    notes: params.notes,
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
    variationHint: params.variationHint,
    artStyle: params.artStyle,
  });

  let res: Response | null = null;
  let lastFetchErr: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 48_000);
    try {
      const candidate = await fetch('/api/ai/motion-scene', {
        method: 'POST',
        cache: 'no-store',
        headers,
        body: requestBody,
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      if (
        (candidate.status === 502 || candidate.status === 503 || candidate.status === 504) &&
        attempt < 2
      ) {
        await new Promise((r) => window.setTimeout(r, 700));
        continue;
      }
      res = candidate;
      break;
    } catch (fetchErr) {
      window.clearTimeout(timeoutId);
      lastFetchErr = fetchErr;
      if (attempt < 2) {
        await new Promise((r) => window.setTimeout(r, 700));
        continue;
      }
    }
  }

  if (!res) {
    console.warn('[motion-scene] network/timeout failure:', lastFetchErr);
    throw new MotionApiError(
      'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      0,
      'NETWORK_ERROR'
    );
  }

  let data = (await res.json().catch(() => ({}))) as {
    scene?: MotionScene;
    quota?: QuotaUpdate | null;
    request_id?: string;
    seed?: number;
    applied_style_mode?: MotionStyleModeId;
    diversificationMeta?: MotionDiversificationMeta;
    promptIntegrity?: PromptIntegritySummary;
    code?: string;
    message?: string;
  };

  if (res.status === 402 || data.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      data.message || 'এই মাসের ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! নিজের Google API Key দিন বা প্রো নিন।'
    );
  }

  if (res.ok && data.code === 'QUOTA_CLIENT_COMMIT_REQUIRED') {
    try {
      data = await resolveClientCommittedQuotaIfRequired(data, token);
    } catch (claimErr) {
      if (claimErr instanceof QuotaExceededError) throw claimErr;
      if (claimErr instanceof SealedQuotaClaimError) {
        throw new MotionApiError(
          claimErr.message,
          claimErr.code === 'FEATURE_DISABLED' ? 403 : 503,
          claimErr.code === 'FEATURE_DISABLED' ? 'FEATURE_DISABLED' : 'QUOTA_RECORD_FAILED'
        );
      }
      throw new MotionApiError(
        claimErr instanceof Error ? claimErr.message : 'ভিডিও কোটা আপডেট করা যায়নি।',
        503,
        'QUOTA_RECORD_FAILED'
      );
    }
  }

  if (!res.ok || !data.scene) {
    throw new MotionApiError(
      data.message || `মোশন তৈরি করা যায়নি (HTTP ${res.status})।`,
      res.status,
      data.code || 'MOTION_API_ERROR'
    );
  }

  const sanitized = sanitizeMotionScene(data.scene, params.motionStyle);
  const enriched = enrichMotionSceneFromPrompt(
    sanitized,
    explicitArchetype ? '' : params.prompt || '',
    params.mode === 'image' && params.visualMatch === 'exact'
  );

  const finalRequestId = data.request_id || enriched.request_id || requestId;
  const finalSeed = typeof data.seed === 'number' ? data.seed : enriched.seed;
  const finalStyleMode = data.applied_style_mode || enriched.applied_style_mode;
  const finalMeta = data.diversificationMeta || enriched.diversificationMeta;
  const finalPromptIntegrity = data.promptIntegrity || enriched.promptIntegrity;

  if (finalMeta) {
    savePromptDiversificationRecord(params.prompt || '', finalMeta);
  }

  const trackedScene: MotionScene = {
    ...enriched,
    seed: finalSeed,
    request_id: finalRequestId,
    ...(finalStyleMode ? { applied_style_mode: finalStyleMode } : {}),
    ...(finalMeta ? { diversificationMeta: finalMeta } : {}),
    ...(finalPromptIntegrity ? { promptIntegrity: finalPromptIntegrity } : {}),
  };

  console.info('[motion-scene]', {
    request_id: finalRequestId,
    seed: finalSeed,
    applied_style_mode: finalStyleMode,
    fidelity_score: finalPromptIntegrity?.fidelity_score,
    locked_axes: finalPromptIntegrity?.locked_axes,
    camera_mode: finalMeta?.camera_mode ?? trackedScene.vectorScene?.cameraMode,
    motion_vector: finalMeta?.motion_vector,
    similarity_score: finalMeta?.similarity_score,
    source: finalMeta?.source ?? 'ai_director',
  });

  return {
    scene: trackedScene,
    quota: data.quota ?? null,
    request_id: finalRequestId,
    seed: finalSeed,
    applied_style_mode: finalStyleMode,
    diversificationMeta: finalMeta,
    promptIntegrity: finalPromptIntegrity,
  };
}

export function loadMotionDrafts(): MotionDraft[] {
  try {
    const raw = window.localStorage.getItem(MOTION_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_DRAFTS)
      .filter((d): d is MotionDraft => Boolean(d && d.id && d.scene))
      .map((d) => ({ ...d, scene: sanitizeMotionScene(d.scene, d.scene.style) }));
  } catch {
    return [];
  }
}

export function saveMotionDrafts(drafts: MotionDraft[]): void {
  try {
    window.localStorage.setItem(MOTION_DRAFTS_STORAGE_KEY, JSON.stringify(drafts.slice(0, MAX_DRAFTS)));
  } catch {
    // Ignore storage quota overflow gracefully
  }
}

export function loadMotionFingerprints(): MotionFingerprintRecord[] {
  try {
    const raw = window.localStorage.getItem(MOTION_FINGERPRINTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_FINGERPRINTS)
      .filter((r): r is MotionFingerprintRecord => Boolean(r && r.id && r.dHash));
  } catch {
    return [];
  }
}

export function saveMotionFingerprint(record: MotionFingerprintRecord): MotionFingerprintRecord[] {
  const existing = loadMotionFingerprints().filter((r) => r.id !== record.id);
  const next = [record, ...existing].slice(0, MAX_FINGERPRINTS);
  try {
    window.localStorage.setItem(MOTION_FINGERPRINTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota overflow gracefully
  }
  return next;
}

export function loadRecentVectorSignatures(): VectorSceneSignature[] {
  try {
    const raw = window.localStorage.getItem(MOTION_GENERATED_SIGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_GENERATED_SIGS)
      .filter(
        (s): s is VectorSceneSignature =>
          Boolean(s && typeof s.cameraMode === 'string' && typeof s.bgType === 'string')
      );
  } catch {
    return [];
  }
}

export function saveRecentVectorSignature(sig: VectorSceneSignature): VectorSceneSignature[] {
  const existing = loadRecentVectorSignatures();
  const next = [sig, ...existing].slice(0, MAX_GENERATED_SIGS);
  try {
    window.localStorage.setItem(MOTION_GENERATED_SIGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota overflow gracefully
  }
  return next;
}

export function supportsWebCodecsH264(): boolean {
  return typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';
}

export function pickSupportedVideoMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.640033', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export interface ExportVideoOptions {
  scene: MotionScene;
  resolution: MotionResolution;
  quality: MotionQualityPreset;
  durationSec: number;
  fps: number;
  referenceImage?: HTMLImageElement | null;
  visualMatch?: MotionVisualMatch;
  overrides?: MotionRenderOverrides;
  onProgress?: (fraction: number, statusText?: string) => void;
  signal?: AbortSignal;
}

export interface ExportVideoResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  width: number;
  height: number;
  mimeType: string;
  encoderName: string;
  bitrateMbps: number;
  frameCount: number;
}

export function getExactFrameTimingUs(
  frameIndex: number,
  fps: number
): { timestamp: number; duration: number } {
  const safeFps = fps === 60 ? 60 : 30;
  const timestamp = Math.round((frameIndex * 1_000_000) / safeFps);
  const nextTimestamp = Math.round(((frameIndex + 1) * 1_000_000) / safeFps);
  return { timestamp, duration: nextTimestamp - timestamp };
}

export function buildH264CodecCandidates(
  width: number,
  height: number,
  fps: number,
  primaryCodec: string
): string[] {
  const is4k60 = width >= 3840 && fps > 30;
  const ordered = is4k60
    ? [
        'avc1.640034',
        'avc1.4d0034',
        'avc1.420034',
        primaryCodec,
        'avc1.640033',
        'avc1.4d0033',
        'avc1.420033',
      ]
    : width >= 3840 || height >= 2160
      ? [
          primaryCodec,
          'avc1.640033',
          'avc1.640034',
          'avc1.4d0033',
          'avc1.420033',
          'avc1.64002a',
          'avc1.42002a',
        ]
      : width >= 1920 || height >= 1080
        ? [
            primaryCodec,
            'avc1.64002a',
            'avc1.4d002a',
            'avc1.42002a',
            'avc1.640033',
            'avc1.4d0033',
            'avc1.420033',
          ]
        : [
            primaryCodec,
            'avc1.640020',
            'avc1.4d0020',
            'avc1.42001f',
            'avc1.64002a',
            'avc1.42002a',
          ];

  return Array.from(new Set(ordered));
}

async function resolveSupportedH264Configs(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  primaryCodec: string
): Promise<Array<{ config: VideoEncoderConfig; label: string }>> {
  if (!supportsWebCodecsH264()) return [];

  const codecCandidates = buildH264CodecCandidates(width, height, fps, primaryCodec);
  const attempts: Array<{ config: VideoEncoderConfig; label: string }> = [];

  for (const hardwareAcceleration of [
    'prefer-hardware',
    'no-preference',
    'prefer-software',
  ] as const) {
    let pickedForMode: { config: VideoEncoderConfig; label: string } | null = null;
    for (const bitrateMode of ['constant', 'variable'] as const) {
      for (const codec of codecCandidates) {
        // Use realtime latencyMode so H.264 emits strictly monotonic I+P frames (no out-of-order B-frames)
        // which guarantees stutter-free MP4 playback in mp4-muxer across desktop and mobile players.
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          bitrateMode,
          latencyMode: 'realtime',
          hardwareAcceleration,
          alpha: 'discard',
          avc: { format: 'avc' },
        };
        try {
          const support = await VideoEncoder.isConfigSupported(cfg);
          if (support.supported) {
            const resolved = support.config ?? cfg;
            const modeLabel =
              hardwareAcceleration === 'prefer-software'
                ? 'Software'
                : hardwareAcceleration === 'prefer-hardware'
                  ? 'Hardware'
                  : 'Auto';
            pickedForMode = {
              config: {
                ...resolved,
                codec: resolved.codec || cfg.codec,
                width,
                height,
                bitrate,
                framerate: fps,
                latencyMode: 'realtime',
                alpha: 'discard',
                avc: { format: 'avc' },
              },
              label: modeLabel,
            };
            break;
          }
        } catch {
          // try next codec candidate
        }
      }
      if (pickedForMode) break;
    }
    if (pickedForMode) {
      const isDup = attempts.some(
        (a) =>
          a.config.codec === pickedForMode!.config.codec &&
          a.config.hardwareAcceleration === pickedForMode!.config.hardwareAcceleration &&
          a.config.bitrateMode === pickedForMode!.config.bitrateMode
      );
      if (!isDup) attempts.push(pickedForMode);
    }
  }

  return attempts;
}

async function waitForEncoderQueue(
  encoder: VideoEncoder,
  maxQueue: number,
  signal?: AbortSignal,
  getError?: () => Error | null
): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue && encoder.state === 'configured') {
    if (signal?.aborted) {
      throw new DOMException('Export aborted', 'AbortError');
    }
    const err = getError?.();
    if (err) throw err;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let timer = 0;
      const finish = (abortErr?: unknown) => {
        if (settled) return;
        settled = true;
        if (timer) window.clearTimeout(timer);
        encoder.removeEventListener('dequeue', onDequeue);
        signal?.removeEventListener('abort', onAbort);
        if (abortErr) reject(abortErr);
        else resolve();
      };
      const onDequeue = () => {
        if (encoder.encodeQueueSize <= maxQueue || encoder.state !== 'configured') {
          finish();
        }
      };
      const onAbort = () => finish(new DOMException('Export aborted', 'AbortError'));
      encoder.addEventListener('dequeue', onDequeue);
      signal?.addEventListener('abort', onAbort, { once: true });
      timer = window.setTimeout(() => finish(), 120);
    });
  }
}

async function encodeMp4WithConfig(
  opts: ExportVideoOptions,
  encoderConfig: VideoEncoderConfig,
  encoderModeLabel: string,
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  totalFrames: number
): Promise<ExportVideoResult> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // Avoid desynchronized: true so VideoFrame always captures a fully committed 2D canvas paint.
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError: Error | null = null;
  let lastChunkTimestampUs = -1;
  let outputFrameCount = 0;

  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        if (lastChunkTimestampUs !== -1 && chunk.timestamp <= lastChunkTimestampUs) {
          throw new Error(
            `Non-monotonic video timestamp detected (${lastChunkTimestampUs} -> ${chunk.timestamp})`
          );
        }
        lastChunkTimestampUs = chunk.timestamp;
        outputFrameCount += 1;
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encodeError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(encoderConfig);

  // 1-second GOP keeps playback, seeking, and seamless looping smooth on desktop and mobile decoders.
  const keyFrameInterval = fps;
  const maxQueueSize = width >= 3840 ? 4 : 6;
  let lastYieldMs = performance.now();

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal?.aborted) {
        throw new DOMException('Export aborted', 'AbortError');
      }
      if (encodeError) throw encodeError;

      const t = i / totalFrames;
      renderMotionFrame(
        ctx,
        opts.scene,
        width,
        height,
        t,
        opts.referenceImage,
        opts.visualMatch,
        opts.overrides
      );

      const { timestamp, duration } = getExactFrameTimingUs(i, fps);
      const frame = new VideoFrame(canvas, {
        timestamp,
        duration,
        alpha: 'discard',
      });

      encoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      await waitForEncoderQueue(encoder, maxQueueSize, opts.signal, () => encodeError);

      const now = performance.now();
      if (now - lastYieldMs >= 32 || i === totalFrames - 1) {
        lastYieldMs = now;
        opts.onProgress?.(
          (i + 1) / totalFrames,
          `ফ্রেম ${i + 1}/${totalFrames} · H.264 MP4 (${Math.round(bitrate / 1_000_000)} Mbps)`
        );
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    opts.onProgress?.(0.99, 'MP4 ফাইল ফাইনাল করা হচ্ছে...');
    await encoder.flush();
    if (encodeError) throw encodeError;
    if (outputFrameCount === 0) {
      throw new Error('ভিডিও এনকোডার কোনো ফ্রেম তৈরি করেনি।');
    }
    muxer.finalize();
  } finally {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore close errors
    }
  }

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  if (blob.size === 0) {
    throw new Error('MP4 ভিডিও ফাইল খালি হয়েছে।');
  }

  return {
    blob,
    ext: 'mp4',
    width,
    height,
    mimeType: 'video/mp4',
    encoderName: `Studio H.264 MP4 (${encoderModeLabel})`,
    bitrateMbps: Math.round(bitrate / 1_000_000),
    frameCount: outputFrameCount,
  };
}

async function exportWithWebCodecsMp4(opts: ExportVideoOptions): Promise<ExportVideoResult | null> {
  const { width, height, h264Codec } = RESOLUTION_MAP[opts.resolution];
  const bitrate = getTargetBitrate(opts.resolution, opts.quality);
  const durationSec = Math.max(5, Math.min(20, opts.durationSec || 8));
  const fps = opts.fps === 60 ? 60 : 30;
  const totalFrames = Math.round(durationSec * fps);

  const encoderAttempts = await resolveSupportedH264Configs(width, height, fps, bitrate, h264Codec);
  if (encoderAttempts.length === 0) return null;

  let lastErr: unknown = null;
  for (let i = 0; i < encoderAttempts.length; i++) {
    const attempt = encoderAttempts[i];
    try {
      return await encodeMp4WithConfig(
        opts,
        attempt.config,
        attempt.label,
        width,
        height,
        fps,
        bitrate,
        totalFrames
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastErr = err;
      console.warn(
        `WebCodecs H.264 attempt (${attempt.label} / ${attempt.config.codec}) failed, trying next:`,
        err
      );
    }
  }

  if (lastErr) throw lastErr;
  return null;
}

async function exportWithMediaRecorderFallback(opts: ExportVideoOptions): Promise<ExportVideoResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('আপনার ব্রাউজার ভিডিও রেকর্ডিং সাপোর্ট করে না। সর্বশেষ Chrome বা Edge ব্যবহার করুন।');
  }

  const { width, height } = RESOLUTION_MAP[opts.resolution];
  const bitrate = getTargetBitrate(opts.resolution, opts.quality);
  const durationSec = Math.max(5, Math.min(20, opts.durationSec || 8));
  const fps = opts.fps === 60 ? 60 : 30;
  const totalFrames = Math.round(durationSec * fps);
  const frameIntervalMs = 1000 / fps;
  const totalMs = durationSec * 1000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');

  renderMotionFrame(ctx, opts.scene, width, height, 0, opts.referenceImage, opts.visualMatch, opts.overrides);

  const { mimeType, ext } = pickSupportedVideoMimeType();
  const probeStream = canvas.captureStream(0);
  const probeTrack = probeStream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const supportsManualFrame = typeof probeTrack?.requestFrame === 'function';

  const stream = supportsManualFrame ? probeStream : canvas.captureStream(fps);
  if (!supportsManualFrame) {
    probeStream.getTracks().forEach((tr) => tr.stop());
  }
  const videoTrack = supportsManualFrame
    ? (stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined)
    : undefined;

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return await new Promise<ExportVideoResult>((resolve, reject) => {
    let rafId = 0;
    let timerId = 0;
    let settled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      stream.getTracks().forEach((tr) => tr.stop());
      opts.signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      reject(new DOMException('Export aborted', 'AbortError'));
    };

    opts.signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('ভিডিও এনকোডিংয়ে সমস্যা হয়েছে। 1080p দিয়ে আবার চেষ্টা করুন।'));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(new Error('ভিডিও ফাইল খালি হয়েছে। আবার চেষ্টা করুন।'));
        return;
      }
      resolve({
        blob,
        ext,
        width,
        height,
        mimeType,
        encoderName: `MediaRecorder (${ext.toUpperCase()})`,
        bitrateMbps: Math.round(bitrate / 1_000_000),
        frameCount: totalFrames,
      });
    };

    // Larger timeslice reduces main-thread flush pauses while recording.
    recorder.start(1000);
    const startMs = performance.now();

    if (supportsManualFrame && videoTrack) {
      let frameIndex = 0;
      const stepFrame = () => {
        if (settled) return;
        const fraction = frameIndex / totalFrames;
        renderMotionFrame(
          ctx,
          opts.scene,
          width,
          height,
          fraction,
          opts.referenceImage,
          opts.visualMatch,
          opts.overrides
        );
        videoTrack.requestFrame();
        frameIndex += 1;
        opts.onProgress?.(
          Math.min(1, frameIndex / totalFrames),
          `ফ্রেম ${frameIndex}/${totalFrames} (${ext.toUpperCase()})`
        );

        if (frameIndex >= totalFrames) {
          timerId = window.setTimeout(() => {
            if (settled) return;
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch (err) {
              if (!settled) {
                settled = true;
                cleanup();
                reject(err);
              }
            }
          }, Math.ceil(frameIntervalMs));
          return;
        }

        const nextTargetMs = startMs + frameIndex * frameIntervalMs;
        const delayMs = Math.max(0, nextTargetMs - performance.now());
        timerId = window.setTimeout(stepFrame, delayMs);
      };
      stepFrame();
      return;
    }

    const tick = () => {
      if (settled) return;
      const elapsed = performance.now() - startMs;
      const fraction = Math.min(1, elapsed / totalMs);
      renderMotionFrame(
        ctx,
        opts.scene,
        width,
        height,
        fraction,
        opts.referenceImage,
        opts.visualMatch,
        opts.overrides
      );
      opts.onProgress?.(fraction, `রেকর্ডিং ${Math.round(fraction * 100)}% (${ext.toUpperCase()})`);

      if (elapsed >= totalMs) {
        try {
          recorder.stop();
        } catch (err) {
          if (!settled) {
            settled = true;
            cleanup();
            reject(err);
          }
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

/**
 * Exports a true studio-grade 4K / 1080p / 720p seamless looping video.
 * Uses frame-accurate CFR WebCodecs H.264 MP4 muxing (monotonic I+P frames, exact frame pacing,
 * hardware-to-software automatic retry) when available, falling back to manual-frame MediaRecorder.
 */
export async function exportMotionVideo(opts: ExportVideoOptions): Promise<ExportVideoResult> {
  try {
    const mp4Result = await exportWithWebCodecsMp4(opts);
    if (mp4Result) return mp4Result;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    console.warn('WebCodecs H.264 unavailable, falling back to MediaRecorder:', err);
  }
  return await exportWithMediaRecorderFallback(opts);
}

/**
 * Exports a crisp 4K / 1080p / 720p PNG still frame from the current MotionScene.
 */
export async function exportMotionStillPng(
  scene: MotionScene,
  resolution: MotionResolution,
  t = 0.25,
  referenceImage?: HTMLImageElement | null,
  visualMatch: MotionVisualMatch = 'remix',
  overrides?: MotionRenderOverrides
): Promise<Blob> {
  const { width, height } = RESOLUTION_MAP[resolution];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');
  renderMotionFrame(ctx, scene, width, height, t, referenceImage, visualMatch, overrides);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG তৈরি করা যায়নি।'));
    }, 'image/png');
  });
}

export function slugifyMotionTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'roy-motion-loop'
  );
}
