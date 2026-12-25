export type StockAssetType = 'photo' | 'vector' | 'video';

export const BANNED_SPAM_KEYWORDS = new Set<string>([
  // Resolution & technical junk
  '4k',
  '2k',
  '3k',
  '5k',
  '6k',
  '8k',
  '12k',
  '16k',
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
  'best quality',
  'studio quality',
  'cinematic quality',
  'high detail',
  'very detailed',
  'super detailed',
  'extremely detailed',
  'intricate detail',
  'hq',
  'fps',
  '60fps',
  '30fps',
  '24fps',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '2160p',
  '4320p',
  'hdr',
  'raw',
  'raw file',
  'raw image',
  'dpi',
  '300dpi',
  'cmyk',
  'rgb',
  'srgb',
  'alpha channel',
  'prores',
  'h264',
  'h265',
  'hevc',
  'codec',
  'bitrate',
  // File extensions & format clutter
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'avif',
  'heic',
  'heif',
  'jfif',
  'ico',
  'tiff',
  'tif',
  'bmp',
  'psd',
  'cdr',
  'fla',
  'aep',
  'mogrt',
  'prproj',
  'indd',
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
  'instant download',
  'download now',
  'digital file',
  'digital asset',
  // Commercial / agency / licensing spam
  'free',
  'freebie',
  'royalty free',
  'royalty-free',
  'royaltyfree',
  'copyright',
  'copyright free',
  'no copyright',
  'creative commons',
  'cc0',
  'public domain',
  'no attribution',
  'commercial use',
  'editorial use',
  'license',
  'licensed',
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
  'artstation',
  'behance',
  'dribbble',
  'deviantart',
  'flickr',
  'reddit',
  'linkedin',
  'twitter',
  'whatsapp',
  'telegram',
  'snapchat',
  'discord',
  'pinterest',
  'instagram',
  'youtube',
  'tiktok',
  'facebook',
  // AI / tool / software / render-engine / camera brand spam
  'ai generated',
  'ai-generated',
  'ai art',
  'ai artwork',
  'ai image',
  'ai photo',
  'ai video',
  'ai illustration',
  'generative ai',
  'text to image',
  'text to video',
  'prompt',
  'midjourney',
  'dalle',
  'dall-e',
  'stable diffusion',
  'sdxl',
  'flux',
  'firefly',
  'imagen',
  'gemini',
  'openai',
  'chatgpt',
  'anthropic',
  'claude',
  'sora',
  'veo',
  'runway',
  'kling',
  'luma',
  'pika',
  'hailuo',
  'leonardo ai',
  'grok',
  'copilot',
  'photoshop',
  'illustrator',
  'lightroom',
  'indesign',
  'after effects',
  'premiere pro',
  'capcut',
  'davinci',
  'blender',
  'cinema 4d',
  'octane',
  'octane render',
  'unreal',
  'unreal engine',
  'ray tracing',
  'redshift',
  'vray',
  'maya',
  'zbrush',
  'coreldraw',
  'figma',
  'sketch',
  'canon',
  'nikon',
  'sony',
  'fujifilm',
  'panasonic',
  'leica',
  'gopro',
  'iphone',
  'ipad',
  'macbook',
  'samsung',
  'google',
  'microsoft',
  'amazon',
  'netflix',
  'disney',
  'marvel',
  'nike',
  'adidas',
  'gucci',
  'prada',
  'chanel',
  'louis vuitton',
  'rolex',
  'tesla',
  'mercedes',
  'bmw',
  'audi',
  'ferrari',
  'lamborghini',
  'porsche',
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
  'best seller',
  'bestseller',
  'top rated',
  'must have',
  'buy now',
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
  'incredible',
  'superb',
  'fabulous',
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
  'promo',
  'discount',
  'cheap',
  'premium',
  'exclusive',
  'pro',
  'ultra',
  'mega',
  'super',
  'ultra realistic',
  'hyperrealistic',
  'hyper realistic',
  'photoreal',
  'masterpiece',
  'award winning',
  'realistic photo',
  'real photo',
  'natural photo',
  'no background',
  'transparent background',
  'mockup',
  'wallpaper',
  'wallpapers',
  'screensaver',
  'desktop background',
  'phone wallpaper',
  'zoom background',
  'untitled',
  'final',
  'copy',
  'img',
  'dsc',
  'item',
  'stuff',
  'thing',
  'things',
  'pretty',
  'very',
  'just',
  'more',
  'most',
  'some',
  'any',
  'all',
  'etc',
  'yes',
  'no',
  'ok',
  'okay',
  'really',
  'actually',
  'totally',
]);

