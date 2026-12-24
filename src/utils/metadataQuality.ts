export type StockAssetType = 'photo' | 'vector' | 'video';

export const BANNED_SPAM_KEYWORDS = new Set<string>([
  // Resolution & technical junk
  '4k',
  '5k',
  '6k',
  '8k',
  'hd',
  'uhd',
  'fhd',
  'full hd',
  '4k video',
  '8k video',
  'hd video',
  'full hd video',
  'ultra hd',
  'high resolution',
  'high res',
  'hi res',
  'high quality',
  'hq',
  'fps',
  '60fps',
  '30fps',
  '24fps',
  '1080p',
  '2160p',
  '720p',
  'hdr',
  'raw',
  'dpi',
  '300dpi',
  'cmyk',
  'rgb',
  // File extensions & format clutter
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'tiff',
  'tif',
  'bmp',
  'psd',
  'eps',
  'eps10',
  'ai file',
  'svg',
  'pdf',
  'mp4',
  'mov',
  'avi',
  'mkv',
  'webm',
  'wmv',
  'file',
  'download',
  'free download',
  'digital file',
  // Commercial / agency / licensing spam
  'free',
  'royalty free',
  'royalty-free',
  'copyright free',
  'no copyright',
  'stock',
  'stock photo',
  'stock image',
  'stock video',
  'stock footage',
  'stock illustration',
  'stock vector',
  'watermark',
  'no watermark',
  'shutterstock',
  'adobe stock',
  'adobestock',
  'getty',
  'getty images',
  'istock',
  'istockphoto',
  'freepik',
  'vecteezy',
  'dreamstime',
  'depositphotos',
  '123rf',
  'alamy',
  'pond5',
  'envato',
  'canva',
  'unsplash',
  'pexels',
  'pixabay',
  'pinterest',
  'instagram',
  'youtube',
  'tiktok',
  'facebook',
  // AI / tool / software / camera brand spam
  'ai generated',
  'ai art',
  'generative ai',
  'midjourney',
  'dalle',
  'dall-e',
  'stable diffusion',
  'firefly',
  'imagen',
  'gemini',
  'chatgpt',
  'sora',
  'veo',
  'runway',
  'photoshop',
  'illustrator',
  'after effects',
  'premiere pro',
  'blender',
  'figma',
  'canon',
  'nikon',
  'sony',
  'fujifilm',
  'panasonic',
  'leica',
  'gopro',
  'iphone',
  'apple',
  'samsung',
  'nike',
  'adidas',
  'gucci',
  'coca cola',
  'pepsi',
  'starbucks',
  'mcdonalds',
  // Meaningless subjective fluff / empty words
  'image',
  'photo',
  'picture',
  'pic',
  'pics',
  'asset',
  'media',
  'clip',
  'video clip',
  'footage',
  'best',
  'nice',
  'good',
  'great',
  'awesome',
  'amazing',
  'stunning',
  'beautiful',
  'gorgeous',
  'wonderful',
  'fantastic',
  'cool',
  'perfect',
  'professional',
  'top',
  'new',
  'trending',
  'popular',
  'viral',
  'sale',
  'buy',
  'cheap',
  'premium',
  'exclusive',
  'pro',
  'ultra',
  'mega',
  'super',
  'mockup',
  'wallpaper',
  'wallpapers',
  'screensaver',
  'desktop background',
  'phone wallpaper',
  'zoom background',
]);

// Format words that contradict the declared asset medium (unless explicitly in title)
const PHOTO_CONFLICT_KEYWORDS = new Set([
  'vector',
  'vector art',
  'vector graphic',
  'vector illustration',
  'vectors',
  'clipart',
  'clip art',
  'flat vector',
  'editable vector',
  'scalable vector',
  'eps vector',
]);

const VECTOR_CONFLICT_KEYWORDS = new Set([
  'photograph',
  'photography',
  'photorealistic',
  'raw photo',
  'dslr',
  'camera shot',
  'candid photo',
  'film grain',
  'bokeh photo',
  'real photo',
  'real life photo',
]);

const VIDEO_CONFLICT_KEYWORDS = new Set([
  'vector',
  'vector art',
  'vector graphic',
  'vectors',
  'clipart',
  'clip art',
  'photograph',
  'photography',
  'still image',
  'still photo',
  'dslr',
  'printable',
  'print ready',
  'poster print',
]);

