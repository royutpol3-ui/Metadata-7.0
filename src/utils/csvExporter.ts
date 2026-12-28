import { PLATFORM_PRESETS } from '../data/presets';
import { AssetFormat, MediaItem, PlatformId } from '../types/metadata';
import { parseKeywords } from './fileParser';

const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv', 'mpg', 'mpeg']);
const PLATFORM_SUPPORTED_EXTENSIONS: Record<PlatformId, Set<string>> = {
  adobe: new Set([
    'jpg',
    'jpeg',
    'png',
    'eps',
    'ai',
    'svg',
    'mp4',
    'mov',
    'mpg',
    'mpeg',
    'm4v',
    'avi',
  ]),
  shutterstock: new Set(['jpg', 'jpeg', 'eps', 'tif', 'tiff', 'mp4', 'mov', 'mxf']),
  freepik: new Set(['jpg', 'jpeg', 'png', 'eps', 'ai', 'svg', 'psd', 'mp4', 'mov', 'zip']),
  magnific: new Set(['jpg', 'jpeg', 'png', 'eps', 'ai', 'svg', 'psd', 'mp4', 'mov', 'zip']),
  vecteezy: new Set(['jpg', 'jpeg', 'png', 'eps', 'ai', 'svg', 'psd', 'mp4', 'mov', 'zip']),
  dreamstime: new Set([
    'jpg',
    'jpeg',
    'png',
    'eps',
    'ai',
    'svg',
    'tif',
    'tiff',
    'mp4',
    'mov',
  ]),
};
const FREEPIK_JUNK_EXTENSION_TAGS = new Set([
  'jpg',
  'jpeg',
  'png',
  'eps',
  'svg',
  'psd',
  'mp4',
  'mov',
  'avi',
  'mkv',
  'mxf',
  'tif',
  'tiff',
  'zip',
]);
const ADOBE_CATEGORY_IDS = new Set(
  Array.from({ length: 21 }, (_, idx) => String(idx + 1))
);
const ADOBE_CATEGORY_NAME_TO_ID: Record<string, string> = {
  animals: '1',
  'animals/wildlife': '1',
  wildlife: '1',
  buildings: '2',
  architecture: '2',
  'buildings/landmarks': '2',
  'buildings and architecture': '2',
  interiors: '2',
  business: '3',
  'business/finance': '3',
  finance: '3',
  drinks: '4',
  drink: '4',
  'the environment': '5',
  environment: '5',
  'states of mind': '6',
  food: '7',
  'food and drink': '7',
  'food & drink': '7',
  'graphic resources': '8',
  abstract: '8',
  arts: '8',
  art: '8',
  'backgrounds/textures': '8',
  backgrounds: '8',
  textures: '8',
  patterns: '8',
  icons: '8',
  vectors: '8',
  illustrations: '8',
  objects: '8',
  'signs/symbols': '8',
  miscellaneous: '8',
  vintage: '8',
  videos: '8',
  video: '8',
  mockups: '8',
  'hobbies and leisure': '9',
  hobbies: '9',
  leisure: '9',
  holidays: '9',
  industry: '10',
  industrial: '10',
  landscape: '11',
  nature: '11',
  'parks/outdoor': '11',
  outdoor: '11',
  lifestyle: '12',
  'beauty/fashion': '12',
  people: '13',
  celebrities: '13',
  'plants and flowers': '14',
  plants: '14',
  flowers: '14',
  'culture and religion': '15',
  culture: '15',
  religion: '15',
  science: '16',
  'healthcare/medical': '16',
  education: '16',
  'social issues': '17',
  sports: '18',
  'sports/recreation': '18',
  technology: '19',
  'social media': '19',
  transport: '20',
  transportation: '20',
  travel: '21',
};

/**
 * Single source of truth for which platforms strictly forbid UTF-8 BOM.
 * Vecteezy ("incorrect header line. It should include Filename column"),
 * Shutterstock, and Freepik reject "\uFEFF" prefixed headers.
 */
export function platformAllowsBom(platform: PlatformId): boolean {
  return platform === 'adobe' || platform === 'dreamstime';
}

/**
 * None of the supported stock portals accept an unknown trailing column such as
 * "Generative AI" in CSV uploads — Adobe Stock rejects any extra/renamed header.
 */
export function platformAllowsAiColumn(_platform: PlatformId): boolean {
  return false;
}

