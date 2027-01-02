import {
  isMeaninglessFilename,
  sanitizeAndRankKeywords,
  sanitizeStockDescription,
  sanitizeStockTitle,
  type StockAssetType,
} from './metadataQuality.ts';
import {
  buildUniquePromptDirectives,
  type NicheAssetType,
  type NichePromptItem,
  type TrendAssetFilter,
  type TrendingNicheItem,
  type TrendWindowDays,
} from './trendingNiches.ts';
import {
  ensureCopyrightSafePrompt,
  enhanceStockPrompt,
} from './promptSafety.ts';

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

function simplifyBuyerColor(rawColor: string): { shade: string; base: string } {
  const c = String(rawColor || '').trim().toLowerCase();
  if (!c) return { shade: 'neutral', base: 'neutral' };

  const mappings: Array<[RegExp, string, string]> = [
    [/obsidian|jet\s*black|\bblack\b/, 'black', 'black'],
    [/charcoal|graphite|slate/, 'dark gray', 'gray'],
    [/silver|ash|cool\s*gray|light\s*gray|\bgray\b|\bgrey\b/, 'gray', 'gray'],
    [/ivory|off\s*white|snow|\bwhite\b/, 'white', 'white'],
    [/cream|beige|sand|linen|taupe|khaki/, 'beige', 'beige'],
    [/espresso|walnut|chestnut|cocoa|\bbrown\b|earth/, 'brown', 'brown'],
    [/gold|amber|honey|ochre|brass/, 'gold', 'gold'],
    [/yellow|lemon|mustard|sun/, 'yellow', 'yellow'],
    [/terracotta|rust|copper|burnt\s*orange|coral|peach|orange/, 'orange', 'orange'],
    [/crimson|burgundy|maroon|ruby|scarlet|\bred\b/, 'red', 'red'],
    [/rose|blush|magenta|fuchsia|\bpink\b/, 'pink', 'pink'],
    [/lavender|lilac|violet|plum|purple/, 'purple', 'purple'],
    [/navy|midnight\s*blue/, 'navy blue', 'blue'],
    [/indigo/, 'indigo', 'blue'],
    [/sky\s*blue|azure|cerulean|cobalt|royal\s*blue|\bblue\b/, 'blue', 'blue'],
    [/aqua|cyan|turquoise/, 'turquoise', 'cyan'],
    [/teal/, 'teal', 'teal'],
    [/forest\s*green|pine\s*green/, 'dark green', 'green'],
    [/emerald|sage|olive|mint|lime|moss|\bgreen\b/, 'green', 'green'],
  ];

  for (const [pattern, shade, base] of mappings) {
    if (pattern.test(c)) return { shade, base };
  }
  return { shade: c, base: c.split(/\s+/).pop() || c };
}

