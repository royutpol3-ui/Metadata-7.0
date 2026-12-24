import {
  isMeaninglessFilename,
  sanitizeAndRankKeywords,
  sanitizeStockDescription,
  sanitizeStockTitle,
  type StockAssetType,
} from './metadataQuality.ts';
import type {
  NicheAssetType,
  NichePromptItem,
  TrendAssetFilter,
  TrendingNicheItem,
  TrendWindowDays,
} from './trendingNiches.ts';

export type LocalMotionArchetype =
  | 'tunnel'
  | 'rain'
  | 'mandala'
  | 'dna'
  | 'ocean'
  | 'aurora'
  | 'fireworks'
  | 'leaves_petals'
  | 'landscape'
  | 'matrix_grid'
  | 'liquid_silk'
  | 'geometric';

export interface LocalVisualAnalysis {
  width: number;
  height: number;
  aspectRatio: string;
  orientation: 'landscape' | 'portrait' | 'square';
  dominantHexes: string[];
  colorNames: string[];
  brightnessMood: 'bright airy' | 'balanced natural' | 'moody dark';
  saturationMood: 'vibrant colorful' | 'rich saturated' | 'muted minimalist';
  colorTemp: 'warm golden' | 'cool crisp' | 'neutral balanced';
  contrastLevel: 'high contrast' | 'soft tonal';
  focalX?: number;
  focalY?: number;
  edgeDensity?: 'low' | 'medium' | 'high';
  orientationFlow?: 'horizontal' | 'vertical' | 'radial' | 'diagonal';
  horizonRatio?: number;
  suggestedArchetype?: LocalMotionArchetype;
  suggestedCopySpace?: 'none' | 'left' | 'right' | 'center';
  motionEnergy?: 'calm' | 'balanced' | 'dynamic';
}

export interface ImageMotionStatsInput {
  avgLum: number;
  stdLum: number;
  avgSat: number;
  avgWarm: number;
  topLum: number;
  bottomLum: number;
  centerLum: number;
  edgeLum: number;
  gradH: number;
  gradV: number;
  gradDiag: number;
  edgeRatio: number;
  leftBusy: number;
  rightBusy: number;
  focalX: number;
  focalY: number;
  greenShare: number;
  blueShare: number;
  redWarmShare: number;
  dominantNames?: string[];
}