// Format words that contradict the declared asset medium (unless explicitly in title)
const PHOTO_CONFLICT_KEYWORDS = new Set([
  'vector',
  'vector art',
  'vector graphic',
  'vector illustration',
  'vectors',
  'vectorized',
  'vector icon',
  'vector logo',
  'vector badge',
  'vector pattern',
  'clipart',
  'clip art',
  'flat vector',
  'flat icon',
  'flat design',
  'line icon',
  'icon set',
  'silhouette vector',
  'cartoon vector',
  'editable vector',
  'scalable vector',
  'scalable',
  'eps vector',
  'svg',
  'eps',
  'eps10',
  'ai file',
]);

const VECTOR_CONFLICT_KEYWORDS = new Set([
  'photo',
  'photograph',
  'photography',
  'photographic',
  'photorealistic',
  'raw photo',
  'raw image',
  'film photo',
  'macro photo',
  'dslr',
  'slr',
  'camera',
  'camera shot',
  'candid photo',
  'snapshot',
  'selfie',
  'lens',
  'aperture',
  'shutter',
  'bokeh',
  'bokeh photo',
  'depth of field',
  'shallow depth',
  'film grain',
  'real photo',
  'real life photo',
]);

const VIDEO_CONFLICT_KEYWORDS = new Set([
  'vector',
  'vector art',
  'vector graphic',
  'vector illustration',
  'vectors',
  'flat vector',
  'editable vector',
  'scalable vector',
  'icon set',
  'clipart',
  'clip art',
  'photograph',
  'photography',
  'still',
  'still image',
  'still photo',
  'dslr',
  'print',
  'printable',
  'print ready',
  'poster',
  'poster print',
  'flyer',
  'brochure',
  'eps',
  'svg',
  'jpg',
  'png',
  'psd',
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
]);

const IRREGULAR_SINGULARS: Record<string, string> = {
  leaves: 'leaf',
  shelves: 'shelf',
  knives: 'knife',
  wolves: 'wolf',
  calves: 'calf',
  loaves: 'loaf',
  scarves: 'scarf',
  wives: 'wife',
  women: 'woman',
  men: 'man',
  children: 'child',
  teeth: 'tooth',
  feet: 'foot',
  mice: 'mouse',
  geese: 'goose',
  tomatoes: 'tomato',
  potatoes: 'potato',
  mangoes: 'mango',
  heroes: 'hero',
  echoes: 'echo',
  berries: 'berry',
  cherries: 'cherry',
  strawberries: 'strawberry',
  blueberries: 'blueberry',
};

const TITLE_ACRONYMS = new Set([
  'AI',
  '2D',
  '3D',
  'VR',
  'AR',
  'XR',
  'UI',
  'UX',
  'EV',
  'LED',
  'LCD',
  'USB',
  'CEO',
  'CFO',
  'CTO',
  'USA',
  'UK',
  'EU',
  'UN',
  'GPS',
  'QR',
  'DNA',
  'ESG',
  'ROI',
  'GDP',
  'KPI',
  'HR',
  'IT',
  'PR',
  'SEO',
  'B2B',
  'B2C',
  'DIY',
  'FAQ',
  'ATM',
  'HVAC',
  'MRI',
  'CT',
  'PCR',
  'WIFI',
  '5G',
  '4G',
  'VIP',
]);

