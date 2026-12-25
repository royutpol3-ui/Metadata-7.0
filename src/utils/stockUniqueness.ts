import { pickLuxuryCommercialPalette, type MotionScene } from './motionEngine.ts';

export interface MotionFingerprintRecord {
  id: string;
  title: string;
  archetype: string;
  heroSubject: string;
  palette: string[];
  copySpaceSide: string;
  layoutVariant?: number;
  dHash: string; // 64-bit hex string computed from 9x8 canvas luma
  exportedAt: string;
}

export interface UniquenessAssessment {
  similarityPercent: number; // 0..100 (100 = identical)
  uniquenessPercent: number; // 0..100 (100 = completely unique)
  level: 'unique' | 'caution' | 'similar';
  closestTitle: string | null;
  reasons: string[];
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(1, Math.max(0, s));
  const lig = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Computes a 64-bit difference hash (dHash) from an RGBA canvas pixel grid (9x8).
 * Works cleanly in both browser and Node unit tests.
 */
export function computeDHashFromRgba(rgba: Uint8ClampedArray | number[], width = 9, height = 8): string {
  const gray: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lum = 0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0);
      gray.push(lum);
    }
  }
  let bits = '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      bits += gray[y * width + x] < gray[y * width + x + 1] ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export function computeCanvasDHash(sourceCanvas: HTMLCanvasElement): string {
  const tiny = document.createElement('canvas');
  tiny.width = 9;
  tiny.height = 8;
  const ctx = tiny.getContext('2d');
  if (!ctx) return '0000000000000000';
  ctx.drawImage(sourceCanvas, 0, 0, 9, 8);
  const data = ctx.getImageData(0, 0, 9, 8).data;
  return computeDHashFromRgba(data, 9, 8);
}

export function hammingDistanceHex(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

export function paletteSimilarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const ha = a.map(hexToHsl);
  const hb = b.map(hexToHsl);
  let sum = 0;
  for (const ca of ha) {
    let best = 0;
    for (const cb of hb) {
      const dh = Math.min(Math.abs(ca.h - cb.h), 360 - Math.abs(ca.h - cb.h)) / 180;
      const ds = Math.abs(ca.s - cb.s);
      const dl = Math.abs(ca.l - cb.l);
      const sim = Math.max(0, 1 - (dh * 0.65 + ds * 0.2 + dl * 0.15));
      if (sim > best) best = sim;
    }
    sum += best;
  }
  return sum / ha.length;
}

/**
 * Compares a candidate MotionScene & perceptual dHash against previously created/exported videos
 * to flag potential "Similar Content" rejections BEFORE uploading to Adobe Stock / Shutterstock.
 */
export function assessStockUniqueness(
  scene: MotionScene,
  dHash: string,
  history: MotionFingerprintRecord[],
  excludeId?: string | null
): UniquenessAssessment {
  const others = history.filter((h) => h.id !== excludeId);
  if (others.length === 0) {
    return {
      similarityPercent: 0,
      uniquenessPercent: 100,
      level: 'unique',
      closestTitle: null,
      reasons: [],
    };
  }

  let worstSim = 0;
  let closestTitle: string | null = null;
  let worstReasons: string[] = [];

  for (const rec of others) {
    const reasons: string[] = [];
    const hashDist = dHash && rec.dHash ? hammingDistanceHex(dHash, rec.dHash) : 32;
    const visualSim = Math.max(0, 1 - hashDist / 64); // 0..1
    const colSim = paletteSimilarity(scene.palette, rec.palette);
    const sameArch = rec.archetype === scene.archetype;
    const sameHero =
      Boolean(scene.heroSubject) &&
      scene.heroSubject !== 'none' &&
      rec.heroSubject === scene.heroSubject;
    const sameCopy = rec.copySpaceSide === (scene.copySpaceSide || 'none');
    const sameVariant =
      typeof rec.layoutVariant === 'number' &&
      typeof scene.layoutVariant === 'number' &&
      rec.layoutVariant % 8 === scene.layoutVariant % 8;

    if (sameArch) reasons.push('একই ভিজ্যুয়াল স্টাইল');
    if (sameHero) reasons.push('একই ফোকাল অবজেক্ট');
    if (sameArch && sameVariant) reasons.push('একই লেআউট কম্পোজিশন');
    if (colSim > 0.72) reasons.push('খুব কাছাকাছি কালার প্যালেট');
    if (visualSim > 0.68) reasons.push('ফ্রেম কম্পোজিশন অনেকটা এক');

    const weighted =
      visualSim * 0.42 +
      colSim * 0.28 +
      (sameArch ? 0.16 : 0) +
      (sameHero ? 0.08 : 0) +
      (sameCopy && sameArch ? 0.03 : 0) +
      (sameVariant && sameArch ? 0.03 : 0);

    const simPct = Math.round(Math.min(100, Math.max(0, weighted * 100)));
    if (simPct > worstSim) {
      worstSim = simPct;
      closestTitle = rec.title;
      worstReasons = reasons;
    }
  }

  const uniquenessPercent = Math.max(0, 100 - worstSim);
  const level: UniquenessAssessment['level'] =
    worstSim >= 66 ? 'similar' : worstSim >= 46 ? 'caution' : 'unique';

  return {
    similarityPercent: worstSim,
    uniquenessPercent,
    level,
    closestTitle,
    reasons: worstReasons,
  };
}

/**
 * Mutates a MotionScene (hue shift, layoutVariant, camera roll, angle, focal position,
 * copy space, seed, polygon sides) so it remains faithful to the prompt's subject while
 * becoming strongly distinct for stock submission.
 */