export function inferMotionFromImageStats(stats: ImageMotionStatsInput): {
  focalX: number;
  focalY: number;
  edgeDensity: 'low' | 'medium' | 'high';
  orientationFlow: 'horizontal' | 'vertical' | 'radial' | 'diagonal';
  horizonRatio: number;
  suggestedArchetype: LocalMotionArchetype;
  suggestedCopySpace: 'none' | 'left' | 'right' | 'center';
  motionEnergy: 'calm' | 'balanced' | 'dynamic';
} {
  const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const focalX = Math.round(clampN(stats.focalX, 16, 84));
  const focalY = Math.round(clampN(stats.focalY, 18, 82));

  const edgeDensity: 'low' | 'medium' | 'high' =
    stats.edgeRatio > 0.24 ? 'high' : stats.edgeRatio > 0.11 ? 'medium' : 'low';

  const radialScore = Math.abs(stats.centerLum - stats.edgeLum) / 255;
  const distFromCenter = Math.hypot((focalX - 50) / 50, (focalY - 50) / 50);
  const totalGrad = Math.max(1e-4, stats.gradH + stats.gradV + stats.gradDiag);
  const hFrac = stats.gradH / totalGrad;
  const vFrac = stats.gradV / totalGrad;
  const dFrac = stats.gradDiag / totalGrad;

  let orientationFlow: 'horizontal' | 'vertical' | 'radial' | 'diagonal';
  if (radialScore > 0.16 && distFromCenter < 0.42) {
    orientationFlow = 'radial';
  } else if (dFrac > Math.max(hFrac, vFrac) * 0.96 && dFrac > 0.31) {
    orientationFlow = 'diagonal';
  } else if (vFrac > hFrac * 1.18) {
    // Strong horizontal edges mean vertical luminance gradient (horizons, mountains, waves)
    orientationFlow = 'horizontal';
  } else if (hFrac > vFrac * 1.18) {
    // Strong vertical edges mean horizontal luminance gradient (rain, aurora curtains, bars)
    orientationFlow = 'vertical';
  } else {
    orientationFlow = stats.stdLum > 58 ? 'radial' : 'horizontal';
  }

  const horizonDiff = (stats.topLum - stats.bottomLum) / 255;
  const horizonRatio = Number(
    clampN(0.5 + (horizonDiff > 0.1 ? 0.08 : horizonDiff < -0.1 ? -0.06 : 0) + (focalY - 50) * 0.002, 0.28, 0.76).toFixed(2)
  );

  let suggestedCopySpace: 'none' | 'left' | 'right' | 'center' = 'none';
  if (stats.leftBusy < stats.rightBusy * 0.62 && stats.leftBusy < 0.16) {
    suggestedCopySpace = 'left';
  } else if (stats.rightBusy < stats.leftBusy * 0.62 && stats.rightBusy < 0.16) {
    suggestedCopySpace = 'right';
  }

  const motionEnergy: 'calm' | 'balanced' | 'dynamic' =
    stats.stdLum > 68 && stats.avgSat > 0.36 && edgeDensity === 'high'
      ? 'dynamic'
      : stats.stdLum < 42 && edgeDensity === 'low'
        ? 'calm'
        : 'balanced';

  const isDark = stats.avgLum < 96;
  const isBright = stats.avgLum > 162;
  const isWarm = stats.avgWarm > 16 || stats.redWarmShare > 0.36;
  const isCool = stats.avgWarm < -12 || stats.blueShare > 0.34;
  const isGreen = stats.greenShare > 0.3 && !isCool;
  const hasHighContrast = stats.stdLum > 62;

  let suggestedArchetype: LocalMotionArchetype = 'liquid_silk';

  if (orientationFlow === 'radial') {
    if (isDark && hasHighContrast && stats.avgSat > 0.38) {
      suggestedArchetype = stats.centerLum > stats.edgeLum + 26 ? 'tunnel' : 'fireworks';
    } else if (isWarm && stats.avgLum >= 70) {
      suggestedArchetype = 'mandala';
    } else if (edgeDensity === 'high' && stats.stdLum > 54) {
      suggestedArchetype = 'geometric';
    } else {
      suggestedArchetype = isDark ? 'tunnel' : 'mandala';
    }
  } else if (orientationFlow === 'vertical') {
    if (isDark && isCool && stats.topLum > stats.bottomLum) {
      suggestedArchetype = 'aurora';
    } else if (isDark && hasHighContrast) {
      suggestedArchetype = 'rain';
    } else if (isCool && !isDark) {
      suggestedArchetype = 'ocean';
    } else if (isGreen && !isDark) {
      suggestedArchetype = 'leaves_petals';
    } else {
      suggestedArchetype = 'rain';
    }
  } else if (orientationFlow === 'diagonal') {
    if (isDark && isCool && edgeDensity !== 'low') {
      suggestedArchetype = 'dna';
    } else if (hasHighContrast && edgeDensity === 'high') {
      suggestedArchetype = 'geometric';
    } else if (isGreen || (isWarm && isBright)) {
      suggestedArchetype = 'leaves_petals';
    } else {
      suggestedArchetype = 'liquid_silk';
    }
  } else {
    // horizontal flow
    if (horizonDiff > 0.14 && (isWarm || isGreen || stats.avgLum > 85)) {
      suggestedArchetype = 'landscape';
    } else if (isDark && isCool && edgeDensity === 'high') {
      suggestedArchetype = 'matrix_grid';
    } else if (isCool && stats.blueShare > 0.28) {
      suggestedArchetype = isDark && stats.topLum < stats.bottomLum ? 'ocean' : 'aurora';
    } else if (isGreen && stats.avgSat > 0.22) {
      suggestedArchetype = isBright ? 'leaves_petals' : 'landscape';
    } else if (isWarm && edgeDensity === 'low') {
      suggestedArchetype = 'liquid_silk';
    } else if (isDark && hasHighContrast) {
      suggestedArchetype = 'matrix_grid';
    } else {
      suggestedArchetype = 'liquid_silk';
    }
  }

  return {
    focalX,
    focalY,
    edgeDensity,
    orientationFlow,
    horizonRatio,
    suggestedArchetype,
    suggestedCopySpace,
    motionEnergy,
  };
}