/**
 * Official Freepik & Magnific contributor CSVs use semicolon (`;`) as the column
 * delimiter so commas inside Keywords, Title, or Prompt never break column alignment.
 */
export function platformCsvDelimiter(platform: PlatformId): string {
  return platform === 'magnific' || platform === 'freepik' ? ';' : ',';
}

function sanitizeReleasesField(raw?: string): string {
  const cleaned = stripControlAndNewlines(String(raw ?? ''))
    .replace(/"+/g, '')
    .trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower === 'none' || lower === 'n/a' || lower === 'na' || lower === 'no' || lower === 'nil' || lower === '-') {
    return '';
  }
  return cleaned.slice(0, 120);
}

function normalizeDreamstimeCategoryId(raw?: string): string {
  const cleaned = stripControlAndNewlines(String(raw ?? ''));
  if (!cleaned) return '';
  const match = cleaned.match(/^\d+$/);
  return match && Number(match[0]) > 0 ? match[0] : '';
}

export function normalizeAdobeCategory(raw: string): string {
  const cleaned = stripControlAndNewlines(raw);
  if (!cleaned) return '';
  if (ADOBE_CATEGORY_IDS.has(cleaned)) return cleaned;
  const numericPrefix = cleaned.match(/^(\d{1,2})\b/);
  if (numericPrefix && ADOBE_CATEGORY_IDS.has(numericPrefix[1])) {
    return numericPrefix[1];
  }
  return ADOBE_CATEGORY_NAME_TO_ID[cleaned.toLowerCase()] ?? '';
}

const OFFICIAL_SHUTTERSTOCK_CATEGORIES = [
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
] as const;

/**
 * Exact intersection of categories accepted by Shutterstock Video CSV uploads.
 * Photo-only categories such as "Abstract", "Miscellaneous", "Parks/Outdoor",
 * "Interiors", "Beauty/Fashion", "Vintage", etc. trigger ERROR_MEDIA_CATEGORIES_INVALID
 * on submit.shutterstock.com/portfolio/not_submitted/video.
 */
export const OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES = [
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
] as const;

const SHUTTERSTOCK_VIDEO_CATEGORY_SET = new Set<string>(OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES);