export function diversifyMotionScene(
  scene: MotionScene,
  stepNonce = Date.now(),
  opts?: {
    rotateArchetype?: boolean;
    avoidArchetypes?: MotionScene['archetype'][];
    avoidPaletteKeys?: string[];
    useLuxuryPalette?: boolean;
  }
): MotionScene {
  const safeNonce = Math.abs(Math.floor(stepNonce)) || 1;
  const hueShift = 58 + ((safeNonce % 190) + 25);
  const newSeed = (Math.abs(Math.floor(scene.seed * 1.37 + (safeNonce % 7919))) % 890_000) + 1000;
  const shiftedPalette = opts?.useLuxuryPalette
    ? pickLuxuryCommercialPalette('', newSeed, opts.avoidPaletteKeys || [])
    : scene.palette.map((hex, i) => {
        const hsl = hexToHsl(hex);
        // Shift hue decisively across stops while preserving business-class luminance hierarchy
        const delta = i === 0 ? hueShift * 0.55 : i === 1 ? hueShift : hueShift + ((newSeed % 55) - 27);
        const satCap = Math.min(0.88, Math.max(0.24, hsl.s + ((newSeed % 11) - 5) * 0.018));
        return hslToHex(hsl.h + delta, satCap, hsl.l);
      });

  const copySides = ['none', 'left', 'right'] as const;
  const currentCopy = scene.copySpaceSide || 'none';
  const nextCopy =
    copySides[(copySides.indexOf(currentCopy as (typeof copySides)[number]) + 1) % copySides.length];

  const focalX = nextCopy === 'left' ? 71 : nextCopy === 'right' ? 29 : 26 + (newSeed % 48);
  const focalY = 28 + ((newSeed >> 2) % 44);
  const nextVariant = ((scene.layoutVariant ?? 0) + 1 + (newSeed % 7)) % 8;
  const nextRoll = (((newSeed % 28) - 14) || 5);
  const nextHueSecondary = ((newSeed % 90) - 45);
  const nextDepth = 2 + (newSeed % 3);

  let nextArchetype = scene.archetype;
  if (opts?.rotateArchetype) {
    const pool: MotionScene['archetype'][] = [
      'landscape',
      'tunnel',
      'rain',
      'mandala',
      'dna',
      'ocean',
      'aurora',
      'matrix_grid',
      'fireworks',
      'leaves_petals',
      'geometric',
      'liquid_silk',
    ];
    const blocked = new Set<MotionScene['archetype']>([scene.archetype, ...(opts.avoidArchetypes || [])]);
    const candidates = pool.filter((a) => !blocked.has(a));
    if (candidates.length > 0) {
      nextArchetype = candidates[newSeed % candidates.length];
    }
  }

  return {
    ...scene,
    archetype: nextArchetype,
    seed: newSeed,
    layoutVariant: nextVariant,
    cameraRollDeg: nextRoll,
    secondaryHueShiftDeg: nextHueSecondary,
    depthLayers: nextDepth,
    palette: shiftedPalette,
    backgroundAngleDeg: (scene.backgroundAngleDeg + 67 + (newSeed % 83)) % 360,
    polygonSides: 3 + (((scene.polygonSides ?? 6) - 2 + 2 + (newSeed % 5)) % 9),
    directionAngleDeg: (((scene.directionAngleDeg ?? 95) + 42 + (newSeed % 110)) % 360) - 180,
    copySpaceSide: nextCopy,
    focalX,
    focalY,
    focalScale: 0.72 + ((newSeed % 58) / 100),
    filmGrain: Math.max(0.048, Math.min(0.11, scene.filmGrain + ((newSeed % 3) - 1) * 0.01)),
    meshBlobs: scene.meshBlobs.map((b, idx) => ({
      ...b,
      color: shiftedPalette[(idx + 1) % shiftedPalette.length],
      x: ((100 - b.x + idx * 23 + (newSeed % 19)) % 88) + 6,
      y: ((100 - b.y + idx * 17 + (newSeed % 17)) % 84) + 8,
      phase: (b.phase + 0.37 + idx * 0.14) % 1,
    })),
    particles: scene.particles.map((p, idx) => ({
      ...p,
      color: shiftedPalette[shiftedPalette.length - 1 - (idx % shiftedPalette.length)],
      seed: newSeed + 101 + idx * 47,
      driftX: p.driftX === 0 ? (newSeed % 2 === 0 ? 1 : -1) : -p.driftX,
    })),
    waves: scene.waves.map((w, idx) => ({
      ...w,
      color: shiftedPalette[(idx + 1) % shiftedPalette.length],
      phase: (w.phase + 0.41 + (idx * 0.13)) % 1,
      frequency: Math.max(0.8, Math.min(4.5, w.frequency + (idx % 2 === 0 ? 0.55 : -0.4))),
    })),
    ribbons: scene.ribbons.map((r, idx) => ({
      ...r,
      colorA: shiftedPalette[(idx + 1) % shiftedPalette.length],
      colorB: shiftedPalette[(idx + 2) % shiftedPalette.length],
      phase: (r.phase + 0.33 + idx * 0.17) % 1,
    })),
    mountains: scene.mountains.map((m, idx) => ({
      ...m,
      color: shiftedPalette[Math.min(idx, shiftedPalette.length - 1)],
      seed: newSeed + idx * 59,
      peaks: 3 + ((m.peaks + 2 + (newSeed % 3)) % 8),
    })),
  };
}
