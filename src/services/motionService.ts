import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  getAuthBearerToken,
  getUserGeminiApiKeys,
  QuotaExceededError,
  type QuotaUpdate,
} from './aiService';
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
import type { MotionArtStyle } from '../utils/vectorSceneRenderer';
import type { MotionFingerprintRecord } from '../utils/stockUniqueness';

const MOTION_DRAFTS_STORAGE_KEY = 'roy-metadata-pro:motion-drafts:v1';
const MOTION_FINGERPRINTS_KEY = 'roy-metadata-pro:motion-export-fingerprints:v1';
const MAX_DRAFTS = 16;
const MAX_FINGERPRINTS = 60;

export interface GenerateMotionSceneParams {
  mode: MotionMode;
  visualMatch: MotionVisualMatch;
  motionStyle: MotionStyle;
  archetypePreference?: MotionArchetype | 'auto';
  heroSubjectPreference?: MotionHeroSubject | 'auto';
  copySpaceSide?: CopySpaceSide | 'auto';
  avoidArchetypes?: MotionArchetype[];
  recentTitles?: string[];
  nonce?: number;
  prompt?: string;
  notes?: string;
  imageBase64?: string;
  mimeType?: string;
  variationHint?: string;
  artStyle?: MotionArtStyle;
  userApiKey?: string;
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
): Promise<{ scene: MotionScene; quota: QuotaUpdate | null }> {
  const token = await getAuthBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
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

  const res = await fetch('/api/ai/motion-scene', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: params.mode,
      visualMatch: params.visualMatch,
      motionStyle: params.motionStyle,
      archetypePreference: explicitArchetype,
      heroSubjectPreference: explicitHero,
      copySpaceSide: explicitCopySpace,
      avoidArchetypes: params.avoidArchetypes,
      recentTitles: params.recentTitles,
      nonce: params.nonce ?? Math.floor(Math.random() * 89999) + 1000,
      prompt: params.prompt,
      notes: params.notes,
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      variationHint: params.variationHint,
      artStyle: params.artStyle,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    scene?: MotionScene;
    quota?: QuotaUpdate | null;
    code?: string;
    message?: string;
  };

  if (res.status === 402 || data.code === 'QUOTA_EXCEEDED') {
    throw new QuotaExceededError(
      data.message || 'এই মাসের ফ্রি ভিডিও লিমিট শেষ হয়ে গেছে! নিজের Google API Key দিন বা প্রো নিন।'
    );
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

  return {
    scene: enriched,
    quota: data.quota ?? null,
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

async function resolveSupportedH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  primaryCodec: string
): Promise<VideoEncoderConfig | null> {
  if (!supportsWebCodecsH264()) return null;

  const codecCandidates = Array.from(
    new Set([primaryCodec, 'avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.4d0033', 'avc1.420033', 'avc1.42002a'])
  );

  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
    for (const bitrateMode of ['variable', 'constant'] as const) {
      for (const codec of codecCandidates) {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          bitrateMode,
          latencyMode: hardwareAcceleration === 'prefer-hardware' ? 'realtime' : 'quality',
          hardwareAcceleration,
        };
        try {
          const support = await VideoEncoder.isConfigSupported(cfg);
          if (support.supported) {
            return support.config ?? cfg;
          }
        } catch {
          // try next codec candidate
        }
      }
    }
  }
  return null;
}

async function exportWithWebCodecsMp4(opts: ExportVideoOptions): Promise<ExportVideoResult | null> {
  const { width, height, h264Codec } = RESOLUTION_MAP[opts.resolution];
  const bitrate = getTargetBitrate(opts.resolution, opts.quality);
  const durationSec = Math.max(5, Math.min(20, opts.durationSec || 8));
  const fps = opts.fps === 60 ? 60 : 30;
  const totalFrames = Math.round(durationSec * fps);

  const encoderConfig = await resolveSupportedH264Config(width, height, fps, bitrate, h264Codec);
  if (!encoderConfig) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx =
    canvas.getContext('2d', { alpha: false, desynchronized: true }) ??
    canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(encoderConfig);

  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyFrameInterval = fps * 2;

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

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      encoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      // Deeper queue backpressure keeps GPU/CPU H.264 encoder saturated with low RAM usage
      while (encoder.encodeQueueSize > 14) {
        if (opts.signal?.aborted) {
          throw new DOMException('Export aborted', 'AbortError');
        }
        await new Promise((r) => setTimeout(r, 4));
      }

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
    encoderName: 'Studio H.264 MP4 (WebCodecs)',
    bitrateMbps: Math.round(bitrate / 1_000_000),
    frameCount: totalFrames,
  };
}

async function exportWithMediaRecorderFallback(opts: ExportVideoOptions): Promise<ExportVideoResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('আপনার ব্রাউজার ভিডিও রেকর্ডিং সাপোর্ট করে না। সর্বশেষ Chrome বা Edge ব্যবহার করুন।');
  }

  const { width, height } = RESOLUTION_MAP[opts.resolution];
  const bitrate = getTargetBitrate(opts.resolution, opts.quality);
  const durationSec = Math.max(5, Math.min(20, opts.durationSec || 8));
  const fps = opts.fps === 60 ? 60 : 30;
  const totalMs = durationSec * 1000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');

  renderMotionFrame(ctx, opts.scene, width, height, 0, opts.referenceImage, opts.visualMatch, opts.overrides);

  const { mimeType, ext } = pickSupportedVideoMimeType();
  const stream = canvas.captureStream(fps);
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
    let settled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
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
        frameCount: Math.round(durationSec * fps),
      });
    };

    recorder.start(200);
    const startMs = performance.now();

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
 * Uses frame-accurate WebCodecs H.264 MP4 muxing (constant high bitrate, zero dropped frames)
 * when available, falling back seamlessly to high-bitrate MediaRecorder.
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