const SHUTTERSTOCK_IMAGE_TO_VIDEO_CATEGORY_MAP: Record<string, string> = {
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

const SHUTTERSTOCK_CATEGORY_BY_LOWER = new Map<string, string>(
  OFFICIAL_SHUTTERSTOCK_CATEGORIES.map((c) => [c.toLowerCase(), c])
);

const SHUTTERSTOCK_CATEGORY_ALIASES: Record<string, string> = {
  // Adobe numeric IDs mapped cleanly in case user switched platforms without re-running AI
  '1': 'Animals/Wildlife',
  '2': 'Buildings/Landmarks',
  '3': 'Business/Finance',
  '4': 'Food and drink',
  '5': 'Nature',
  '6': 'People',
  '7': 'Food and drink',
  '8': 'Abstract',
  '9': 'Sports/Recreation',
  '10': 'Industrial',
  '11': 'Nature',
  '12': 'People',
  '13': 'People',
  '14': 'Nature',
  '15': 'Religion',
  '16': 'Science',
  '17': 'People',
  '18': 'Sports/Recreation',
  '19': 'Technology',
  '20': 'Transportation',
  '21': 'Buildings/Landmarks',
  // Common deprecated / cross-platform / video-UI category aliases
  celebrities: 'People',
  celebrity: 'People',
  editorial: 'Miscellaneous',
  art: 'Arts',
  'the arts': 'Arts',
  'health care': 'Healthcare/Medical',
  vectors: 'Arts',
  vector: 'Arts',
  illustrations: 'Arts',
  illustration: 'Arts',
  icons: 'Signs/Symbols',
  icon: 'Signs/Symbols',
  'graphic resources': 'Abstract',
  backgrounds: 'Backgrounds/Textures',
  background: 'Backgrounds/Textures',
  textures: 'Backgrounds/Textures',
  texture: 'Backgrounds/Textures',
  patterns: 'Backgrounds/Textures',
  pattern: 'Backgrounds/Textures',
  business: 'Business/Finance',
  finance: 'Business/Finance',
  animals: 'Animals/Wildlife',
  wildlife: 'Animals/Wildlife',
  food: 'Food and drink',
  drinks: 'Food and drink',
  'food & drink': 'Food and drink',
  'food and drinks': 'Food and drink',
  buildings: 'Buildings/Landmarks',
  architecture: 'Buildings/Landmarks',
  landmarks: 'Buildings/Landmarks',
  health: 'Healthcare/Medical',
  healthcare: 'Healthcare/Medical',
  medical: 'Healthcare/Medical',
  beauty: 'Beauty/Fashion',
  fashion: 'Beauty/Fashion',
  parks: 'Parks/Outdoor',
  outdoor: 'Parks/Outdoor',
  outdoors: 'Parks/Outdoor',
  landscape: 'Parks/Outdoor',
  'plants and flowers': 'Nature',
  signs: 'Signs/Symbols',
  symbols: 'Signs/Symbols',
  sports: 'Sports/Recreation',
  sport: 'Sports/Recreation',
  recreation: 'Sports/Recreation',
  hobbies: 'Sports/Recreation',
  leisure: 'Sports/Recreation',
  transport: 'Transportation',
  travel: 'Buildings/Landmarks',
  videos: 'Backgrounds/Textures',
  video: 'Backgrounds/Textures',
  footage: 'Backgrounds/Textures',
  motion: 'Backgrounds/Textures',
  mockups: 'Objects',
  'social media': 'Technology',
};

function normalizeSmartPunctuation(value: string): string {
  return String(value ?? '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2000-\u200B\uFEFF]/g, ' ');
}

function stripControlAndNewlines(value: string): string {
  return normalizeSmartPunctuation(value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1F\x7F]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sanitizeCleanText(value: string, maxLength: number): string {
  const cleaned = stripControlAndNewlines(value)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/"+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return truncateCleanly(cleaned, maxLength);
}

function sanitizeShutterstockDescription(description: string, title: string, maxLength: number): string {
  const cleanField = (val: string) =>
    stripControlAndNewlines(val)
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/"+/g, ' ')
      .replace(/[#@*$%<>\\|[\]{}^~`]/g, ' ')
      .replace(/\s*,\s*,+/g, ',')
      .replace(/\.{4,}/g, '...')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[,;:\-\s]+|[,;:\-\s]+$/g, '')
      .trim();

  const descCleaned = cleanField(description);
  const titleCleaned = cleanField(title);
  const descWords = descCleaned ? descCleaned.split(/\s+/).filter(Boolean).length : 0;
  const titleWords = titleCleaned ? titleCleaned.split(/\s+/).filter(Boolean).length : 0;

  // Shutterstock requires natural-language descriptions >= 5 words; prefer the fuller title if description is too short
  const chosen =
    descCleaned && (descWords >= 5 || descWords >= titleWords) ? descCleaned : titleCleaned || descCleaned;

  return truncateCleanly(chosen, maxLength);
}

function sanitizeShutterstockKeywordList(raw: string, maxKeywords: number): string[] {
  const parts = parseKeywords(normalizeSmartPunctuation(raw)).uniqueList;
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const part of parts) {
    const stripped = truncateCleanly(
      part
        .replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)/, '')
        .replace(/[^a-zA-Z0-9\s-]/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/-{2,}/g, '-')
        .replace(/^[- ]+|[- ]+$/g, '')
        .toLowerCase()
        .trim(),
      40
    );

    if (stripped.length < 2) continue;
    // Skip pure-number junk tokens
    if (/^\d+$/.test(stripped)) continue;
    if (seen.has(stripped)) continue;

    seen.add(stripped);
    cleaned.push(stripped);
    if (cleaned.length >= maxKeywords) break;
  }

  return cleaned;
}

function sanitizePlatformKeywordList(
  raw: string,
  maxKeywords: number,
  platform: PlatformId
): string[] {
  if (platform === 'shutterstock') {
    return sanitizeShutterstockKeywordList(raw, maxKeywords);
  }
  const parts = parseKeywords(normalizeSmartPunctuation(raw)).uniqueList;
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const part of parts) {
    const stripped = truncateCleanly(
      stripControlAndNewlines(part)
        .replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)/, '')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/["\\]/g, '')
        .replace(/\s+/g, ' ')
        .replace(/^[,;:\-\s]+|[,;:\-\s]+$/g, '')
        .toLowerCase()
        .trim(),
      50
    );

    if (stripped.length < 2) continue;
    if (
      (platform === 'freepik' || platform === 'magnific') &&
      FREEPIK_JUNK_EXTENSION_TAGS.has(stripped)
    ) {
      continue;
    }
    if (seen.has(stripped)) continue;

    seen.add(stripped);
    cleaned.push(stripped);
    if (cleaned.length >= maxKeywords) break;
  }

  return cleaned;
}