const BANNED_PHRASE_TOKENS = new Set([
  '4k',
  '2k',
  '3k',
  '5k',
  '6k',
  '8k',
  '12k',
  '16k',
  'hd',
  'uhd',
  'fhd',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '2160p',
  '4320p',
  'fps',
  '24fps',
  '30fps',
  '60fps',
  'dpi',
  '300dpi',
  'cmyk',
  'srgb',
  'prores',
  'h264',
  'h265',
  'hevc',
  'codec',
  'bitrate',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'tiff',
  'tif',
  'avif',
  'heic',
  'eps',
  'eps10',
  'svg',
  'pdf',
  'psd',
  'mp4',
  'mov',
  'avi',
  'mkv',
  'webm',
  'wmv',
  'freebie',
  'download',
  'watermark',
  'royalty',
  'royaltyfree',
  'copyright',
  'shutterstock',
  'adobestock',
  'getty',
  'istock',
  'istockphoto',
  'alamy',
  'pond5',
  'envato',
  'canva',
  'unsplash',
  'pexels',
  'pixabay',
  'freepik',
  'vecteezy',
  'dreamstime',
  'depositphotos',
  '123rf',
  'instagram',
  'facebook',
  'youtube',
  'tiktok',
  'pinterest',
  'twitter',
  'linkedin',
  'reddit',
  'whatsapp',
  'telegram',
  'artstation',
  'behance',
  'dribbble',
  'openai',
  'chatgpt',
  'midjourney',
  'dalle',
  'firefly',
  'imagen',
  'gemini',
  'sora',
  'veo',
  'runway',
  'kling',
  'sdxl',
  'photoshop',
  'illustrator',
  'lightroom',
  'indesign',
  'blender',
  'figma',
  'canon',
  'nikon',
  'sony',
  'fujifilm',
  'gopro',
  'iphone',
  'ipad',
  'macbook',
  'samsung',
  'nike',
  'adidas',
  'gucci',
  'prada',
  'chanel',
  'rolex',
  'tesla',
  'starbucks',
  'mcdonalds',
  'disney',
  'marvel',
  'netflix',
  'amazon',
  'google',
  'microsoft',
  'prompt',
  'bestseller',
  'viral',
  'promo',
  'discount',
  'cheap',
  'octane',
  'unreal',
  'hyperrealistic',
  'photoreal',
  'masterpiece',
  'wallpaper',
  'wallpapers',
  'screensaver',
  'untitled',
  'mockup',
]);