function toSentenceCase(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function getDomainSemanticKeywords(topicText: string, assetType: StockAssetType): string[] {
  const t = topicText.toLowerCase();
  if (/food|coffee|tea|latte|espresso|meal|fruit|apple|bread|cake|recipe|kitchen|dish|dessert|drink|juice|wine|restaurant|cafe|breakfast|lunch|dinner/.test(t)) {
    return ['culinary', 'gastronomy', 'dining', 'cafe', 'beverage', 'ingredient', 'recipe', 'menu', 'kitchen', 'tableware', 'delicious', 'appetizing', 'nutrition', 'flavor'];
  }
  if (/business|office|finance|chart|graph|meeting|team|corporate|money|laptop|work|marketing|startup|growth|desk|career/.test(t)) {
    return ['corporate', 'workplace', 'productivity', 'strategy', 'teamwork', 'success', 'growth', 'career', 'enterprise', 'management', 'finance', 'planning', 'leadership', 'commerce'];
  }
  if (/tech|ai|cyber|digital|circuit|code|data|server|network|robot|future|hud|software|cloud|chip|analytics/.test(t)) {
    return ['technology', 'innovation', 'futuristic', 'connectivity', 'network', 'digital', 'data', 'cyber', 'interface', 'automation', 'system', 'signal', 'computing', 'science'];
  }
  if (/nature|forest|mountain|ocean|sea|water|wave|beach|leaf|leaves|botanical|flower|floral|plant|tree|sunset|sunrise|sky|landscape|garden|park/.test(t)) {
    return ['nature', 'outdoor', 'environment', 'natural', 'scenic', 'organic', 'botanical', 'wilderness', 'ecosystem', 'ecology', 'sustainability', 'tranquil', 'peaceful', 'serenity'];
  }
  if (/architecture|building|city|urban|street|bridge|interior|room|house|home|apartment|facade|skyline|tower/.test(t)) {
    return ['architecture', 'urban', 'structure', 'building', 'exterior', 'cityscape', 'real estate', 'contemporary', 'geometric', 'property', 'design', 'construction', 'landmark'];
  }
  if (/medical|health|doctor|hospital|dna|science|molecule|lab|care|fitness|yoga|wellness|clinic|medicine|sport/.test(t)) {
    return ['wellness', 'healthcare', 'vitality', 'health', 'lifestyle', 'balance', 'research', 'science', 'clinic', 'care', 'wellbeing', 'medical', 'healthy'];
  }
  if (/fashion|beauty|cosmetic|skincare|makeup|perfume|jewelry|luxury|spa|portrait/.test(t)) {
    return ['beauty', 'fashion', 'skincare', 'cosmetic', 'luxury', 'style', 'elegance', 'glamour', 'lifestyle', 'grooming', 'minimal', 'aesthetic'];
  }
  if (assetType === 'vector') {
    return ['illustration', 'editorial', 'artwork', 'visual', 'graphic', 'symbol', 'creative', 'contemporary', 'decorative'];
  }
  if (assetType === 'video') {
    return ['motion', 'animation', 'seamless', 'loop', 'ambient', 'flowing', 'dynamic', 'visual', 'cinematic'];
  }
  return ['editorial', 'surface', 'lighting', 'tone', 'aesthetic', 'atmosphere', 'harmony', 'visual'];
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

  const combinedContext = `${topicWords.join(' ')} ${params.styleHint || ''}`.trim();
  const mappedColors = params.visual.colorNames.map(simplifyBuyerColor);
  const primaryColor = mappedColors[0] || { shade: 'neutral', base: 'neutral' };
  const secondaryColor = mappedColors.find((c) => c.base !== primaryColor.base);

  const uniqueBuyerColors = Array.from(
    new Set(
      mappedColors
        .slice(0, 3)
        .flatMap((c) => (c.shade === c.base ? [c.base] : [c.shade, c.base]))
        .filter((c) => c && c !== 'neutral')
    )
  ).slice(0, 4);

  const topicPhrase = topicWords.slice(0, 4).join(' ');
  const moodAdj =
    params.visual.brightnessMood === 'bright airy'
      ? 'bright'
      : params.visual.brightnessMood === 'moody dark'
        ? 'dark moody'
        : params.visual.edgeDensity === 'low'
          ? 'minimalist'
          : params.visual.saturationMood === 'vibrant colorful'
            ? 'vibrant'
            : 'natural';

  const colorPairText = secondaryColor
    ? `${primaryColor.shade} and ${secondaryColor.base}`
    : primaryColor.shade;

  let rawTitle: string;
  let rawDescription: string;
  if (topicPhrase) {
    if (params.assetType === 'vector') {
      rawTitle = `${toSentenceCase(topicPhrase)} vector illustration in ${colorPairText} tones`;
      rawDescription = `Clean ${moodAdj} vector illustration of ${topicPhrase} featuring ${colorPairText} color tones and balanced ${params.visual.orientation} layout.`;
    } else if (params.assetType === 'video') {
      rawTitle = `${toSentenceCase(topicPhrase)} looping background in ${colorPairText} tones`;
      rawDescription = `Seamless ${moodAdj} motion background featuring ${topicPhrase} with ${colorPairText} color tones and smooth ${params.visual.orientation} framing.`;
    } else {
      rawTitle = `${toSentenceCase(topicPhrase)} with ${moodAdj} ${primaryColor.shade} tones`;
      rawDescription = `${toSentenceCase(moodAdj)} scene showing ${topicPhrase} with ${colorPairText} tones, ${params.visual.colorTemp} lighting, and ${params.visual.orientation} framing.`;
    }
  } else {
    if (params.assetType === 'vector') {
      rawTitle = `${toSentenceCase(moodAdj)} abstract vector illustration in ${colorPairText} tones`;
      rawDescription = `${toSentenceCase(moodAdj)} abstract vector artwork featuring ${colorPairText} colors and clean ${params.visual.orientation} graphic composition.`;
    } else if (params.assetType === 'video') {
      rawTitle = `${toSentenceCase(moodAdj)} ${colorPairText} abstract looping motion background`;
      rawDescription = `${toSentenceCase(moodAdj)} seamless looping motion background in ${colorPairText} tones with ${params.visual.contrastLevel} lighting and ${params.visual.orientation} aspect.`;
    } else {
      rawTitle = `${toSentenceCase(moodAdj)} ${colorPairText} abstract background texture`;
      rawDescription = `${toSentenceCase(moodAdj)} abstract background texture in ${colorPairText} tones featuring ${params.visual.colorTemp} light and ${params.visual.orientation} composition.`;
    }
  }

  // Signal-gated visual attributes (only emit when actually supported by pixel analysis or topic)
  const gatedAttributes: string[] = [];
  if (params.visual.suggestedCopySpace && params.visual.suggestedCopySpace !== 'none') {
    gatedAttributes.push('copy space', 'negative space');
  }
  if (params.visual.edgeDensity === 'low' || params.visual.saturationMood === 'muted minimalist') {
    gatedAttributes.push('minimalist', 'minimal', 'clean', 'simple');
  }
  if (params.visual.brightnessMood === 'bright airy') {
    gatedAttributes.push('bright', 'airy', 'soft light');
  } else if (params.visual.brightnessMood === 'moody dark') {
    gatedAttributes.push('dark', 'moody', 'dramatic');
  }
  if (params.visual.colorTemp === 'warm golden') {
    gatedAttributes.push('warm tones', 'warm light');
  } else if (params.visual.colorTemp === 'cool crisp') {
    gatedAttributes.push('cool tones', 'crisp');
  }
  if (params.visual.contrastLevel === 'high contrast') {
    gatedAttributes.push('high contrast');
  } else {
    gatedAttributes.push('soft tonal');
  }
  if (
    params.visual.suggestedArchetype === 'landscape' ||
    /horizon|sunset|sunrise|ocean|sea|mountain|landscape|beach|sky|desert|coast/.test(combinedContext)
  ) {
    gatedAttributes.push('horizon', 'scenic');
  }
  if (/studio|product|portrait|isolated|white background/.test(combinedContext)) {
    gatedAttributes.push('studio lighting', 'studio');
  }
  if (params.assetType === 'vector') {
    gatedAttributes.push('vector', 'illustration', 'flat design', 'clean lines', 'graphic');
  } else if (params.assetType === 'video') {
    gatedAttributes.push('motion', 'seamless', 'loop', 'animation', 'motion background');
  } else {
    gatedAttributes.push('natural light', 'depth', 'editorial');
  }

  const domainKeywords = getDomainSemanticKeywords(combinedContext, params.assetType);
  const keywordPool = [
    ...topicWords,
    ...styleWords,
    ...domainKeywords,
    ...uniqueBuyerColors,
    ...gatedAttributes,
    params.visual.orientation,
    'background',
    'texture',
    'commercial',
    'aesthetic',
    'modern',
    'contemporary',
    'creative',
    'visual',
    'tone',
    'surface',
    'harmony',
    'elegant',
    'lighting',
    'composition',
    'atmosphere',
    'backdrop',
    'color palette',
  ];

  const bannedList = (params.bannedKeywords || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const title = sanitizeStockTitle(rawTitle, params.maxTitleLength);
  const description = sanitizeStockDescription(rawDescription, title, 180);
  const topSeed = [
    ...topicWords.slice(0, 4),
    ...domainKeywords.slice(0, 2),
    primaryColor.base !== 'neutral' ? primaryColor.base : '',
    secondaryColor ? secondaryColor.base : '',
  ].filter(Boolean);

  const keywords = sanitizeAndRankKeywords({
    topKeywords: topSeed,
    keywords: keywordPool,
    title,
    assetType: params.assetType,
    targetCount: params.keywordCount,
    bannedList,
  });

  const categories = detectLocalCategories(combinedContext, params.assetType);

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
      googleFlow: ensureCopyrightSafePrompt(
        `Clean commercial flat vector illustration inspired by ${subjectText}, harmonious palette of ${paletteText}, crisp geometric shapes, smooth layered vector fills, ${params.visual.brightnessMood} mood, balanced negative space for typography, sharp modern editorial style, zero raster artifacts, aspect ratio ${ratio}`,
        900
      ),
      adobeFirefly: ensureCopyrightSafePrompt(
        `Minimalist modern vector art, ${subjectText}, colors ${paletteText}, ${params.visual.contrastLevel}, clean smooth curves, flat editorial illustration style, crisp sharp edges, ample copy space, print-ready graphic design, ${ratio}`,
        900
      ),
    };
  }

  if (params.detailLevel === 'concise') {
    return {
      googleFlow: ensureCopyrightSafePrompt(
        `${subjectText}, ${paletteText} color palette, ${params.visual.colorTemp} ${params.visual.brightnessMood} lighting, ${params.visual.contrastLevel}, clean ${params.visual.orientation} commercial composition, tack-sharp focus, natural crisp textures, aspect ratio ${ratio}`,
        900
      ),
      adobeFirefly: ensureCopyrightSafePrompt(
        `${subjectText}, ${paletteText}, ${params.visual.brightnessMood} lighting, ${params.visual.saturationMood}, clean commercial composition, sharp focus, authentic crisp texture, ${ratio}`,
        900
      ),
    };
  }

  return {
    googleFlow: ensureCopyrightSafePrompt(
      `Commercial editorial photography style featuring ${subjectText}. Dominated by a cohesive palette of ${paletteText} with ${params.visual.colorTemp} tones and ${params.visual.brightnessMood} ambient illumination. ${params.visual.contrastLevel} depth, tack-sharp focus, crisp natural surface textures, balanced ${params.visual.orientation} framing with clean breathing room for text overlay, shot on full-frame 50mm lens, refined magazine aesthetic, zero noise or blur, aspect ratio ${ratio}`,
      900
    ),
    adobeFirefly: ensureCopyrightSafePrompt(
      `Clean studio-grade commercial visual of ${subjectText}, palette ${paletteText}, ${params.visual.colorTemp} natural light, ${params.visual.brightnessMood} atmosphere, ${params.visual.contrastLevel} shading, tack-sharp tactile detail, uncluttered commercial composition with subtle copy space, editorial look, zero artifacts, ${ratio}`,
      900
    ),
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
    windows: [30, 60],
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
    windows: [30, 60],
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
    windows: [30, 60],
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
    windows: [30, 60],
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
    windows: [60],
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
    windows: [30, 60],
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
    windows: [60],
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
    windows: [30, 60],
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
    windows: [30, 60],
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
    windows: [60],
  },
];