function sanitizeFilename(filename: string): string {
  // CRITICAL: Preserve exact filename characters (including Unicode like …, –, —, smart quotes, etc.)
  // so CSV rows match the REAL uploaded files byte-for-byte on every stock portal.
  const withoutControls = String(filename ?? '')
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, '')
    .trim();
  // Remove accidental directory paths (e.g., C:\folder\clip.mp4 or dir/clip.mp4)
  const parts = withoutControls.split(/[\\/]/);
  return (parts[parts.length - 1] ?? withoutControls).trim();
}

function getExtLower(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot === -1) return '';
  return filename.slice(dot + 1).toLowerCase();
}

function isVideoFilename(filename: string): boolean {
  return VIDEO_EXTENSIONS.has(getExtLower(filename));
}

/**
 * Escapes a single CSV field strictly per RFC 4180:
 * - Fields containing double quotes, commas, CR, or LF are enclosed in double quotes.
 * - Embedded double quotes are escaped by doubling them ("").
 */
export function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function quoteCsvCell(value: string, forceQuote: boolean, delimiter = ','): string {
  const str = String(value ?? '');
  const needsQuote =
    forceQuote ||
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\r') ||
    str.includes('\n');
  if (needsQuote) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function applyExtensionOverride(
  filename: string,
  extOverride?: string,
  format?: AssetFormat
): string {
  const cleanName = sanitizeFilename(filename);
  if (!extOverride || extOverride === 'keep') return cleanName;

  const targetExt = extOverride.replace(/^\./, '').toLowerCase();
  const isVideoAsset = format === 'VIDEO' || isVideoFilename(cleanName);
  const targetIsVideo = VIDEO_EXTENSIONS.has(targetExt);

  // Never turn a video filename (.mp4/.mov) into an image/vector extension (or vice versa)
  if (isVideoAsset && !targetIsVideo) return cleanName;
  if (!isVideoAsset && targetIsVideo) return cleanName;

  const dot = cleanName.lastIndexOf('.');
  const base = dot !== -1 ? cleanName.slice(0, dot) : cleanName;
  return `${base}.${targetExt}`;
}

export function normalizeShutterstockCategory(raw: string, isVideo = false): string {
  const trimmed = stripControlAndNewlines(raw);
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const base =
    SHUTTERSTOCK_CATEGORY_BY_LOWER.get(lower) ?? SHUTTERSTOCK_CATEGORY_ALIASES[lower] ?? '';
  if (!base) return '';

  if (isVideo && !SHUTTERSTOCK_VIDEO_CATEGORY_SET.has(base)) {
    return SHUTTERSTOCK_IMAGE_TO_VIDEO_CATEGORY_MAP[base] ?? 'Backgrounds/Textures';
  }
  return base;
}

function buildShutterstockCategories(primary: string, secondary: string, isVideo = false): string {
  const candidates = [primary, secondary]
    .flatMap((val) => String(val ?? '').split(','))
    .map((val) => normalizeShutterstockCategory(val, isVideo))
    .filter(Boolean);

  const unique: string[] = [];
  for (const cat of candidates) {
    if (!unique.includes(cat)) unique.push(cat);
    if (unique.length >= 2) break;
  }

  if (unique.length > 0) return unique.join(',');
  // Video CSV rejects "Miscellaneous" (ERROR_MEDIA_CATEGORIES_INVALID) — use Backgrounds/Textures
  return isVideo ? 'Backgrounds/Textures' : 'Miscellaneous';
}

function truncateCleanly(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > maxLength * 0.6) {
    return sliced.slice(0, lastSpace).replace(/[,;:\-\s]+$/, '').trim();
  }
  return sliced.trim();
}

export interface ShutterstockRowIssue {
  filename: string;
  reasons: string[];
}

export interface ShutterstockReadinessReport {
  total: number;
  lowKeywordCount: number;
  emptyDescriptionCount: number;
  missingFilenameCount: number;
  duplicateFilenameCount: number;
  unsupportedFormatCount: number;
  rowIssues: ShutterstockRowIssue[];
  issues: string[];
}