const ALLOWED_SHORT_ALPHANUM = new Set([
  '2d',
  '3d',
  '4g',
  '5g',
  'a4',
  'b2b',
  'b2c',
  'h2o',
  'co2',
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
  'but',
  'nor',
  'yet',
  'so',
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
  'its',
  'their',
  'his',
  'her',
  'our',
  'your',
  'such',
  'very',
  'too',
  'about',
  'through',
  'during',
  'between',
  'without',
  'around',
  'against',
  'across',
  'behind',
  'toward',
  'towards',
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

  // First strip standalone inline spam tokens so legitimate subject words after them (e.g. "Sunset beach, 4K, palm trees") survive
  title = title
    .replace(
      /\b(?:4k|2k|3k|5k|6k|8k|12k|16k|hd|uhd|fhd|1080p|2160p|720p|full\s*hd|ultra\s*hd|royalty[\s\-]*free|free\s*download|instant\s*download|no\s*copyright|no\s*watermark|watermark|creative\s*commons|high\s*quality|best\s*quality|high\s*resolution|high\s*detail|ultra\s*realistic|hyper\s*realistic|hyperrealistic|octane\s*render|unreal\s*engine|masterpiece|award\s*winning|ai[\s\-]*generated|made\s*with\s*ai|shutterstock|adobe\s*stock|freepik|vecteezy|getty\s*images|istock|dreamstime|depositphotos|midjourney|stable\s*diffusion|dall[\s\-]*e|eps\s*10|eps10|300\s*dpi)\b/gi,
      ' '
    )
    .replace(
      /\bstock\s+(?:photo|photography|image|video|footage|vector|illustration)\b/gi,
      ' '
    )
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s*[-|/:]+\s*[-|/:]+/g, ' ')
    .replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Then strip trailing tool/render attribution chunks anchored cleanly to end of title
  title = title
    .replace(
      /\s*(?:[,|\-:]\s*|\s+)(?:created\s*with|rendered\s*in|made\s*with|digital\s*art)\b.*$/i,
      ''
    )
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalize ALL-CAPS titles to clean sentence case while keeping real acronyms uppercase
  const lettersOnly = title.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length >= 6) {
    const upperCount = (lettersOnly.match(/[A-Z]/g) || []).length;
    const wordCount = title.split(/\s+/).filter(Boolean).length;
    if (upperCount === lettersOnly.length || (wordCount >= 3 && upperCount / lettersOnly.length > 0.85)) {
      title = title
        .split(' ')
        .map((w, idx) => {
          const bare = w.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
          if (TITLE_ACRONYMS.has(bare)) {
            return w.toUpperCase();
          }
          const lower = w.toLowerCase();
          if (idx === 0) {
            return lower.replace(/[a-z]/, (c) => c.toUpperCase());
          }
          return lower;
        })
        .join(' ');
    }
  }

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
    while (parts.length > 2 && TRAILING_STOP_WORDS.has(parts[parts.length - 1].toLowerCase().replace(/[^a-z]/g, ''))) {
      parts.pop();
    }
    title = parts.join(' ').replace(/[\s.,;:\-]+$/, '').trim();
  }

  // Remove any remaining trailing sentence punctuation and stray separators
  title = title
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/[\s.,;:\-]+$/, '')
    .trim();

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
  if (IRREGULAR_SINGULARS[kw]) return IRREGULAR_SINGULARS[kw];
  if (kw.length <= 4 || PLURAL_SAFE_EXCEPTIONS.has(kw)) return kw;
  if (kw.endsWith('ies') && kw.length > 5) return kw.slice(0, -3) + 'y';
  if (kw.endsWith('es') && /(s|x|z|ch|sh)es$/.test(kw) && kw.length > 5) return kw.slice(0, -2);
  if (kw.endsWith('s') && !kw.endsWith('ss')) return kw.slice(0, -1);
  return kw;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
  // Reject pure numbers
  if (/^\d+$/.test(kw)) return false;
  // Reject technical/export alphanumeric garbage tokens (e.g., a1, 12px, v2, 16x9, dsc004)
  if (
    !ALLOWED_SHORT_ALPHANUM.has(kw) &&
    /^(?:\d+px|\d+x\d+|\d+dpi|\d+fps|\d+p|\d+k|\d+mbps|\d+bit|v\d+|dsc\d+|img\d+|vid\d+|pxl\d+|mov\d+|mvi\d+|[a-z]\d{1,3})$/.test(
      kw
    )
  ) {
    return false;
  }
  // Reject bloated phrases (> 3 words)
  if (kw.split(' ').length > 3) return false;
  if (BANNED_SPAM_KEYWORDS.has(kw) || banned.has(kw)) return false;

  // Reject multi-word user-banned phrases contained inside a longer keyword
  for (const b of banned) {
    if (b.includes(' ') && kw.includes(b)) return false;
  }

  // Block commercial spam phrase combos while preserving genuine buyer terms like "stock market" or "gluten free"
  if (/\bstock\s+(?:photo|photography|image|picture|pic|video|footage|vector|illustration|asset|media|clip|art|icon|graphic|background|template|design|file)\b/.test(kw)) {
    return false;
  }
  if (/\bfree\s+(?:download|vector|icon|image|photo|video|stock|template|font|clipart|graphic|background|file)\b/.test(kw)) {
    return false;
  }
  if (/\badobe\s+(?:stock|photoshop|illustrator|firefly|premiere|after|express|creative|pdf)\b/.test(kw)) {
    return false;
  }
  if (/\b(?:quality|resolution|detail)\s+(?:photo|image|video|vector|background|render)\b/.test(kw)) {
    return false;
  }
  if (/\b(?:high|best|ultra|super|top|studio|cinematic)\s+(?:quality|resolution|detail|detailed)\b/.test(kw)) {
    return false;
  }
  if (/\b(?:ai|midjourney|chatgpt|dalle|firefly|gemini|sora|veo)\s+(?:generated|art|artwork|image|photo|video|illustration|render|design)\b/.test(kw)) {
    return false;
  }

  // Check if any spam token or user-banned single word appears inside a phrase of ANY length
  const tokens = kw.split(/[\s\-]+/);
  for (const t of tokens) {
    if (BANNED_PHRASE_TOKENS.has(t)) return false;
    if (banned.has(t)) return false;
  }

  // Prevent cross-medium spam unless that exact whole word/phrase genuinely appears in the asset title
  const appearsInTitle =
    titleLower.length > 0 &&
    new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(kw)}(?:$|[^a-z0-9])`).test(titleLower);
  if (!appearsInTitle) {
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