// Weak generic words that should NOT crowd Top 5 priority slots when stronger subject keywords exist
export const WEAK_TOP5_FILLERS = new Set([
  'background',
  'backdrop',
  'concept',
  'conceptual',
  'design',
  'modern',
  'creative',
  'contemporary',
  'style',
  'stylish',
  'view',
  'shot',
  'angle',
  'element',
  'elements',
  'template',
  'templates',
  'copy space',
  'copyspace',
  'empty space',
  'negative space',
  'space',
  'empty',
  'blank',
  'color',
  'colors',
  'colour',
  'colorful',
  'colourful',
  'bright',
  'light',
  'dark',
  'decoration',
  'decorative',
  'horizontal',
  'vertical',
  'banner',
  'graphic',
  'graphics',
  'art',
  'artwork',
  'digital',
  'abstract',
  'texture',
  'textured',
  'pattern',
  'elegant',
  'simple',
  'minimal',
  'minimalist',
  'closeup',
  'close up',
  'detail',
  'details',
  'macro',
  'wide',
  'isolated',
  'symbol',
  'symbolic',
  'object',
  'objects',
  'scene',
  'visual',
  'illustration',
  'video',
  'motion',
  'loop',
  'animation',
]);

// Singular/plural pairs where simple +s / +es stripping is unsafe
const PLURAL_SAFE_EXCEPTIONS = new Set([
  'news',
  'glass',
  'grass',
  'brass',
  'lens',
  'dress',
  'boss',
  'canvas',
  'cactus',
  'focus',
  'status',
  'series',
  'species',
  'fitness',
  'business',
  'happiness',
  'wellness',
  'darkness',
  'christmas',
  'atlas',
  'campus',
  'chorus',
  'genius',
  'radius',
  'virus',
  'tennis',
  'paris',
  'texas',
  'vegas',
  'lotus',
  'citrus',
  'compass',
  'cypress',
  'express',
  'process',
  'success',
  'address',
  'access',
  'analysis',
  'oasis',
  'basis',
  'axis',
  'cosmos',
  'chaos',
  'class',
  'cross',
  'gloss',
  'moss',
  'pass',
  'press',
  'swiss',
  'across',
  'outdoors',
  'indoors',
  'upstairs',
  'downstairs',
  'graphics',
  'electronics',
  'analytics',
  'logistics',
  'athletics',
  'cosmetics',
  'economics',
  'politics',
  'physics',
  'mathematics',
  'robotics',
  'clothes',
  'stairs',
  'scissors',
  'glasses',
  'sunglasses',
  'headphones',
  'jeans',
  'shorts',
  'pants',
  'flowers',
  'leaves',
  'trees',
]);

const TRAILING_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'and',
  'or',
  'by',
  'from',
  'into',
  'over',
  'under',
  'near',
  'as',
  'is',
  'are',
  'that',
  'this',
]);

/**
 * Returns true if a filename looks like a generic camera/export identifier
 * (IMG_1234.jpg, DSC_0045.JPG, video_01.mp4, UUID, hash, etc.) rather than a subject description.
 */
export function isMeaninglessFilename(filename: string): boolean {
  const base = String(filename || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_\-\s]+/g, ' ')
    .trim();
  if (!base || base.length < 3) return true;
  if (/^whatsapp\s+(image|video|audio|photo)\b/i.test(base)) return true;
  if (
    /^(img|dsc|dscf|dscn|pxl|vid|mov|mvi|clip|video|audio|photo|image|pic|picture|file|asset|export|output|render|untitled|capture|screenshot|screen shot|download|temp|tmp|copy|final|draft|scene|frame|seq|sequence|generated|gen|ai)(\s*(at|am|pm|\d|[a-z]{1,2}\d|[0-9.]+))*$/i.test(
      base
    )
  ) {
    return true;
  }
  if (/^[0-9a-f]{8,}$/i.test(base.replace(/\s+/g, ''))) return true;
  if (/^\d{4}\s*\d{2}\s*\d{2}/.test(base)) return true;
  // Mostly digits/symbols
  const letters = base.replace(/[^a-z]/gi, '');
  if (letters.length < 3) return true;
  return false;
}

/**
 * Cleans a raw microstock title: removes spam suffixes, redundant words,
 * illegal/non-ASCII symbols, trailing dots, and smartly trims at word boundaries.
 */