export function checkPlatformCsvReadiness(
  items: MediaItem[],
  platform: PlatformId,
  extensionOverride = 'keep'
): ShutterstockReadinessReport {
  const preset = PLATFORM_PRESETS[platform];
  const supportedExts = PLATFORM_SUPPORTED_EXTENSIONS[platform];
  const supportedHint = Array.from(supportedExts)
    .slice(0, 6)
    .map((e) => `.${e}`)
    .join('/');

  let lowKeywordCount = 0;
  let emptyDescriptionCount = 0;
  let missingFilenameCount = 0;
  let duplicateFilenameCount = 0;
  let unsupportedFormatCount = 0;

  const seenNames = new Set<string>();
  const rowIssues: ShutterstockRowIssue[] = [];

  for (const item of items) {
    const fname = applyExtensionOverride(item.filename, extensionOverride, item.format);
    const reasons: string[] = [];

    if (!fname) {
      missingFilenameCount += 1;
      reasons.push('ফাইলের নাম ফাঁকা');
    } else {
      const lower = fname.toLowerCase();
      if (seenNames.has(lower)) {
        duplicateFilenameCount += 1;
        reasons.push('একই নামের ডুপ্লিকেট ফাইল');
      } else {
        seenNames.add(lower);
      }

      if (/[,<>:"/\\|?*]/.test(fname)) {
        reasons.push('ফাইলের নামে অবৈধ চিহ্ন আছে');
      }
      if (/[^\x20-\x7E]/.test(fname)) {
        reasons.push('ফাইলের নামে নন-ইংরেজি অক্ষর আছে');
      }
      if ((platform === 'shutterstock' || platform === 'vecteezy') && /\s/.test(fname)) {
        reasons.push('ফাইলের নামে স্পেস আছে (ড্যাশ বা আন্ডারস্কোর ব্যবহার করুন)');
      }

      const ext = getExtLower(fname);
      if (ext && !supportedExts.has(ext)) {
        unsupportedFormatCount += 1;
        reasons.push(`.${ext} ফরম্যাট ${preset.shortName} সাপোর্ট করে না (${supportedHint} ব্যবহার করুন)`);
      }
    }

    if (platform === 'shutterstock') {
      const desc = sanitizeShutterstockDescription(item.description, item.title, preset.descriptionMaxLength);
      const wordCount = desc ? desc.split(/\s+/).filter(Boolean).length : 0;
      if (desc.length < 5 || wordCount < 5) {
        emptyDescriptionCount += 1;
        reasons.push('Description খুব ছোট (কমপক্ষে ৫ শব্দের ইংরেজি বাক্য দিন)');
      }
    } else {
      const title = sanitizeCleanText(item.title, preset.titleMaxLength);
      if (title.length < 3) {
        emptyDescriptionCount += 1;
        reasons.push('Title ফাঁকা বা খুব ছোট');
      }
    }

    const validKws = sanitizePlatformKeywordList(item.keywords, preset.maxKeywords, platform);
    if (validKws.length < preset.minKeywords) {
      lowKeywordCount += 1;
      reasons.push(
        `মাত্র ${validKws.length}টি ভ্যালিড Keyword (কমপক্ষে ${preset.minKeywords}টি লাগবে)`
      );
    }

    if (reasons.length > 0) {
      rowIssues.push({ filename: fname || '(unnamed)', reasons });
    }
  }

  const issues: string[] = [];
  if (missingFilenameCount > 0) {
    issues.push(`${missingFilenameCount}টি ফাইলের নাম ফাঁকা`);
  }
  if (duplicateFilenameCount > 0) {
    issues.push(`${duplicateFilenameCount}টি ডুপ্লিকেট ফাইলের নাম`);
  }
  if (unsupportedFormatCount > 0) {
    issues.push(`${unsupportedFormatCount}টি অসাপোর্টেড ফরম্যাট`);
  }
  if (emptyDescriptionCount > 0) {
    issues.push(
      platform === 'shutterstock'
        ? `${emptyDescriptionCount}টি ফাইলের Description খুব ছোট`
        : `${emptyDescriptionCount}টি ফাইলের Title খুব ছোট`
    );
  }
  if (lowKeywordCount > 0) {
    issues.push(
      `${lowKeywordCount}টি ফাইলে কমপক্ষে ${preset.minKeywords}টি ভ্যালিড Keyword নেই`
    );
  }

  return {
    total: items.length,
    lowKeywordCount,
    emptyDescriptionCount,
    missingFilenameCount,
    duplicateFilenameCount,
    unsupportedFormatCount,
    rowIssues,
    issues,
  };
}

export function checkShutterstockCsvReadiness(
  items: MediaItem[],
  extensionOverride = 'keep'
): ShutterstockReadinessReport {
  return checkPlatformCsvReadiness(items, 'shutterstock', extensionOverride);
}

/**
 * Produces a clean, stock-portal-safe ASCII English filename while preserving extension.
 * Converts smart punctuation (including Unicode ellipsis `…` U+2026) and removes illegal
 * or non-English characters so CSV rows match uploaded files cleanly on all stock sites.
 */
export function sanitizeStockFilename(
  filename: string,
  options?: { replaceSpaces?: boolean }
): string {
  const replaceSpaces = options?.replaceSpaces ?? true;
  const raw = sanitizeFilename(filename);
  if (!raw) return 'asset.jpg';

  const lastDot = raw.lastIndexOf('.');
  const hasExt = lastDot > 0 && lastDot < raw.length - 1;
  const rawBase = hasExt ? raw.slice(0, lastDot) : raw;
  const rawExt = hasExt
    ? raw
        .slice(lastDot + 1)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    : '';

  let base = normalizeSmartPunctuation(rawBase)
    .replace(/\.{2,}/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/[,<>:"/\\|?*]/g, '_');

  if (replaceSpaces) {
    base = base.replace(/\s+/g, '_');
  } else {
    base = base.replace(/\s{2,}/g, ' ');
  }

  base = base
    .replace(/_{2,}/g, '_')
    .replace(/-{2,}/g, '-')
    .replace(/^[._\-\s]+|[._\-\s]+$/g, '')
    .trim();

  if (!base) {
    base = 'asset';
  }

  return rawExt ? `${base}.${rawExt}` : base;
}

export interface AutoFixCsvResult {
  items: MediaItem[];
  fixedCount: number;
  filenameChangedCount: number;
  changes: Array<{ id: string; oldName: string; newName: string }>;
}

/**
 * Automatically repairs fixable CSV issues (non-ASCII/ellipsis filenames, illegal chars,
 * spaces on strict portals, duplicate filenames, and empty/too-short titles or descriptions)
 * BEFORE generating a CSV or ZIP bundle.
 */
export function autoFixCsvItems(
  items: MediaItem[],
  platform: PlatformId,
  extensionOverride = 'keep'
): AutoFixCsvResult {
  const preset = PLATFORM_PRESETS[platform];
  const needsNoSpaces = platform === 'shutterstock' || platform === 'vecteezy';
  const usedNames = new Set<string>();
  const changes: Array<{ id: string; oldName: string; newName: string }> = [];
  let fixedCount = 0;

  const fixedItems = items.map((item) => {
    const oldName = item.filename;
    const rawWithExt = applyExtensionOverride(oldName, extensionOverride, item.format);
    const hasFilenameIssue =
      !rawWithExt ||
      /[,<>:"/\\|?*]/.test(rawWithExt) ||
      /[^\x20-\x7E]/.test(rawWithExt) ||
      (needsNoSpaces && /\s/.test(rawWithExt)) ||
      usedNames.has(rawWithExt.toLowerCase());

    let nextName = rawWithExt;
    if (hasFilenameIssue) {
      let candidate = sanitizeStockFilename(oldName, { replaceSpaces: true });
      // Respect extension override if user chose one and it matches media family
      if (extensionOverride && extensionOverride !== 'keep') {
        candidate = applyExtensionOverride(candidate, extensionOverride, item.format);
      }
      if (usedNames.has(candidate.toLowerCase())) {
        const dot = candidate.lastIndexOf('.');
        const base = dot > 0 ? candidate.slice(0, dot) : candidate;
        const ext = dot > 0 ? candidate.slice(dot) : '';
        let n = 2;
        let uniqueCandidate = `${base}_${n}${ext}`;
        while (usedNames.has(uniqueCandidate.toLowerCase())) {
          n += 1;
          uniqueCandidate = `${base}_${n}${ext}`;
        }
        candidate = uniqueCandidate;
      }
      nextName = candidate;
    }

    usedNames.add(nextName.toLowerCase());

    const didRename = hasFilenameIssue && nextName !== oldName;
    let changed = didRename;
    let nextSourceFile = item.sourceFile;
    if (didRename) {
      changes.push({ id: item.id, oldName, newName: nextName });
      if (item.sourceFile && typeof File === 'function') {
        try {
          nextSourceFile = new File([item.sourceFile], nextName, {
            type: item.sourceFile.type,
            lastModified:
              item.sourceFile instanceof File ? item.sourceFile.lastModified : Date.now(),
          });
        } catch {
          nextSourceFile = item.sourceFile;
        }
      }
    }

    let nextTitle = item.title;
    let nextDesc = item.description;

    const cleanTitle = sanitizeCleanText(nextTitle, preset.titleMaxLength);
    if (cleanTitle.length < 3) {
      const derived = nextName
        .replace(/\.[^.]+$/, '')
        .replace(/[_\-]+/g, ' ')
        .replace(/\b[0-9a-f]{6,}\b$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (derived.length >= 3) {
        nextTitle = derived.charAt(0).toUpperCase() + derived.slice(1);
        changed = true;
      }
    }

    if (platform === 'shutterstock') {
      const desc = sanitizeShutterstockDescription(
        nextDesc,
        nextTitle,
        preset.descriptionMaxLength
      );
      const wordCount = desc ? desc.split(/\s+/).filter(Boolean).length : 0;
      if (desc.length < 5 || wordCount < 5) {
        const cleanedTitle = sanitizeCleanText(nextTitle, preset.descriptionMaxLength);
        if (cleanedTitle && cleanedTitle.split(/\s+/).filter(Boolean).length >= 5) {
          nextDesc = cleanedTitle;
          changed = true;
        }
      }
    }

    if (changed) {
      fixedCount += 1;
      return {
        ...item,
        filename: didRename ? nextName : oldName,
        sourceFile: nextSourceFile,
        title: nextTitle,
        description: nextDesc,
      };
    }
    return item;
  });

  return {
    items: fixedItems,
    fixedCount,
    filenameChangedCount: changes.length,
    changes,
  };
}

export function buildCsvRows(
  items: MediaItem[],
  platform: PlatformId,
  includeAiColumn = false,
  extensionOverride = 'keep'
): string[][] {
  const preset = PLATFORM_PRESETS[platform];
  // Only Adobe Stock optionally permits an extra trailing column
  const allowAiColumn = includeAiColumn && platformAllowsAiColumn(platform);
  const header = allowAiColumn
    ? [...preset.csvHeaders, 'Generative AI']
    : [...preset.csvHeaders];
  const rows: string[][] = [header];

  for (const item of items) {
    const filename = applyExtensionOverride(item.filename, extensionOverride, item.format);
    const isVideoAsset = item.format === 'VIDEO' || isVideoFilename(filename);

    let row: string[];
    if (platform === 'adobe') {
      const cleanKeywords = sanitizePlatformKeywordList(
        item.keywords,
        preset.maxKeywords,
        'adobe'
      ).join(', ');
      row = [
        filename,
        sanitizeCleanText(item.title, preset.titleMaxLength),
        cleanKeywords,
        normalizeAdobeCategory(item.category),
        sanitizeReleasesField(item.releases),
      ];
    } else if (platform === 'shutterstock') {
      const description = sanitizeShutterstockDescription(
        item.description,
        item.title,
        preset.descriptionMaxLength
      );
      const cleanKeywords = sanitizeShutterstockKeywordList(item.keywords, preset.maxKeywords).join(
        ','
      );
      const categories = buildShutterstockCategories(
        item.category,
        item.secondaryCategory,
        isVideoAsset
      );
      // Official Shutterstock column order:
      // Filename, Description, Keywords, Categories, Illustration, Mature Content, Editorial
      row = [
        filename,
        description,
        cleanKeywords,
        categories,
        isVideoAsset ? 'no' : item.illustration ? 'yes' : 'no',
        item.matureContent ? 'yes' : 'no',
        item.editorial ? 'yes' : 'no',
      ];
    } else if (platform === 'freepik') {
      const cleanKeywords = sanitizePlatformKeywordList(
        item.keywords,
        preset.maxKeywords,
        'freepik'
      ).join(', ');
      row = [
        filename,
        sanitizeCleanText(item.title, preset.titleMaxLength),
        cleanKeywords,
        sanitizeCleanText(item.prompt ?? '', 500),
      ];
    } else if (platform === 'magnific') {
      const kwList = sanitizePlatformKeywordList(
        item.keywords,
        preset.maxKeywords,
        'magnific'
      );
      if (item.generativeAi && !kwList.includes('_ai_generated')) {
        if (kwList.length >= preset.maxKeywords) {
          kwList.pop();
        }
        kwList.push('_ai_generated');
      }
      row = [
        filename,
        sanitizeCleanText(item.title, preset.titleMaxLength),
        kwList.join(', '),
        sanitizeCleanText(item.prompt ?? '', 500),
        sanitizeCleanText(item.aiModel ?? '', 80),
      ];
    } else if (platform === 'dreamstime') {
      // Official 15-column Dreamstime FTP CSV format:
      // Filename,Image Name,Description,Category 1,Category 2,Category 3,Keywords,Free,W-EL,P-EL,SR-EL,SR-Price,Editorial,MR doc Ids,Pr Docs
      const rawTitle = sanitizeCleanText(item.title, preset.titleMaxLength);
      const rawDesc =
        sanitizeCleanText(item.description, preset.descriptionMaxLength) ||
        sanitizeCleanText(item.title, preset.descriptionMaxLength);
      const cleanKeywords = sanitizePlatformKeywordList(
        item.keywords,
        preset.maxKeywords,
        'dreamstime'
      ).join(', ');
      row = [
        filename,
        rawTitle,
        rawDesc,
        normalizeDreamstimeCategoryId(item.category),
        '0',
        '0',
        cleanKeywords,
        '0',
        '1',
        '1',
        '0',
        '0',
        item.editorial ? '1' : '0',
        sanitizeReleasesField(item.releases),
        '0',
      ];
    } else {
      // Vecteezy: Filename, Title, Description, Keywords
      const rawTitle = sanitizeCleanText(item.title, preset.titleMaxLength);
      const rawDesc =
        sanitizeCleanText(item.description, preset.descriptionMaxLength) ||
        sanitizeCleanText(item.title, preset.descriptionMaxLength);
      const cleanKeywords = sanitizePlatformKeywordList(
        item.keywords,
        preset.maxKeywords,
        platform
      ).join(', ');
      row = [filename, rawTitle, rawDesc, cleanKeywords];
    }

    if (allowAiColumn) {
      row.push(item.generativeAi ? 'yes' : 'no');
    }
    rows.push(row);
  }

  return rows;
}

/**
 * Generates an RFC 4180 CSV string tuned per stock portal.
 * - LF (\n) line endings prevent trailing "\r" on the last column across web parsers.
 * - UTF-8 BOM is ALWAYS stripped on Vecteezy, Shutterstock, and Freepik (they reject "\uFEFFFilename").
 * - Description, Keywords, and Categories are always quoted on Shutterstock; Title/Description/Keywords
 *   are quoted on Vecteezy/Freepik/Dreamstime/Adobe whenever needed (and Keywords always quoted for safety).
 */
export function generateCsvString(
  items: MediaItem[],
  platform: PlatformId,
  includeBom = false,
  includeAiColumn = false,
  extensionOverride = 'keep'
): string {
  const rows = buildCsvRows(items, platform, includeAiColumn, extensionOverride);
  const isShutterstock = platform === 'shutterstock';
  const delimiter = platformCsvDelimiter(platform);
  const body = rows
    .map((row, rowIdx) =>
      row
        .map((cell, colIdx) => {
          const forceQuote =
            rowIdx > 0 &&
            ((isShutterstock && colIdx >= 1 && colIdx <= 3) ||
              (platform === 'vecteezy' && colIdx >= 1 && colIdx <= 3) ||
              (platform === 'adobe' && (colIdx === 1 || colIdx === 2)) ||
              ((platform === 'freepik' || platform === 'magnific') && (colIdx === 1 || colIdx === 2)) ||
              (platform === 'dreamstime' && (colIdx === 1 || colIdx === 2 || colIdx === 6)));
          return quoteCsvCell(cell, forceQuote, delimiter);
        })
        .join(delimiter)
    )
    .join('\n');
  const shouldIncludeBom = includeBom && platformAllowsBom(platform);
  return shouldIncludeBom ? `\uFEFF${body}` : body;
}

export function getCsvFilename(platform: PlatformId): string {
  const date = new Date().toISOString().slice(0, 10);
  const slug = platform === 'adobe' ? 'adobe-stock' : platform;
  return `roy-metadata-${slug}-${date}.csv`;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Copies text to clipboard using the Clipboard API with a hidden-textarea
 * fallback for restricted iframe or offline file:// contexts.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