const UPCOMING_SEASONAL_CATALOG: Array<
  TrendingNicheItem & { peakMonths: number[] }
> = [
  {
    id: 'upcoming-new-year-goals-q1',
    name: 'New Year Goals & Q1 Planning',
    nameBn: 'নতুন বছরের পরিকল্পনা ও Q1 বিজনেস',
    category: 'Seasonal & Business',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'আগামী ৩০ দিনে নতুন বছরের লক্ষ্য, বাজেট প্ল্যানিং ও Q1 মার্কেটিং ক্যাম্পেইনের জন্য বায়ারদের চাহিদা সর্বোচ্চ থাকে — এখনই আপলোড করে রাখুন।',
    keywords: ['new year goals', 'q1 planning', 'fresh start', 'yearly planner', 'business roadmap', 'copy space'],
    peakMonths: [12, 1],
  },
  {
    id: 'upcoming-valentines-minimal-love',
    name: 'Modern Valentine & Minimal Romance',
    nameBn: 'ভ্যালেন্টাইন ও মিনিমাল রোমান্টিক কনসেপ্ট',
    category: 'Seasonal & Holidays',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'ফেব্রুয়ারির ভ্যালেন্টাইনস ডে-র জন্য ই-কমার্স ও অ্যাড এজেন্সিগুলো ৩০–৪৫ দিন আগে থেকেই মিনিমাল লাভ, গিফট ও ব্যানার ফাইল কেনা শুরু করে।',
    keywords: ['valentines day', 'minimal heart', 'romantic gift', 'pink aesthetic', 'love banner', 'february sale'],
    peakMonths: [1, 2],
  },
  {
    id: 'upcoming-lunar-new-year-gold',
    name: 'Lunar New Year Festive Red & Gold',
    nameBn: 'লুনার নিউ ইয়ার রেড ও গোল্ড উৎসব',
    category: 'Seasonal & Culture',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['vector', 'video', 'photo'],
    marketSignal: 'এশিয়ান ও গ্লোবাল ব্র্যান্ডগুলো আগামী কয়েক সপ্তাহে লুনার নিউ ইয়ারের লাল-সোনালি লণ্ঠন, প্যাটার্ন ও ব্যানার অ্যাসেট প্রচুর ডাউনলোড করবে।',
    keywords: ['lunar new year', 'red gold', 'festive lantern', 'asian celebration', 'greeting card', 'seamless pattern'],
    peakMonths: [1, 2],
  },
  {
    id: 'upcoming-ramadan-eid-prep',
    name: 'Ramadan & Eid Modern Festive Assets',
    nameBn: 'রমজান ও ঈদের আধুনিক উৎসব ডিজাইন',
    category: 'Seasonal & Culture',
    demandLevel: 'high',
    competitionLevel: 'low',
    bestAssetTypes: ['vector', 'video', 'photo'],
    marketSignal: 'রমজান ও ঈদের ক্যাম্পেইনের জন্য এজেন্সিগুলো ৪৫–৬০ দিন আগেই ক্লিন এমারেল্ড-গোল্ড লণ্ঠন, ক্রিসেন্ট ও কপি-স্পেস ফ্রেম কিনে রাখে।',
    keywords: ['ramadan kareem', 'eid greeting', 'islamic lantern', 'crescent moon', 'emerald gold', 'festive background'],
    peakMonths: [1, 2, 3],
  },
  {
    id: 'upcoming-womens-day-empower',
    name: 'International Women Day Editorial',
    nameBn: 'আন্তর্জাতিক নারী দিবস এডিটোরিয়াল ভিজ্যুয়াল',
    category: 'Seasonal & Lifestyle',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector'],
    marketSignal: 'মার্চ মাসের আন্তর্জাতিক নারী দিবসের সোশ্যাল মিডিয়া ও কর্পোরেট ক্যাম্পেইনের জন্য আগেভাগেই বৈচিত্র্যময় ও ক্লিন ভিজ্যুয়াল তৈরি করে রাখুন।',
    keywords: ['womens day', 'female leadership', 'diverse women', 'march 8', 'empowerment', 'floral frame'],
    peakMonths: [2, 3],
  },
  {
    id: 'upcoming-spring-bloom-fresh',
    name: 'Spring Renewal & Botanical Launch',
    nameBn: 'বসন্তের ফ্রেশ লঞ্চ ও বোটানিক্যাল ডিজাইন',
    category: 'Seasonal & Nature',
    demandLevel: 'high',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'আগামী বসন্তকালীন সেল, স্কিনকেয়ার ও লাইফস্টাইল ব্র্যান্ডের জন্য প্যাস্টেল ফ্লোরাল, ফ্রেশ গ্রিনারি ও হালকা রোদের ছবি/ভিডিওর চাহিদা বাড়বে।',
    keywords: ['spring sale', 'pastel bloom', 'fresh botanical', 'floral mockup', 'spring background', 'sunlit leaves'],
    peakMonths: [2, 3, 4],
  },
  {
    id: 'upcoming-tax-finance-prep',
    name: 'Tax Season & Smart Personal Finance',
    nameBn: 'ট্যাক্স সিজন ও পার্সোনাল ফাইন্যান্স প্ল্যানিং',
    category: 'Business & Finance',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector'],
    marketSignal: 'বছরের শুরু ও ট্যাক্স সিজনে ব্যাংক, ফিনটেক অ্যাপ ও অ্যাকাউন্টিং ফার্মগুলো ক্লিন বাজেটিং, ইনভয়েস ও সঞ্চয়ের ভিজ্যুয়াল বেশি কিনে।',
    keywords: ['tax season', 'personal finance', 'budget planning', 'savings growth', 'accounting desk', 'fintech concept'],
    peakMonths: [1, 2, 3, 4],
  },
  {
    id: 'upcoming-earth-day-eco',
    name: 'Earth Day & Green Sustainability',
    nameBn: 'আর্থ ডে ও পরিবেশবান্ধব টেকসই ক্যাম্পেইন',
    category: 'Sustainability',
    demandLevel: 'rising',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'এপ্রিলের আর্থ ডে ও ESG রিপোর্টের জন্য কর্পোরেট বায়াররা রিসাইক্লিং, সোলার ও প্রকৃতি-রক্ষার ফাইল আগে থেকেই সংগ্রহ করে।',
    keywords: ['earth day', 'sustainability', 'green energy', 'eco friendly', 'clean planet', 'esg report'],
    peakMonths: [3, 4],
  },
  {
    id: 'upcoming-summer-travel-escape',
    name: 'Summer Travel & Coastal Getaways',
    nameBn: 'সামার ট্রাভেল ও কোস্টাল ভ্যাকেশন',
    category: 'Travel & Lifestyle',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo', 'video', 'vector'],
    marketSignal: 'গ্রীষ্মকালীন ট্যুর, এয়ারলাইন্স ও হোটেল বিজ্ঞাপনের জন্য ৩০–৬০ দিন আগেই ব্রাইট বিচ, লাগেজ ও রোড-ট্রিপ ভিজ্যুয়াল আপলোড রাখা লাভজনক।',
    keywords: ['summer travel', 'coastal getaway', 'beach vacation', 'tropical resort', 'sunny holiday', 'road trip'],
    peakMonths: [4, 5, 6, 7],
  },
  {
    id: 'upcoming-back-to-school',
    name: 'Back to School & EdTech Learning',
    nameBn: 'ব্যাক টু স্কুল ও ডিজিটাল লার্নিং',
    category: 'Education & Tech',
    demandLevel: 'high',
    competitionLevel: 'low',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'নতুন শিক্ষাবর্ষের প্রচারে স্টেশনারি, ই-লার্নিং প্ল্যাটফর্ম ও স্কুলগুলোর জন্য ক্লিন ডেস্ক ও স্টুডেন্ট ভিজ্যুয়ালের চাহিদা দ্রুত বাড়ে।',
    keywords: ['back to school', 'online learning', 'study desk', 'education banner', 'edtech app', 'minimal stationery'],
    peakMonths: [7, 8, 9],
  },
  {
    id: 'upcoming-autumn-cozy-season',
    name: 'Autumn Cozy Lifestyle & Harvest',
    nameBn: 'শরতের উষ্ণ লাইফস্টাইল ও হার্ভেস্ট থিম',
    category: 'Seasonal & Lifestyle',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['photo', 'vector', 'video'],
    marketSignal: 'ফল/অটাম ক্যাম্পেইনের জন্য ক্যাফে, ফ্যাশন ও ডেকর ব্র্যান্ডগুলো ওয়ার্ম অ্যাম্বার, কফি ও পাতার ব্যাকগ্রাউন্ড আগেভাগেই ডাউনলোড করে।',
    keywords: ['autumn aesthetic', 'cozy fall', 'warm amber', 'seasonal cafe', 'harvest leaves', 'fall banner'],
    peakMonths: [8, 9, 10],
  },
  {
    id: 'upcoming-black-friday-holiday-sales',
    name: 'Holiday Sales & Gift E-Commerce',
    nameBn: 'ব্ল্যাক ফ্রাইডে ও হলিডে সেল ক্যাম্পেইন',
    category: 'E-Commerce & Seasonal',
    demandLevel: 'high',
    competitionLevel: 'medium',
    bestAssetTypes: ['vector', 'photo', 'video'],
    marketSignal: 'বছরশেষের সেল ও গিফট শপিং ক্যাম্পেইনের জন্য ব্র্যান্ডগুলো অক্টোবর–নভেম্বরেই প্রমোশনাল ব্যানার ও মিনিমাল গিফট ভিজ্যুয়াল কিনে রাখে।',
    keywords: ['holiday sale', 'black friday', 'gift box', 'shopping promo', 'winter discount', 'minimal banner'],
    peakMonths: [10, 11, 12],
  },
];