export function sanitizeStockTitle(raw: string, maxLen: number): string {
  const safeMax = Math.min(200, Math.max(30, Math.round(maxLen) || 75));
  let title = String(raw || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, ' ')
    .replace(/[\u00A0\u2000-\u200B\uFEFF\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/[|#*_~`^]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^["'`.,;:\-\s]+|["'`.,;:\-\s]+$/g, '')
    .trim();

  // Strip trailing commercial/resolution spam chunks
  title = title
    .replace(
      /\s*(?:[,|\-–]\s*|\s+)(?:4k|5k|6k|8k|hd|uhd|fhd|full\s*hd|ultra\s*hd|royalty[\s\-]*free|stock\s*(?:photo|image|video|footage|vector|illustration)|free\s*download|no\s*copyright|high\s*quality|high\s*resolution|300\s*dpi|eps\s*10|ai\s*generated)\b.*$/i,
      ''
    )
    .trim();

  // Strip standalone inline 4K/8K/UHD/royalty-free tokens
  title = title
    .replace(/\b(?:4k|5k|6k|8k|uhd|fhd|full\s*hd|royalty[\s\-]*free|free\s*download|watermark)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Collapse immediate consecutive duplicate words ("red red apple" -> "red apple")
  const words = title.split(' ').filter(Boolean);
  const deduped: string[] = [];
  for (const w of words) {
    const cleanW = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    const prev = deduped.length > 0 ? deduped[deduped.length - 1].toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    if (cleanW && cleanW === prev) continue;
    deduped.push(w);
  }
  title = deduped.join(' ').replace(/[\s.,;:\-]+$/, '').trim();

  if (title.length > safeMax) {
    const sliced = title.slice(0, safeMax);
    const lastSpace = sliced.lastIndexOf(' ');
    title = (lastSpace > safeMax * 0.55 ? sliced.slice(0, lastSpace) : sliced)
      .replace(/[\s.,;:\-]+$/, '')
      .trim();
    // Drop dangling trailing stop words ("Woman walking in the" -> "Woman walking")
    const parts = title.split(' ');
    while (parts.length > 2 && TRAILING_STOP_WORDS.has(parts[parts.length - 1].toLowerCase())) {
      parts.pop();
    }
    title = parts.join(' ').replace(/[\s.,;:\-]+$/, '').trim();
  }

  // Remove any remaining trailing sentence punctuation for clean stock titles
  title = title.replace(/[\s.,;:\-]+$/, '').trim();

  // Ensure natural leading capital letter
  if (title.length > 0 && /^[a-z]/.test(title)) {
    title = title[0].toUpperCase() + title.slice(1);
  }

  return title;
}

/**
 * Cleans description text; falls back to title if empty.
 */
export function sanitizeStockDescription(raw: string, fallbackTitle: string, maxLen = 200): string {
  const cleaned = sanitizeStockTitle(raw || '', maxLen);
  if (cleaned.length >= 20) return cleaned;
  return sanitizeStockTitle(fallbackTitle || '', maxLen);
}

function normalizeKeywordToken(item: unknown): string {
  return String(item ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, '')
    .replace(/\b(jpg|jpeg|png|eps|svg|mp4|mov|webp|gif|psd|http|https|www)\b/g, ' ')
    .replace(/[^a-z0-9\s\-]/g, ' ')
    .replace(/\s*\-\s*/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function singularKey(kw: string): string {
  if (kw.includes(' ')) return kw; // Only fold single-word simple plurals
  if (kw.length <= 4 || PLURAL_SAFE_EXCEPTIONS.has(kw)) return kw;
  if (kw.endsWith('ies') && kw.length > 5) return kw.slice(0, -3) + 'y';
  if (kw.endsWith('es') && /(s|x|z|ch|sh)es$/.test(kw) && kw.length > 5) return kw.slice(0, -2);
  if (kw.endsWith('s') && !kw.endsWith('ss')) return kw.slice(0, -1);
  return kw;
}

function parseRawList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') return raw.split(/[,;\n]+/);
  return [];
}

function isKeywordAllowed(
  kw: string,
  assetType: StockAssetType,
  banned: Set<string>,
  titleLower: string
): boolean {
  if (!kw || kw.length < 2 || kw.length > 38) return false;
  // Reject pure numbers or single-char words inside tiny garbage
  if (/^\d+$/.test(kw)) return false;
  // Reject bloated phrases (> 3 words)
  if (kw.split(' ').length > 3) return false;
  if (BANNED_SPAM_KEYWORDS.has(kw) || banned.has(kw)) return false;
  // Check if any banned single word exactly matches inside a phrase (e.g. "free icon", "4k sunset", "shutterstock photo")
  const tokens = kw.split(/[\s\-]+/);
  for (const t of tokens) {
    if (
      t === '4k' ||
      t === '8k' ||
      t === 'hd' ||
      t === 'uhd' ||
      t === 'fps' ||
      t === 'watermark' ||
      t === 'royalty' ||
      t === 'shutterstock' ||
      t === 'freepik' ||
      t === 'vecteezy' ||
      t === 'midjourney' ||
      t === 'dalle'
    ) {
      return false;
    }
    if (banned.has(t) && tokens.length <= 2) {
      return false;
    }
  }
  // Prevent cross-medium spam unless that word genuinely appears in the asset title
  if (!titleLower.includes(kw)) {
    if (assetType === 'photo' && PHOTO_CONFLICT_KEYWORDS.has(kw)) return false;
    if (assetType === 'vector' && VECTOR_CONFLICT_KEYWORDS.has(kw)) return false;
    if (assetType === 'video' && VIDEO_CONFLICT_KEYWORDS.has(kw)) return false;
  }
  return true;
}

export interface SanitizeKeywordsOptions {
  topKeywords?: unknown;
  keywords?: unknown;
  title?: string;
  assetType: StockAssetType;
  bannedList?: string[];
  targetCount: number;
}

/**
 * Merges dedicated `topKeywords` ahead of `keywords`, removes spam/duplicates/medium conflicts/plural echoes,
 * and ensures generic filler keywords do not crowd positions 0..4 when concrete subject keywords exist.
 */
export function sanitizeAndRankKeywords(opts: SanitizeKeywordsOptions): string[] {
  const cap = Math.min(50, Math.max(5, Math.round(opts.targetCount) || 40));
  const banned = new Set(
    (opts.bannedList ?? []).map((b) => normalizeKeywordToken(b)).filter(Boolean)
  );
  const titleLower = String(opts.title || '').toLowerCase();

  const seenExact = new Set<string>();
  const seenStem = new Set<string>();
  const cleanedTopCandidates: string[] = [];
  const cleanedRestCandidates: string[] = [];

  const pushUnique = (raw: unknown, dest: string[]) => {
    const kw = normalizeKeywordToken(raw);
    if (!isKeywordAllowed(kw, opts.assetType, banned, titleLower)) return;
    if (seenExact.has(kw)) return;
    const stem = singularKey(kw);
    if (seenStem.has(stem)) return;
    seenExact.add(kw);
    seenStem.add(stem);
    dest.push(kw);
  };

  for (const item of parseRawList(opts.topKeywords)) {
    pushUnique(item, cleanedTopCandidates);
    if (cleanedTopCandidates.length >= 5) break;
  }
  for (const item of parseRawList(opts.keywords)) {
    pushUnique(item, cleanedRestCandidates);
  }

  // Combine preserving model-ranked top keywords first
  const merged = [...cleanedTopCandidates, ...cleanedRestCandidates];

  // Ensure Top 5 slots prioritize concrete subject-matching keywords over weak generic fillers
  // (e.g. move "background", "concept", "modern", "colorful" behind concrete terms if available)
  const isStrongForTop5 = (kw: string): boolean => !WEAK_TOP5_FILLERS.has(kw);
  const top5: string[] = [];
  const deferredWeak: string[] = [];
  const tail: string[] = [];

  // Prefer strong candidates from merged list to fill Top 5 first
  for (const kw of merged) {
    if (top5.length < 5 && isStrongForTop5(kw)) {
      top5.push(kw);
    } else if (top5.length < 5) {
      deferredWeak.push(kw);
    } else {
      tail.push(kw);
    }
  }

  // If fewer than 5 strong terms existed (e.g. minimal abstract wallpaper), backfill Top 5 from deferred weak terms
  while (top5.length < 5 && deferredWeak.length > 0) {
    top5.push(deferredWeak.shift()!);
  }

  // Place remaining deferred weak terms immediately after Top 5 (preserving relevance order)
  const ordered = [...top5, ...deferredWeak, ...tail];
  return ordered.slice(0, cap);
}
