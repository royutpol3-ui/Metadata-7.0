import { PLATFORM_PRESETS } from '../data/presets';
import {
  AssetFormat,
  DraftRecord,
  MediaItem,
  PlatformId,
  ValidationResult,
} from '../types/metadata';
import { inspectJpegFile, JpegInspection, parseXmpXml } from './jpegMetadata';

import { extractVideoFramePreview } from '../services/aiService';

const ACCEPTED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'eps',
  'ai',
  'svg',
  'mp4',
  'mov',
  'webm',
  'm4v',
]);

export function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot === -1) return '';
  return filename.slice(dot + 1).toLowerCase();
}

export function isSupportedFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (ACCEPTED_EXTENSIONS.has(ext)) return true;
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'application/postscript' ||
    file.type === 'image/x-eps' ||
    file.type === 'application/illustrator' ||
    file.type === 'image/svg+xml' ||
    file.type.startsWith('video/')
  ) {
    return true;
  }
  return false;
}

export function detectFormat(file: File): AssetFormat {
  const ext = getFileExtension(file.name);
  if (ext === 'png' || file.type === 'image/png') return 'PNG';
  if (ext === 'webp' || file.type === 'image/webp') return 'WEBP';
  if (ext === 'svg' || file.type === 'image/svg+xml') return 'SVG';
  if (ext === 'ai' || file.type === 'application/illustrator') return 'AI';
  if (
    ext === 'eps' ||
    file.type === 'application/postscript' ||
    file.type === 'image/x-eps'
  ) {
    return 'EPS';
  }
  if (
    ext === 'mp4' ||
    ext === 'mov' ||
    ext === 'webm' ||
    ext === 'm4v' ||
    file.type.startsWith('video/')
  ) {
    return 'VIDEO';
  }
  return 'JPG';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function filenameToTitle(filename: string): string {
  const base = filename.replace(/\.[^/.]+$/, '');
  const cleaned = base
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseKeywords(raw: string): {
  list: string[];
  uniqueList: string[];
  duplicateCount: number;
} {
  const list = raw
    .split(/[,;\n]+/)
    .map((k) => k.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

  const seen = new Set<string>();
  const uniqueList: string[] = [];
  let duplicateCount = 0;

  for (const kw of list) {
    const key = kw.toLowerCase();
    if (seen.has(key)) {
      duplicateCount += 1;
    } else {
      seen.add(key);
      uniqueList.push(kw);
    }
  }

  return { list, uniqueList, duplicateCount };
}

export function deduplicateKeywords(raw: string): string {
  return parseKeywords(raw).uniqueList.join(', ');
}

export function cleanKeywordsDetailed(raw: string): {
  cleaned: string;
  removedDuplicates: number;
  trimmedChanges: boolean;
} {
  const { uniqueList, duplicateCount } = parseKeywords(raw);
  const cleaned = uniqueList.join(', ');
  const trimmedChanges = cleaned !== raw;
  return {
    cleaned,
    removedDuplicates: duplicateCount,
    trimmedChanges,
  };
}

export const OPTIMAL_KW_MIN = 25;
export const OPTIMAL_KW_MAX = 50;
export const STRICT_TITLE_MAX = 200;

export function validateItem(
  item: MediaItem,
  platformId: PlatformId
): ValidationResult {
  const preset = PLATFORM_PRESETS[platformId];
  const { list, uniqueList, duplicateCount } = parseKeywords(item.keywords);
  const titleTrimmed = item.title.trim();
  const descTrimmed = item.description.trim();
  const issues: string[] = [];
  let hasError = false;

  // Strict title checks: flag empty or over 200 chars (and stricter preset limits like Freepik 100)
  let titleIssue: ValidationResult['titleIssue'] = null;
  if (!titleTrimmed) {
    titleIssue = 'empty';
    issues.push('Title is empty');
  } else if (titleTrimmed.length > STRICT_TITLE_MAX) {
    titleIssue = 'over-200';
    issues.push(`Title exceeds ${STRICT_TITLE_MAX} chars (${titleTrimmed.length}/${STRICT_TITLE_MAX})`);
    hasError = true;
  } else if (titleTrimmed.length > preset.titleMaxLength) {
    titleIssue = 'over-preset';
    issues.push(`Title exceeds ${preset.name} limit (${titleTrimmed.length}/${preset.titleMaxLength})`);
    hasError = true;
  }

  if (preset.descriptionRequired && !descTrimmed && !titleTrimmed) {
    issues.push('Description required');
  } else if (preset.descriptionRequired && !descTrimmed) {
    issues.push('Description recommended (falls back to Title if blank)');
  }
  if (descTrimmed.length > preset.descriptionMaxLength) {
    issues.push(`Description exceeds ${preset.descriptionMaxLength} chars`);
    hasError = true;
  }

  // Keyword tier: highlight optimal 25–50 range while enforcing preset max
  let keywordTier: ValidationResult['keywordTier'] = 'mid';
  if (list.length > preset.maxKeywords || list.length > OPTIMAL_KW_MAX) {
    keywordTier = 'high';
    issues.push(`Too many keywords (${list.length}/${preset.maxKeywords})`);
    hasError = true;
  } else if (list.length < preset.minKeywords) {
    keywordTier = 'low';
    issues.push(`Need at least ${preset.minKeywords} keywords (${list.length}/${preset.minKeywords})`);
  } else if (list.length >= OPTIMAL_KW_MIN && list.length <= preset.maxKeywords) {
    keywordTier = 'optimal';
  } else {
    keywordTier = 'mid';
  }

  if (duplicateCount > 0) {
    issues.push(`${duplicateCount} duplicate ${duplicateCount === 1 ? 'keyword' : 'keywords'}`);
  }

  if (preset.categoryRequired && !item.category) {
    issues.push('Category not selected');
  }

  const needsCleaning = duplicateCount > 0 || uniqueList.join(', ') !== item.keywords;

  if (hasError) {
    return {
      status: 'error',
      label: titleIssue === 'over-200' ? 'Title > 200' : 'Limit Exceeded',
      issues,
      keywordList: list,
      keywordCount: list.length,
      duplicateCount,
      keywordTier,
      titleLength: titleTrimmed.length,
      titleIssue,
      descriptionLength: descTrimmed.length,
      needsCleaning,
    };
  }

  if (issues.length > 0) {
    let label = 'Incomplete';
    if (titleIssue === 'empty') {
      label = 'Title Empty';
    } else if (duplicateCount > 0 && list.length >= preset.minKeywords) {
      label = `${duplicateCount} Duplicate${duplicateCount === 1 ? '' : 's'}`;
    } else if (list.length < preset.minKeywords) {
      label = 'Needs Keywords';
    } else if (!item.category && preset.categoryRequired) {
      label = 'No Category';
    } else if (preset.descriptionRequired && !descTrimmed) {
      label = 'No Description';
    }
    return {
      status: 'incomplete',
      label,
      issues,
      keywordList: list,
      keywordCount: list.length,
      duplicateCount,
      keywordTier,
      titleLength: titleTrimmed.length,
      titleIssue,
      descriptionLength: descTrimmed.length,
      needsCleaning,
    };
  }

  return {
    status: 'ready',
    label: keywordTier === 'optimal' ? 'Optimal' : 'Ready',
    issues: [],
    keywordList: list,
    keywordCount: list.length,
    duplicateCount: 0,
    keywordTier,
    titleLength: titleTrimmed.length,
    titleIssue: null,
    descriptionLength: descTrimmed.length,
    needsCleaning,
  };
}

function loadImageDimensions(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Attempts to extract an embedded JPEG preview thumbnail (common in Adobe Illustrator EPS XMP headers).
 */
function extractEmbeddedJpegFromBytes(bytes: Uint8Array): string | null {
  // Limit scan to first 2.5 MB to keep parsing instantaneous on large vector files.
  const limit = Math.min(bytes.length - 4, 2_500_000);
  let start = -1;

  for (let i = 0; i < limit; i++) {
    if (
      bytes[i] === 0xff &&
      bytes[i + 1] === 0xd8 &&
      bytes[i + 2] === 0xff &&
      (bytes[i + 3] === 0xe0 || bytes[i + 3] === 0xe1 || bytes[i + 3] === 0xdb)
    ) {
      // Skip tiny markers or false positives inside compressed data; check end marker within 600 KB
      const maxEnd = Math.min(bytes.length - 1, i + 600_000);
      let end = -1;
      for (let j = i + 64; j < maxEnd; j++) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          end = j + 2;
          // Prefer a substantial thumbnail (> 2 KB)
          if (end - i > 2048) {
            start = i;
            const slice = bytes.slice(start, end);
            const blob = new Blob([slice], { type: 'image/jpeg' });
            return URL.createObjectURL(blob);
          }
          break;
        }
      }
    }
  }
  return null;
}

interface ParsedEpsMeta {
  width: number | null;
  height: number | null;
  boundingBoxRaw?: string;
  title?: string;
  description?: string;
  keywords?: string;
  creator?: string;
  previewUrl: string | null;
}

async function parseEpsFile(file: File): Promise<ParsedEpsMeta> {
  const result: ParsedEpsMeta = {
    width: null,
    height: null,
    previewUrl: null,
  };

  try {
    // Read header chunk for fast metadata extraction
    const headerSlice = file.slice(0, 65536);
    const headerBuffer = await headerSlice.arrayBuffer();
    const headerText = new TextDecoder('latin1').decode(headerBuffer);

    const hiResMatch = headerText.match(
      /%%HiResBoundingBox:\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/
    );
    const bboxMatch = headerText.match(
      /%%BoundingBox:\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/
    );
    const chosen = hiResMatch ?? bboxMatch;
    if (chosen) {
      const x1 = parseFloat(chosen[1]);
      const y1 = parseFloat(chosen[2]);
      const x2 = parseFloat(chosen[3]);
      const y2 = parseFloat(chosen[4]);
      const w = Math.round(Math.abs(x2 - x1));
      const h = Math.round(Math.abs(y2 - y1));
      if (w > 0 && h > 0) {
        result.width = w;
        result.height = h;
        result.boundingBoxRaw = `${w} × ${h} pt`;
      }
    }

    const titleMatch = headerText.match(/%%Title:\s*\(?([^)\r\n]+)\)?/);
    if (titleMatch?.[1]) {
      const cleaned = titleMatch[1].trim();
      if (cleaned && !cleaned.toLowerCase().includes('untitled')) {
        result.title = cleaned.replace(/\.[^/.]+$/, '');
      }
    }

    const creatorMatch = headerText.match(/%%Creator:\s*([^\r\n]+)/);
    if (creatorMatch?.[1]) {
      result.creator = creatorMatch[1].trim().slice(0, 48);
    }

    // Attempt to read embedded XMP metadata (common in Illustrator EPS / AI files)
    const xmpSlice = file.slice(0, Math.min(file.size, 2_000_000));
    const xmpBytes = new Uint8Array(await xmpSlice.arrayBuffer());
    const xmpScanText = new TextDecoder('utf-8', { fatal: false }).decode(xmpBytes);
    const xmpStart = xmpScanText.indexOf('<x:xmpmeta');
    const xmpEnd = xmpStart !== -1 ? xmpScanText.indexOf('</x:xmpmeta>', xmpStart) : -1;
    if (xmpStart !== -1 && xmpEnd !== -1) {
      const parsedXmp = parseXmpXml(xmpScanText.slice(xmpStart, xmpEnd + '</x:xmpmeta>'.length));
      if (parsedXmp.title && !result.title) result.title = parsedXmp.title;
      if (parsedXmp.description) result.description = parsedXmp.description;
      if (parsedXmp.keywords.length > 0) result.keywords = parsedXmp.keywords.join(', ');
    }

    // Attempt to locate embedded JPEG preview inside the first 2.5 MB
    const scanSlice = file.slice(0, Math.min(file.size, 2_500_000));
    const scanBytes = new Uint8Array(await scanSlice.arrayBuffer());
    const extracted = extractEmbeddedJpegFromBytes(scanBytes);
    if (extracted) {
      const dims = await loadImageDimensions(extracted);
      if (dims && dims.width >= 32 && dims.height >= 32) {
        result.previewUrl = extracted;
      } else {
        URL.revokeObjectURL(extracted);
      }
    }
  } catch {
    // Graceful fallback if binary EPS header is non-standard
  }

  return result;
}

async function parseSvgFileMeta(file: File): Promise<{
  width: number | null;
  height: number | null;
  title: string;
  description: string;
  keywords: string;
}> {
  const out = { width: null as number | null, height: null as number | null, title: '', description: '', keywords: '' };
  try {
    const text = await file.text();
    const viewBox = text.match(/viewBox\s*=\s*["'][\d.,\s-]*?([\d.]+)[\s,]+([\d.]+)["']/i);
    if (viewBox) {
      out.width = Math.round(parseFloat(viewBox[1])) || null;
      out.height = Math.round(parseFloat(viewBox[2])) || null;
    }
    const wMatch = text.match(/<svg[^>]*\bwidth\s*=\s*["']([\d.]+)/i);
    const hMatch = text.match(/<svg[^>]*\bheight\s*=\s*["']([\d.]+)/i);
    if (!out.width && wMatch) out.width = Math.round(parseFloat(wMatch[1])) || null;
    if (!out.height && hMatch) out.height = Math.round(parseFloat(hMatch[1])) || null;

    const xmpStart = text.indexOf('<x:xmpmeta');
    const xmpEnd = xmpStart !== -1 ? text.indexOf('</x:xmpmeta>', xmpStart) : -1;
    if (xmpStart !== -1 && xmpEnd !== -1) {
      const parsed = parseXmpXml(text.slice(xmpStart, xmpEnd + '</x:xmpmeta>'.length));
      if (parsed.title) out.title = parsed.title;
      if (parsed.description) out.description = parsed.description;
      if (parsed.keywords.length > 0) out.keywords = parsed.keywords.join(', ');
    }
    if (!out.title) {
      const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch?.[1]) out.title = titleMatch[1].replace(/<[^>]+>/g, '').trim();
    }
    if (!out.description) {
      const descMatch = text.match(/<desc[^>]*>([\s\S]*?)<\/desc>/i);
      if (descMatch?.[1]) out.description = descMatch[1].replace(/<[^>]+>/g, '').trim();
    }
  } catch {
    // Graceful fallback
  }
  return out;
}

export function getDraftStorageKey(filename: string, fileSize: number): string {
  return `${filename}::${fileSize}`;
}

export async function parseMediaFile(
  file: File,
  draftMap: Record<string, DraftRecord>,
  defaultCategory: string
): Promise<MediaItem> {
  const format = detectFormat(file);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const draftKey = getDraftStorageKey(file.name, file.size);
  const existingDraft = draftMap[draftKey];

  let width: number | null = null;
  let height: number | null = null;
  let previewUrl: string | null = null;
  let previewIsEmbedded = false;
  let dimensionUnit: 'px' | 'pt' = 'px';
  let epsInfo: MediaItem['epsInfo'] | undefined;
  let epsTitle = '';
  let vectorDesc = '';
  let vectorKeywords = '';
  let jpegMeta: JpegInspection | undefined;
  let frameBlob: Blob | null = null;
  let isVideo = false;
  let durationSec = 0;

  if (format === 'EPS' || format === 'AI') {
    dimensionUnit = 'pt';
    const epsMeta = await parseEpsFile(file);
    width = epsMeta.width;
    height = epsMeta.height;
    previewUrl = epsMeta.previewUrl;
    previewIsEmbedded = Boolean(epsMeta.previewUrl);
    epsTitle = epsMeta.title ?? '';
    vectorDesc = epsMeta.description ?? '';
    vectorKeywords = epsMeta.keywords ?? '';
    epsInfo = {
      creator: epsMeta.creator,
      hasEmbeddedPreview: Boolean(epsMeta.previewUrl),
      boundingBoxRaw: epsMeta.boundingBoxRaw,
    };
  } else if (format === 'SVG') {
    dimensionUnit = 'px';
    previewUrl = URL.createObjectURL(file);
    const svgMeta = await parseSvgFileMeta(file);
    width = svgMeta.width;
    height = svgMeta.height;
    epsTitle = svgMeta.title;
    vectorDesc = svgMeta.description;
    vectorKeywords = svgMeta.keywords;
  } else if (format === 'VIDEO') {
    isVideo = true;
    const vid = await extractVideoFramePreview(file);
    previewUrl = vid.previewUrl;
    frameBlob = vid.frameBlob;
    width = vid.width;
    height = vid.height;
    durationSec = vid.durationSec;
  } else {
    previewUrl = URL.createObjectURL(file);
    const [dims, inspected] = await Promise.all([
      loadImageDimensions(previewUrl),
      format === 'JPG' ? inspectJpegFile(file) : Promise.resolve(undefined),
    ]);
    if (dims) {
      width = dims.width;
      height = dims.height;
    }
    jpegMeta = inspected;
  }

  const xmpTitle = jpegMeta?.xmp?.title ?? '';
  const xmpDesc = jpegMeta?.xmp?.description ?? '';
  const xmpKeywords =
    jpegMeta?.xmp?.keywords && jpegMeta.xmp.keywords.length > 0
      ? jpegMeta.xmp.keywords.join(', ')
      : '';
  const baseTitle = xmpTitle || epsTitle || filenameToTitle(file.name);
  const baseDesc = xmpDesc || vectorDesc;
  const baseKeywords = xmpKeywords || vectorKeywords;

  return {
    id,
    filename: file.name,
    fileSize: file.size,
    format,
    width,
    height,
    dimensionUnit,
    previewUrl,
    previewIsEmbedded,
    isVector: format === 'EPS' || format === 'AI' || format === 'SVG',
    isVideo,
    frameBlob,
    durationSec,
    aiStatus: 'idle',
    title: existingDraft?.title ?? baseTitle,
    description: existingDraft?.description ?? baseDesc,
    keywords: existingDraft?.keywords ?? baseKeywords,
    category: existingDraft?.category ?? defaultCategory,
    secondaryCategory: existingDraft?.secondaryCategory ?? '',
    editorial: existingDraft?.editorial ?? false,
    illustration:
      existingDraft?.illustration ?? (format === 'EPS' || format === 'AI' || format === 'SVG'),
    generativeAi: existingDraft?.generativeAi ?? false,
    matureContent: existingDraft?.matureContent ?? false,
    releases: existingDraft?.releases ?? '',
    prompt: existingDraft?.prompt ?? '',
    selected: false,
    addedAt: Date.now(),
    epsInfo,
    sourceFile: file,
    jpegMeta,
    sampleDraftRestored: Boolean(existingDraft),
  };
}

function renderSampleCanvas(
  variant: 'horizon' | 'geometric' | 'studio',
  width: number,
  height: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas unavailable'));
      return;
    }

    if (variant === 'horizon') {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#0b1d3a');
      sky.addColorStop(0.52, '#134e7e');
      sky.addColorStop(0.78, '#d97742');
      sky.addColorStop(1, '#f4b183');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      ctx.beginPath();
      ctx.arc(width * 0.68, height * 0.56, 86, 0, Math.PI * 2);
      ctx.fillStyle = '#fde68a';
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;

      const drawRidge = (color: string, yBase: number, amp: number, phase: number) => {
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 24) {
          const y =
            yBase +
            Math.sin(x * 0.0055 + phase) * amp +
            Math.cos(x * 0.013 + phase * 1.4) * (amp * 0.4);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      };
      drawRidge('#1e3a5f', height * 0.66, 52, 0.3);
      drawRidge('#10233d', height * 0.76, 38, 1.9);
      drawRidge('#07111f', height * 0.87, 26, 3.1);
    } else if (variant === 'geometric') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      // Clean blueprint grid
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Layered geometric arcs
      const colors = ['#0b3b6d', '#0099e5', '#38bdf8', '#1e293b'];
      colors.forEach((color, idx) => {
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(width * (0.28 + idx * 0.16), height * 0.52, 165 - idx * 22, 0, Math.PI * 2);
        ctx.globalAlpha = 0.88;
        ctx.fill();
        ctx.restore();
      });

      ctx.strokeStyle = '#f8fafc';
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.strokeRect(84, 72, width - 168, height - 144);
      ctx.globalAlpha = 1;
    } else {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#1e293b');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Studio light beam
      const beam = ctx.createRadialGradient(
        width * 0.32,
        height * 0.25,
        20,
        width * 0.5,
        height * 0.5,
        width * 0.65
      );
      beam.addColorStop(0, 'rgba(0, 153, 229, 0.35)');
      beam.addColorStop(0.55, 'rgba(11, 59, 109, 0.18)');
      beam.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, width, height);

      // Minimal plinth shapes
      ctx.fillStyle = '#334155';
      ctx.fillRect(width * 0.24, height * 0.62, width * 0.52, height * 0.2);

      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.62, width * 0.26, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.43, 84, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0, 153, 229, 0.25)';
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.43, 84, Math.PI * 0.1, Math.PI * 1.15);
      ctx.fill();
    }

    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to generate sample image'));
      },
      'image/png',
      0.92
    );
  });
}