const NAMED_COLORS: Array<{ name: string; hex: string; r: number; g: number; b: number }> = [
  { name: 'obsidian black', hex: '#0f172a', r: 15, g: 23, b: 42 },
  { name: 'charcoal gray', hex: '#334155', r: 51, g: 65, b: 85 },
  { name: 'slate gray', hex: '#64748b', r: 100, g: 116, b: 139 },
  { name: 'soft silver', hex: '#cbd5e1', r: 203, g: 213, b: 225 },
  { name: 'ivory white', hex: '#f8fafc', r: 248, g: 250, b: 252 },
  { name: 'warm cream', hex: '#f5f0e1', r: 245, g: 240, b: 225 },
  { name: 'sand beige', hex: '#d6c3a5', r: 214, g: 195, b: 165 },
  { name: 'earth brown', hex: '#785a3d', r: 120, g: 90, b: 61 },
  { name: 'terracotta', hex: '#c2653c', r: 194, g: 101, b: 60 },
  { name: 'sunset orange', hex: '#ea580c', r: 234, g: 88, b: 12 },
  { name: 'golden amber', hex: '#d97706', r: 217, g: 119, b: 6 },
  { name: 'warm gold', hex: '#eab308', r: 234, g: 179, b: 8 },
  { name: 'soft yellow', hex: '#fde047', r: 253, g: 224, b: 71 },
  { name: 'sage green', hex: '#84a98c', r: 132, g: 169, b: 140 },
  { name: 'olive green', hex: '#657a3c', r: 101, g: 122, b: 60 },
  { name: 'emerald green', hex: '#059669', r: 5, g: 150, b: 105 },
  { name: 'forest green', hex: '#14532d', r: 20, g: 83, b: 45 },
  { name: 'teal', hex: '#0d9488', r: 13, g: 148, b: 136 },
  { name: 'aqua cyan', hex: '#06b6d4', r: 6, g: 182, b: 212 },
  { name: 'sky blue', hex: '#38bdf8', r: 56, g: 189, b: 248 },
  { name: 'royal blue', hex: '#2563eb', r: 37, g: 99, b: 235 },
  { name: 'deep navy', hex: '#1e3a8a', r: 30, g: 58, b: 138 },
  { name: 'indigo', hex: '#4f46e5', r: 79, g: 70, b: 229 },
  { name: 'royal purple', hex: '#7c3aed', r: 124, g: 58, b: 237 },
  { name: 'soft lavender', hex: '#c4b5fd', r: 196, g: 181, b: 253 },
  { name: 'rose pink', hex: '#e11d48', r: 225, g: 29, b: 72 },
  { name: 'blush pink', hex: '#f472b6', r: 244, g: 114, b: 182 },
  { name: 'crimson red', hex: '#b91c1c', r: 185, g: 28, b: 28 },
];

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function closestNamedColor(r: number, g: number, b: number): string {
  let best = NAMED_COLORS[0];
  let bestDist = Infinity;
  for (const c of NAMED_COLORS) {
    const dr = r - c.r;
    const dg = g - c.g;
    const db = b - c.b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best.name;
}

function computeAspectRatioLabel(w: number, h: number): string {
  if (!w || !h) return '16:9';
  const r = w / h;
  if (Math.abs(r - 16 / 9) < 0.14) return '16:9';
  if (Math.abs(r - 3 / 2) < 0.12) return '3:2';
  if (Math.abs(r - 4 / 3) < 0.12) return '4:3';
  if (Math.abs(r - 1) < 0.12) return '1:1';
  if (Math.abs(r - 4 / 5) < 0.12) return '4:5';
  if (Math.abs(r - 2 / 3) < 0.12) return '2:3';
  if (Math.abs(r - 9 / 16) < 0.14) return '9:16';
  return r >= 1 ? '16:9' : '9:16';
}

export function defaultVisualAnalysis(): LocalVisualAnalysis {
  return {
    width: 1920,
    height: 1080,
    aspectRatio: '16:9',
    orientation: 'landscape',
    dominantHexes: ['#1e293b', '#475569', '#e2e8f0'],
    colorNames: ['slate gray', 'soft silver', 'warm cream'],
    brightnessMood: 'balanced natural',
    saturationMood: 'muted minimalist',
    colorTemp: 'neutral balanced',
    contrastLevel: 'soft tonal',
    focalX: 50,
    focalY: 50,
    edgeDensity: 'medium',
    orientationFlow: 'horizontal',
    horizonRatio: 0.5,
    suggestedArchetype: 'liquid_silk',
    suggestedCopySpace: 'none',
    motionEnergy: 'balanced',
  };
}

export async function analyzeImageVisuals(blob?: Blob | null): Promise<LocalVisualAnalysis> {
  if (!blob || typeof document === 'undefined' || typeof Image === 'undefined') {
    return defaultVisualAnalysis();
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image decode failed'));
      el.src = objectUrl;
    });
    const width = img.naturalWidth || 1920;
    const height = img.naturalHeight || 1080;
    const ratio = width / Math.max(1, height);
    const orientation: LocalVisualAnalysis['orientation'] =
      ratio > 1.12 ? 'landscape' : ratio < 0.88 ? 'portrait' : 'square';

    const sampleSize = 48;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        ...defaultVisualAnalysis(),
        width,
        height,
        aspectRatio: computeAspectRatioLabel(width, height),
        orientation,
      };
    }
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    const bucketMap = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();
    const lumGrid = new Float32Array(sampleSize * sampleSize);
    const satGrid = new Float32Array(sampleSize * sampleSize);
    const alphaGrid = new Uint8Array(sampleSize * sampleSize);

    let lumSum = 0;
    let lumSqSum = 0;
    let satSum = 0;
    let warmSum = 0;
    let topLumSum = 0;
    let topCount = 0;
    let bottomLumSum = 0;
    let bottomCount = 0;
    let centerLumSum = 0;
    let centerCount = 0;
    let edgeLumSum = 0;
    let edgeCount = 0;
    let greenCount = 0;
    let blueCount = 0;
    let redWarmCount = 0;
    let pxCount = 0;

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const idx = y * sampleSize + x;
        const i = idx * 4;
        const a = data[i + 3];
        if (a < 40) continue;
        alphaGrid[idx] = 1;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        pxCount++;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lumGrid[idx] = lum;
        lumSum += lum;
        lumSqSum += lum * lum;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        satGrid[idx] = sat;
        satSum += sat;
        warmSum += r - b;

        if (g > r * 1.12 && g > b * 1.08 && g > 48) greenCount++;
        if (b > r * 1.14 && b > 52) blueCount++;
        if (r > b * 1.25 && r > 72) redWarmCount++;

        if (y < sampleSize * 0.42) {
          topLumSum += lum;
          topCount++;
        } else if (y > sampleSize * 0.58) {
          bottomLumSum += lum;
          bottomCount++;
        }

        const nx = (x + 0.5) / sampleSize - 0.5;
        const ny = (y + 0.5) / sampleSize - 0.5;
        const rad = Math.hypot(nx, ny);
        if (rad < 0.24) {
          centerLumSum += lum;
          centerCount++;
        } else if (rad > 0.4) {
          edgeLumSum += lum;
          edgeCount++;
        }

        const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
        const existing = bucketMap.get(key);
        if (existing) {
          existing.count++;
          existing.rSum += r;
          existing.gSum += g;
          existing.bSum += b;
        } else {
          bucketMap.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
        }
      }
    }

    if (pxCount === 0) return defaultVisualAnalysis();

    const avgLum = lumSum / pxCount;
    const variance = Math.max(0, lumSqSum / pxCount - avgLum * avgLum);
    const stdLum = Math.sqrt(variance);
    const avgSat = satSum / pxCount;
    const avgWarm = warmSum / pxCount;

    // Structural gradient & saliency centroid pass
    let gradH = 0;
    let gradV = 0;
    let gradDiag = 0;
    let strongEdges = 0;
    let edgeSamples = 0;
    let leftBusySum = 0;
    let leftSamples = 0;
    let rightBusySum = 0;
    let rightSamples = 0;
    let salWeightSum = 0;
    let salXSum = 0;
    let salYSum = 0;

    for (let y = 1; y < sampleSize - 1; y++) {
      for (let x = 1; x < sampleSize - 1; x++) {
        const idx = y * sampleSize + x;
        if (!alphaGrid[idx]) continue;
        const gx = Math.abs(lumGrid[idx + 1] - lumGrid[idx - 1]);
        const gy = Math.abs(lumGrid[idx + sampleSize] - lumGrid[idx - sampleSize]);
        const gd1 = Math.abs(lumGrid[idx + sampleSize + 1] - lumGrid[idx - sampleSize - 1]);
        const gd2 = Math.abs(lumGrid[idx + sampleSize - 1] - lumGrid[idx - sampleSize + 1]);
        const gd = (gd1 + gd2) * 0.5;
        const mag = Math.hypot(gx, gy);

        gradH += gx;
        gradV += gy;
        gradDiag += gd;
        edgeSamples++;
        if (mag > 32) strongEdges++;

        const busy = mag / 255;
        if (x < sampleSize * 0.36) {
          leftBusySum += busy;
          leftSamples++;
        } else if (x > sampleSize * 0.64) {
          rightBusySum += busy;
          rightSamples++;
        }

        const lumDev = Math.abs(lumGrid[idx] - avgLum) / 128;
        const weight = 0.08 + busy * 2.2 + satGrid[idx] * 0.9 + lumDev * 0.7;
        salWeightSum += weight;
        salXSum += ((x + 0.5) / sampleSize) * 100 * weight;
        salYSum += ((y + 0.5) / sampleSize) * 100 * weight;
      }
    }

    const sortedBuckets = Array.from(bucketMap.values()).sort((a, b) => b.count - a.count);
    const dominantHexes: string[] = [];
    const colorNames: string[] = [];
    for (const bucket of sortedBuckets) {
      const r = bucket.rSum / bucket.count;
      const g = bucket.gSum / bucket.count;
      const b = bucket.bSum / bucket.count;
      const name = closestNamedColor(r, g, b);
      if (!colorNames.includes(name)) {
        colorNames.push(name);
        dominantHexes.push(rgbToHex(r, g, b));
      }
      if (colorNames.length >= 4) break;
    }

    const inferred = inferMotionFromImageStats({
      avgLum,
      stdLum,
      avgSat,
      avgWarm,
      topLum: topCount ? topLumSum / topCount : avgLum,
      bottomLum: bottomCount ? bottomLumSum / bottomCount : avgLum,
      centerLum: centerCount ? centerLumSum / centerCount : avgLum,
      edgeLum: edgeCount ? edgeLumSum / edgeCount : avgLum,
      gradH,
      gradV,
      gradDiag,
      edgeRatio: edgeSamples ? strongEdges / edgeSamples : 0.12,
      leftBusy: leftSamples ? leftBusySum / leftSamples : 0.15,
      rightBusy: rightSamples ? rightBusySum / rightSamples : 0.15,
      focalX: salWeightSum > 0 ? salXSum / salWeightSum : 50,
      focalY: salWeightSum > 0 ? salYSum / salWeightSum : 50,
      greenShare: greenCount / pxCount,
      blueShare: blueCount / pxCount,
      redWarmShare: redWarmCount / pxCount,
      dominantNames: colorNames,
    });

    return {
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      orientation,
      dominantHexes: dominantHexes.length ? dominantHexes : defaultVisualAnalysis().dominantHexes,
      colorNames: colorNames.length ? colorNames : defaultVisualAnalysis().colorNames,
      brightnessMood: avgLum > 168 ? 'bright airy' : avgLum < 88 ? 'moody dark' : 'balanced natural',
      saturationMood:
        avgSat > 0.45 ? 'vibrant colorful' : avgSat > 0.22 ? 'rich saturated' : 'muted minimalist',
      colorTemp: avgWarm > 16 ? 'warm golden' : avgWarm < -14 ? 'cool crisp' : 'neutral balanced',
      contrastLevel: stdLum > 62 ? 'high contrast' : 'soft tonal',
      ...inferred,
    };
  } catch {
    return defaultVisualAnalysis();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const STOP_FILENAME_WORDS = new Set([
  'img',
  'image',
  'photo',
  'pic',
  'picture',
  'file',
  'copy',
  'final',
  'edit',
  'edited',
  'export',
  'render',
  'untitled',
  'new',
  'version',
  'ver',
  'raw',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'mp4',
  'mov',
  'svg',
  'eps',
  'psd',
  'stock',
  'adobe',
  'shutterstock',
  'freepik',
  'generated',
  'download',
  'whatsapp',
  'screenshot',
  'screen',
  'shot',
  'dsc',
  'pxl',
  'mvimg',
  'sam',
]);

export function extractFilenameTopicWords(filename: string): string[] {
  if (!filename || isMeaninglessFilename(filename)) return [];
  const base = filename.replace(/\.[^.]+$/, '');
  const rawWords = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_FILENAME_WORDS.has(w));

  return Array.from(new Set(rawWords)).slice(0, 8);
}