function getUpcomingMonths(referenceDateIso: string, windowDays: TrendWindowDays): number[] {
  const parsed = Date.parse(`${referenceDateIso}T00:00:00Z`);
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  const months = new Set<number>();
  for (let offset = 0; offset <= windowDays; offset += 15) {
    const dt = new Date(baseMs + offset * 24 * 60 * 60 * 1000);
    months.add(dt.getUTCMonth() + 1);
  }
  const endDt = new Date(baseMs + windowDays * 24 * 60 * 60 * 1000);
  months.add(endDt.getUTCMonth() + 1);
  return Array.from(months);
}

export function buildLocalTrendingNiches(params: {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic?: string;
  referenceDateIso?: string;
}): {
  windowDays: TrendWindowDays;
  assetFilter: TrendAssetFilter;
  focusTopic: string;
  forecastStart: string;
  forecastEnd: string;
  analyzedAt: string;
  marketSummary: string;
  niches: TrendingNicheItem[];
  model: string;
} {
  const focus = (params.focusTopic || '').trim().toLowerCase();
  const todayIso =
    params.referenceDateIso && /^\d{4}-\d{2}-\d{2}$/.test(params.referenceDateIso)
      ? params.referenceDateIso
      : new Date().toISOString().slice(0, 10);
  const endMs = Date.parse(`${todayIso}T00:00:00Z`) + params.windowDays * 24 * 60 * 60 * 1000;
  const forecastEnd = new Date(endMs).toISOString().slice(0, 10);
  const upcomingMonths = getUpcomingMonths(todayIso, params.windowDays);

  const seasonalMatches: TrendingNicheItem[] = UPCOMING_SEASONAL_CATALOG.filter((n) =>
    n.peakMonths.some((m) => upcomingMonths.includes(m))
  ).map(({ peakMonths: _pm, ...rest }) => rest);

  const evergreenMatches: TrendingNicheItem[] = CURATED_TREND_CATALOG.filter((n) =>
    n.windows.includes(params.windowDays)
  ).map(({ windows: _w, ...rest }) => rest);

  let combined: TrendingNicheItem[] = [...seasonalMatches, ...evergreenMatches];

  if (params.assetFilter !== 'all') {
    combined = combined.filter((n) =>
      n.bestAssetTypes.includes(params.assetFilter as NicheAssetType)
    );
  }
  if (focus) {
    const matched = combined.filter((n) =>
      `${n.name} ${n.nameBn} ${n.category} ${n.keywords.join(' ')}`.toLowerCase().includes(focus)
    );
    if (matched.length > 0) {
      combined = matched;
    } else {
      const topicTitle = params.focusTopic!.trim();
      combined = [
        {
          id: `upcoming-custom-${topicTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
          name: `Upcoming ${topicTitle} Assets`,
          nameBn: `আগামী দিনের ${topicTitle} কনসেপ্ট`,
          category: 'Upcoming Focus',
          demandLevel: 'rising',
          competitionLevel: 'low',
          bestAssetTypes:
            params.assetFilter === 'all' ? ['photo', 'vector', 'video'] : [params.assetFilter],
          marketSignal: `আগামী ${params.windowDays} দিনে "${topicTitle}" টপিকে কপি-স্পেসসহ ক্লিন ও কমার্শিয়াল ভিজ্যুয়াল আগেভাগে আপলোড রাখলে বায়ারদের নজরে পড়ার সম্ভাবনা বেশি।`,
          keywords: [topicTitle.toLowerCase(), 'upcoming trend', 'commercial', 'copy space', 'minimal', 'modern'],
        },
        ...combined.slice(0, 4),
      ];
    }
  }

  return {
    windowDays: params.windowDays,
    assetFilter: params.assetFilter,
    focusTopic: params.focusTopic || '',
    forecastStart: todayIso,
    forecastEnd,
    analyzedAt: new Date().toISOString(),
    marketSummary:
      `আগামী ${params.windowDays} দিনের (${todayIso} থেকে ${forecastEnd}) সম্ভাব্য সেরা ৫টি ট্রেন্ডিং নিস দেখানো হচ্ছে — আগেভাগে ফাইল বানিয়ে আপলোড করে রাখুন। যেকোনো নিসে ক্লিক করলেই প্রতিবার আপনার জন্য সম্পূর্ণ ইউনিক ৫টি অটো প্রম্পট তৈরি হবে।`,
    niches: combined.slice(0, 5),
    model: 'local-curated',
  };
}

export function buildLocalNichePrompts(params: {
  nicheName: string;
  keywords?: string[];
  assetType: NicheAssetType;
  previousTitles?: string[];
  variationNonce?: number;
  userSeed?: string;
}): NichePromptItem[] {
  const kw = (params.keywords && params.keywords.length > 0
    ? params.keywords
    : [params.nicheName.toLowerCase(), 'minimal', 'commercial', 'editorial', 'clean']
  ).slice(0, 6);

  const nonce = Math.abs(Math.floor(params.variationNonce ?? Date.now()));
  const entropyStr = `${params.userSeed || 'anon'}|${params.nicheName}|${params.assetType}|${(params.previousTitles || []).join(',')}`;
  const { seed, directives } = buildUniquePromptDirectives({
    seedStr: entropyStr,
    assetType: params.assetType,
    nonce,
    count: 5,
  });

  const conceptVerbs = [
    'Editorial Frame',
    'Dynamic Angle',
    'Clean Showcase',
    'Atmospheric Study',
    'Modern Hero View',
    'Tactile Detail',
    'Minimalist Scene',
    'Commercial Banner',
    'Curated Layout',
    'Signature Concept',
  ];

  const baseMedium =
    params.assetType === 'vector'
      ? 'Original commercial vector illustration'
      : params.assetType === 'video'
        ? 'Seamless looping commercial stock video shot'
        : 'Authentic commercial stock photograph';

  const prevSet = new Set((params.previousTitles || []).map((t) => t.toLowerCase().trim()));

  return directives.map((d, idx) => {
    const kwSubset = [
      kw[(seed + idx) % kw.length],
      kw[(seed + idx + 1) % kw.length],
      kw[(seed + idx + 2) % kw.length],
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    const shortLabel = conceptVerbs[(seed + idx * 3) % conceptVerbs.length];
    const angleWord = d.angle.split(' ').slice(0, 2).join(' ');
    const baseTitle = `${shortLabel}: ${angleWord.charAt(0).toUpperCase() + angleWord.slice(1)}`;
    const title = (
      prevSet.has(baseTitle.toLowerCase()) ? `${baseTitle} #${(seed % 90) + idx + 10}` : baseTitle
    ).slice(0, 72);

    const rawPromptBody =
      params.assetType === 'vector'
        ? `${d.mediumStyle} depicting ${params.nicheName}, highlighting ${kwSubset.join(', ')}. ${d.angle}, set against a clean ${d.setting}, ${d.focalTreatment}. Palette of ${d.palette}, ${d.lighting}, framed with ${d.useCase}. Aspect ratio ${d.aspectRatio}`
        : params.assetType === 'video'
          ? `${baseMedium} of ${params.nicheName} emphasizing ${kwSubset.join(', ')}. Camera uses ${d.mediumStyle} from a ${d.angle} inside a ${d.setting}. ${d.focalTreatment}, ${d.lighting}, cohesive color harmony of ${d.palette}, ${d.useCase}. Aspect ratio ${d.aspectRatio}`
          : `${baseMedium} depicting ${params.nicheName} featuring ${kwSubset.join(', ')}. Captured from a ${d.angle} at a ${d.setting}, ${d.focalTreatment}. ${d.lighting}, color palette of ${d.palette}, ${d.mediumStyle}, ${d.useCase}. Aspect ratio ${d.aspectRatio}`;

    const promptBody = enhanceStockPrompt(rawPromptBody, params.assetType, {
      addQuality: true,
      maxLength: 920,
    });

    const styleNote = `${d.angle.split(' ').slice(0, 3).join(' ')} · ${d.palette.split(',')[0]}`;

    return {
      id: `local-prompt-${seed.toString(36)}-${idx + 1}`,
      title,
      prompt: promptBody,
      assetType: params.assetType,
      styleNote: styleNote.slice(0, 88),
      aspectRatio: d.aspectRatio,
    };
  });
}