export async function generateSampleBatch(platform: PlatformId): Promise<MediaItem[]> {
  const [horizonBlob, geometricBlob, studioBlob] = await Promise.all([
    renderSampleCanvas('horizon', 1200, 800),
    renderSampleCanvas('geometric', 1200, 800),
    renderSampleCanvas('studio', 1200, 800),
  ]);

  const now = Date.now();
  const catMap = {
    adobe: { landscape: '11', graphic: '8', tech: '19' },
    shutterstock: { landscape: 'Nature', graphic: 'Abstract', tech: 'Backgrounds/Textures' },
    freepik: { landscape: 'Photos', graphic: 'Vectors', tech: 'Mockups' },
    magnific: { landscape: 'Photos', graphic: 'Vectors', tech: 'Mockups' },
    vecteezy: { landscape: 'Nature', graphic: 'Vectors', tech: 'Backgrounds' },
    dreamstime: { landscape: 'Nature', graphic: 'Abstract', tech: 'Objects' },
  }[platform];

  return [
    {
      id: `sample-${now}-1`,
      filename: 'mountain-sunset-horizon.png',
      fileSize: horizonBlob.size,
      format: 'PNG',
      width: 1200,
      height: 800,
      dimensionUnit: 'px',
      previewUrl: URL.createObjectURL(horizonBlob),
      previewIsEmbedded: false,
      isVector: false,
      title: 'Mountain ridge silhouette at golden sunset over calm horizon',
      description: 'Minimalist layered mountain landscape silhouetted against a warm amber and deep blue evening sky.',
      keywords:
        'mountain, sunset, horizon, landscape, silhouette, twilight, nature, scenic, ridge, dusk, golden hour, outdoors, travel, calm, evening, peak, wilderness, adventure, sky, orange, blue, tranquil, serene, vista, panoramic, atmosphere, gradient',
      category: catMap.landscape,
      secondaryCategory: '',
      editorial: false,
      illustration: true,
      generativeAi: false,
      matureContent: false,
      releases: '',
      prompt: '',
      selected: false,
      addedAt: now,
    },
    {
      id: `sample-${now}-2`,
      filename: 'abstract-geometric-grid.png',
      fileSize: geometricBlob.size,
      format: 'PNG',
      width: 1200,
      height: 800,
      dimensionUnit: 'px',
      previewUrl: URL.createObjectURL(geometricBlob),
      previewIsEmbedded: false,
      isVector: false,
      title: 'Abstract geometric blue circles on dark blueprint grid',
      description: 'Modern corporate vector-style graphic featuring overlapping cyan and navy circles over a slate technical grid.',
      keywords:
        'abstract, geometric, blue, grid, circles, background, modern, corporate, minimal, cyan, template, design, abstract, blue, vector, futuristic',
      category: catMap.graphic,
      secondaryCategory: '',
      editorial: false,
      illustration: true,
      generativeAi: true,
      matureContent: false,
      releases: '',
      prompt: 'Minimalist overlapping geometric cyan and navy circles on a dark slate blueprint grid',
      selected: false,
      addedAt: now + 1,
    },
    {
      id: `sample-${now}-3`,
      filename: 'minimal-studio-plinth-mockup.png',
      fileSize: studioBlob.size,
      format: 'PNG',
      width: 1200,
      height: 800,
      dimensionUnit: 'px',
      previewUrl: URL.createObjectURL(studioBlob),
      previewIsEmbedded: false,
      isVector: false,
      title: '',
      description: '',
      keywords: 'podium, sphere, studio, dark',
      category: '',
      secondaryCategory: '',
      editorial: false,
      illustration: true,
      generativeAi: false,
      matureContent: false,
      releases: '',
      prompt: '',
      selected: false,
      addedAt: now + 2,
    },
  ];
}