function titleCaseWords(words: string[]): string {
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function detectLocalCategories(topicText: string, assetType: StockAssetType): {
  adobeCategoryId: number;
  adobeCategoryName: string;
  shutterstockCategory: string;
  shutterstockSecondaryCategory: string;
  freepikCategory: string;
} {
  const t = topicText.toLowerCase();
  if (/food|coffee|tea|meal|fruit|bread|recipe|kitchen|dish|dessert|drink/.test(t)) {
    return {
      adobeCategoryId: 7,
      adobeCategoryName: 'Food',
      shutterstockCategory: 'Food and drink',
      shutterstockSecondaryCategory: 'Objects',
      freepikCategory: 'Photos',
    };
  }
  if (/business|office|finance|chart|meeting|team|corporate|money|laptop|work|marketing/.test(t)) {
    return {
      adobeCategoryId: 3,
      adobeCategoryName: 'Business',
      shutterstockCategory: 'Business/Finance',
      shutterstockSecondaryCategory: 'Technology',
      freepikCategory: assetType === 'vector' ? 'Vectors' : 'Photos',
    };
  }
  if (/tech|ai|cyber|digital|circuit|code|data|server|network|robot|future|hud/.test(t)) {
    return {
      adobeCategoryId: 19,
      adobeCategoryName: 'Technology',
      shutterstockCategory: 'Technology',
      shutterstockSecondaryCategory: 'Abstract',
      freepikCategory: assetType === 'vector' ? 'Vectors' : 'Photos',
    };
  }
  if (/nature|forest|mountain|ocean|water|leaf|leaves|botanical|flower|plant|tree|sunset|sky|landscape/.test(t)) {
    return {
      adobeCategoryId: 11,
      adobeCategoryName: 'Landscapes',
      shutterstockCategory: 'Nature',
      shutterstockSecondaryCategory: 'Backgrounds/Textures',
      freepikCategory: assetType === 'vector' ? 'Vectors' : 'Photos',
    };
  }
  if (/architecture|building|city|street|bridge|interior|room|house|home|minimalist/.test(t)) {
    return {
      adobeCategoryId: 2,
      adobeCategoryName: 'Buildings and Architecture',
      shutterstockCategory: 'Buildings/Landmarks',
      shutterstockSecondaryCategory: 'Interiors',
      freepikCategory: 'Photos',
    };
  }
  if (/medical|health|doctor|dna|science|molecule|lab|care|fitness|yoga/.test(t)) {
    return {
      adobeCategoryId: 16,
      adobeCategoryName: 'Science',
      shutterstockCategory: 'Healthcare/Medical',
      shutterstockSecondaryCategory: 'Science',
      freepikCategory: assetType === 'vector' ? 'Vectors' : 'Photos',
    };
  }
  return {
    adobeCategoryId: 8,
    adobeCategoryName: 'Graphic Resources',
    shutterstockCategory: 'Backgrounds/Textures',
    shutterstockSecondaryCategory: 'Abstract',
    freepikCategory: assetType === 'vector' ? 'Vectors' : 'Photos',
  };
}

export function buildLocalStockMetadata(params: {
  visual: LocalVisualAnalysis;
  filename: string;
  assetType: StockAssetType;
  maxTitleLength: number;
  keywordCount: number;
  styleHint?: string;
  bannedKeywords?: string;
}): {
  title: string;
  description: string;
  keywords: string[];
  adobeCategoryId: number;
  adobeCategoryName: string;
  shutterstockCategory: string;
  shutterstockSecondaryCategory: string;
  freepikCategory: string;
  isIllustration: boolean;
} {
  const topicWords = extractFilenameTopicWords(params.filename);
  const styleWords = params.styleHint
    ? params.styleHint
        .toLowerCase()
        .replace(/[^a-z\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 4)
    : [];

  const mainColor = params.visual.colorNames[0] || 'neutral';
  const secondColor = params.visual.colorNames[1] || '';
  const mediumNoun =
    params.assetType === 'vector'
      ? 'vector illustration'
      : params.assetType === 'video'
        ? 'looping background'
        : 'composition';

  const topicPhrase = topicWords.length > 0 ? titleCaseWords(topicWords.slice(0, 4)) : '';
  const rawTitle = topicPhrase
    ? `${topicPhrase} in ${titleCaseWords([mainColor])} ${params.visual.brightnessMood} ${mediumNoun}`
    : `${titleCaseWords([params.visual.saturationMood, mainColor])} Abstract ${mediumNoun}${secondColor ? ` with ${titleCaseWords([secondColor])} Tones` : ''}`;

  const rawDescription = topicPhrase
    ? `${titleCaseWords([params.visual.brightnessMood])} ${params.assetType} depicting ${topicPhrase.toLowerCase()} with ${mainColor}${secondColor ? ` and ${secondColor}` : ''} palette, ${params.visual.contrastLevel} lighting, and ${params.visual.orientation} framing.`
    : `${titleCaseWords([params.visual.saturationMood])} ${params.assetType} ${mediumNoun} featuring ${params.visual.colorNames.join(', ')} tones with ${params.visual.brightnessMood} lighting and clean ${params.visual.orientation} layout.`;

  const colorTokens = params.visual.colorNames.flatMap((c) => [c, ...c.split(' ')]);
  const genericStockPool = [
    ...topicWords,
    ...styleWords,
    ...colorTokens,
    params.visual.orientation,
    params.visual.brightnessMood,
    params.visual.saturationMood,
    params.visual.colorTemp,
    params.visual.contrastLevel,
    params.assetType === 'vector' ? 'illustration' : params.assetType === 'video' ? 'motion' : 'photography',
    'background',
    'texture',
    'minimal',
    'modern',
    'contemporary',
    'decorative',
    'creative',
    'design',
    'concept',
    'copy space',
    'template',
    'editorial',
    'commercial',
    'layout',
    'pattern',
    'backdrop',
    'aesthetic',
    'artistic',
    'surface',
    'tone',
    'color palette',
    'visual',
    'banner',
    'wallpaper',
    'graphic',
    'style',
    'composition',
    'lighting',
    'shadow',
    'harmony',
    'elegant',
    'clean',
    'calm',
    'fresh',
    'vivid',
    'gradient',
    'shape',
    'form',
    'detail',
    'framing',
    'horizon',
    'soft',
    'studio',
  ];

  const bannedList = (params.bannedKeywords || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const title = sanitizeStockTitle(rawTitle, params.maxTitleLength);
  const description = sanitizeStockDescription(rawDescription, title, 180);
  const keywords = sanitizeAndRankKeywords({
    topKeywords: [...topicWords.slice(0, 3), mainColor, params.visual.orientation].filter(Boolean),
    keywords: genericStockPool,
    title,
    assetType: params.assetType,
    targetCount: params.keywordCount,
    bannedList,
  });

  const categories = detectLocalCategories(
    `${topicWords.join(' ')} ${params.styleHint || ''}`,
    params.assetType
  );

  return {
    title,
    description,
    keywords,
    ...categories,
    isIllustration: params.assetType === 'vector',
  };
}

export function buildLocalReversePrompts(params: {
  visual: LocalVisualAnalysis;
  filename?: string;
  aspectRatio: string;
  detailLevel: 'detailed' | 'concise' | 'vector';
}): { googleFlow: string; adobeFirefly: string } {
  const topicWords = params.filename ? extractFilenameTopicWords(params.filename) : [];
  const subjectText =
    topicWords.length > 0 ? topicWords.join(' ') : `${params.visual.saturationMood} abstract editorial composition`;
  const paletteText = params.visual.colorNames.join(', ');
  const ratio =
    params.aspectRatio && params.aspectRatio !== 'auto'
      ? params.aspectRatio
      : params.visual.aspectRatio;

  if (params.detailLevel === 'vector') {
    return {
      googleFlow: `Clean commercial flat vector illustration inspired by ${subjectText}, harmonious palette of ${paletteText}, crisp geometric shapes, subtle layered paper grain, ${params.visual.brightnessMood} mood, balanced negative space for typography, sharp modern editorial style, aspect ratio ${ratio}.`,
      adobeFirefly: `Minimalist modern vector art, ${subjectText}, colors ${paletteText}, ${params.visual.contrastLevel}, clean smooth curves, flat editorial illustration style, ample copy space, print-ready graphic design, ${ratio}.`,
    };
  }

  if (params.detailLevel === 'concise') {
    return {
      googleFlow: `${subjectText}, ${paletteText} color palette, ${params.visual.colorTemp} ${params.visual.brightnessMood} lighting, ${params.visual.contrastLevel}, clean ${params.visual.orientation} commercial composition, natural textures, aspect ratio ${ratio}.`,
      adobeFirefly: `${subjectText}, ${paletteText}, ${params.visual.brightnessMood} lighting, ${params.visual.saturationMood}, clean commercial composition, natural realistic texture, ${ratio}.`,
    };
  }

  return {
    googleFlow: `Commercial editorial photography style featuring ${subjectText}. Dominated by a cohesive palette of ${paletteText} with ${params.visual.colorTemp} tones and ${params.visual.brightnessMood} ambient illumination. ${params.visual.contrastLevel} depth, crisp natural surface textures, balanced ${params.visual.orientation} framing with clean breathing room for text overlay, shot on full-frame 50mm lens, refined magazine aesthetic, aspect ratio ${ratio}.`,
    adobeFirefly: `Photorealistic studio-grade visual of ${subjectText}, palette ${paletteText}, ${params.visual.colorTemp} natural light, ${params.visual.brightnessMood} atmosphere, ${params.visual.contrastLevel} shading, crisp tactile detail, uncluttered commercial composition with subtle copy space, editorial look, ${ratio}.`,
  };
}

const CURATED_TREND_CATALOG: Array<
  TrendingNicheItem & { windows: TrendWindowDays[] }
> = [
  {
    id: 'local-sustainable-packaging',
    name: 'Sustainable Zero-Waste Packaging',
    nameBn: 'পরিবেশবান্ধব ও জিরো-ওয়েস্ট প্যাকেজিং',
    category: 'Eco & Business',
    demandLevel: 'high',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector'],
    marketSignal: 'Strong global demand from e-commerce, skincare, and organic food brands seeking eco-friendly mockups.',
    keywords: ['eco packaging', 'kraft paper', 'zero waste', 'biodegradable', 'minimal mockup', 'sustainable brand'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-ai-human-collab',
    name: 'Human-Centered AI Workspace',
    nameBn: 'অফিসে মানুষের সাথে AI-এর কাজ',
    category: 'Technology',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo', 'video'],
    marketSignal: 'Consistent corporate buyer demand for warm, authentic human + digital workflow imagery rather than sci-fi robots.',
    keywords: ['ai workspace', 'digital workflow', 'smart office', 'laptop analytics', 'modern team', 'productivity'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-botanical-wall-art',
    name: 'Minimalist Botanical Canvas Art',
    nameBn: 'মিনিমালিস্ট বোটানিক্যাল দেয়াল আর্ট',
    category: 'Interior & Decor',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector'],
    marketSignal: 'Interior designers and print-on-demand sellers consistently download neutral sage, beige, and olive leaf compositions.',
    keywords: ['botanical art', 'sage leaves', 'minimal canvas', 'beige interior', 'organic lines', 'wall decor'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-liquid-gold-loops',
    name: 'Luxury Liquid Silk & Gold Loops',
    nameBn: 'লাক্সারি গোল্ড সিল্ক মোশন লুপ',
    category: 'Motion Backgrounds',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['video'],
    marketSignal: 'High repeat purchases from YouTube editors, award shows, corporate openers, and wedding title makers.',
    keywords: ['gold silk', 'luxury wave', 'abstract loop', 'bokeh light', 'elegant backdrop', 'seamless motion'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-ramadan-eid-geometric',
    name: 'Modern Islamic & Festive Patterns',
    nameBn: 'আধুনিক ইসলামিক ও উৎসবের প্যাটার্ন',
    category: 'Seasonal & Culture',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['vector', 'video'],
    marketSignal: 'Clean emerald, cream, and gold geometric frames with left/right copy space outperform crowded templates.',
    keywords: ['islamic pattern', 'emerald gold', 'crescent lantern', 'arabesque frame', 'festive banner', 'greeting card'],
    windows: [60, 180],
  },
  {
    id: 'local-mental-wellness-calm',
    name: 'Calm Mindful Morning Routines',
    nameBn: 'প্রশান্ত সকাল ও মেন্টাল ওয়েলনেস',
    category: 'Lifestyle & Health',
    demandLevel: 'steady',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'video'],
    marketSignal: 'Health apps and lifestyle blogs constantly need warm sunlit tea, journaling, and mindfulness copy-space scenes.',
    keywords: ['morning ritual', 'mindfulness', 'herbal tea', 'warm sunlight', 'journal desk', 'calm lifestyle'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-clean-energy-solar',
    name: 'Clean Energy & Solar Grids',
    nameBn: 'নবায়নযোগ্য জ্বালানি ও সোলার গ্রিড',
    category: 'Sustainability',
    demandLevel: 'high',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'ESG reports, annual decks, and climate startups generate reliable year-round sales for solar and wind visuals.',
    keywords: ['solar panel', 'green energy', 'wind turbine', 'clean power', 'eco grid', 'climate report'],
    windows: [60, 180],
  },
  {
    id: 'local-small-business-fintech',
    name: 'Mobile Payment & Local Fintech',
    nameBn: 'মোবাইল পেমেন্ট ও ছোট ব্যবসার ফিনটেক',
    category: 'Business & Finance',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector'],
    marketSignal: 'Strong demand for contactless payment, café checkout, and clean infographic card designs.',
    keywords: ['mobile payment', 'contactless', 'small business', 'fintech app', 'digital wallet', 'checkout'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-data-mesh-motion',
    name: 'Subtle Tech Grid & Data Particles',
    nameBn: 'মডার্ন টেক গ্রিড ও ডেটা পার্টিকেল',
    category: 'Technology Motion',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['video', 'vector'],
    marketSignal: 'SaaS landing pages and pitch decks favor dark navy, teal, and indigo minimal looping backgrounds.',
    keywords: ['tech grid', 'data network', 'glowing nodes', 'dark backdrop', 'cyber loop', 'blue particles'],
    windows: [30, 60, 180],
  },
  {
    id: 'local-artisan-food-overhead',
    name: 'Overhead Artisan Food Flat-Lay',
    nameBn: 'ওভারহেড অর্গানিক ফুড ফ্ল্যাট-লে',
    category: 'Food & Drink',
    demandLevel: 'steady',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo'],
    marketSignal: 'Restaurants and nutrition blogs prefer bright natural overhead ingredient scenes with clear text space.',
    keywords: ['artisan food', 'flat lay', 'fresh ingredients', 'overhead table', 'healthy meal', 'natural light'],
    windows: [60, 180],
  },
];

export function buildLocalTrendingNiches(params: {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic?: string;
}): {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic: string;
  analyzedAt: string;
  marketSummary: string;
  niches: TrendingNicheItem[];
  model: string;
} {
  const focus = (params.focusTopic || '').trim().toLowerCase();
  let filtered = CURATED_TREND_CATALOG.filter((n) => n.windows.includes(params.windowDays));
  if (params.assetFilter !== 'all') {
    filtered = filtered.filter((n) => n.bestAssetTypes.includes(params.assetFilter as NicheAssetType));
  }
  if (focus) {
    const matched = filtered.filter((n) =>
      `${n.name} ${n.nameBn} ${n.category} ${n.keywords.join(' ')}`.toLowerCase().includes(focus)
    );
    if (matched.length > 0) {
      filtered = matched;
    } else {
      const topicTitle = params.focusTopic!.trim();
      filtered = [
        {
          id: `local-custom-${topicTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
          name: `${topicTitle} Commercial Assets`,
          nameBn: `${topicTitle} কমার্শিয়াল নিস`,
          category: 'Custom Topic',
          demandLevel: 'rising',
          competitionLevel: 'low',
          bestAssetTypes:
            params.assetFilter === 'all' ? ['photo', 'vector', 'video'] : [params.assetFilter],
          marketSignal: `Curated evergreen stock angles focused on "${topicTitle}" with clean copy space and commercial lighting.`,
          keywords: [topicTitle.toLowerCase(), 'commercial', 'copy space', 'minimal', 'modern', 'concept'],
          windows: [30, 60, 180],
        },
        ...filtered.slice(0, 5),
      ];
    }
  }

  return {
    windowDays: params.windowDays,
    assetFilter: params.assetFilter,
    focusTopic: params.focusTopic || '',
    analyzedAt: new Date().toISOString(),
    marketSummary:
      'কিউরেটেড লোকাল নিস লাইব্রেরি চালু আছে (API Key ছাড়াই ব্যবহারযোগ্য)। প্রতিটি নিসের জন্য নিচের বাটনে ক্লিক করে সরাসরি ৫টি ইউনিক প্রম্পট তৈরি করুন।',
    niches: filtered.map(({ windows: _w, ...rest }) => rest),
    model: 'local-curated',
  };
}

export function buildLocalNichePrompts(params: {
  nicheName: string;
  keywords?: string[];
  assetType: NicheAssetType;
  previousTitles?: string[];
  variationNonce?: number;
}): NichePromptItem[] {
  const kw = (params.keywords && params.keywords.length > 0
    ? params.keywords
    : [params.nicheName.toLowerCase(), 'minimal', 'commercial', 'modern', 'clean']
  ).slice(0, 5);
  const nonce = Math.abs(Math.floor(params.variationNonce ?? Date.now()));
  const paletteCycle = [
    'warm cream, sage green, and soft gold',
    'deep navy, cyan glow, and crisp white',
    'emerald green, antique gold, and charcoal',
    'terracotta, sand beige, and muted olive',
    'slate blue, soft silver, and pastel peach',
  ];
  const palette = paletteCycle[nonce % paletteCycle.length];

  const baseMedium =
    params.assetType === 'vector'
      ? 'Clean flat vector illustration'
      : params.assetType === 'video'
        ? 'Seamless looping commercial motion background'
        : 'Natural commercial stock photography';
  const ratio = params.assetType === 'video' ? '16:9' : '3:2';

  const templates: Array<{ title: string; styleNote: string; body: string }> = [
    {
      title: `Minimal Copy Space — ${params.nicheName}`,
      styleNote: 'Left copy space · Editorial clean',
      body: `${baseMedium} depicting ${params.nicheName}, featuring ${kw.slice(0, 3).join(', ')}. Subject composed on the right side with generous uncluttered negative space on the left for headlines. Color palette of ${palette}, soft diffused lighting, high commercial usability.`,
    },
    {
      title: `Close-Up Hero Detail — ${params.nicheName}`,
      styleNote: 'Macro texture · Shallow depth',
      body: `${baseMedium} close-up hero angle highlighting fine textures of ${params.nicheName} (${kw.join(', ')}). Crisp focal detail with gentle bokeh background, cohesive palette of ${palette}, refined studio lighting.`,
    },
    {
      title: `Wide Panoramic Scene — ${params.nicheName}`,
      styleNote: 'Wide banner · Balanced framing',
      body: `Wide panoramic ${baseMedium.toLowerCase()} showcasing ${params.nicheName} in an airy modern setting. Balanced rule-of-thirds composition, subtle atmospheric depth, palette of ${palette}, ready for hero web banners.`,
    },
    {
      title: `Overhead Flat-Lay Concept — ${params.nicheName}`,
      styleNote: 'Top-down · Geometric layout',
      body: `Top-down flat-lay ${baseMedium.toLowerCase()} arranging key visual elements of ${params.nicheName} (${kw.slice(0, 4).join(', ')}) in clean geometric order. Even daylight illumination, palette of ${palette}, minimal shadows.`,
    },
    {
      title: `Evening Ambient Mood — ${params.nicheName}`,
      styleNote: 'Rich contrast · Premium mood',
      body: `Premium moody ${baseMedium.toLowerCase()} of ${params.nicheName} with warm rim lighting and subtle glowing accents. Color harmony of ${palette}, smooth tonal gradients, modern luxury commercial look.`,
    },
  ];

  const prevSet = new Set((params.previousTitles || []).map((t) => t.toLowerCase().trim()));
  return templates.map((tpl, idx) => {
    const suffix = prevSet.has(tpl.title.toLowerCase().trim()) ? ` (Set ${(nonce % 9) + 2})` : '';
    return {
      id: `local-prompt-${nonce}-${idx + 1}`,
      title: `${tpl.title}${suffix}`.slice(0, 72),
      prompt: tpl.body,
      assetType: params.assetType,
      styleNote: tpl.styleNote,
      aspectRatio: ratio,
    };
  });
}
