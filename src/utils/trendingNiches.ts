import { enhanceStockPrompt } from './promptSafety.ts';

export type TrendWindowDays = 30 | 60;
export type TrendAssetFilter = 'all' | 'photo' | 'vector' | 'video';
export type NicheAssetType = 'photo' | 'vector' | 'video';
export type NicheDemandLevel = 'high' | 'rising' | 'steady';
export type NicheCompetitionLevel = 'low' | 'medium' | 'high';

export interface TrendSourceLink {
  url: string;
  title?: string;
}

export interface TrendingNicheItem {
  id: string;
  name: string;
  nameBn: string;
  category: string;
  demandLevel: NicheDemandLevel;
  competitionLevel: NicheCompetitionLevel;
  bestAssetTypes: NicheAssetType[];
  marketSignal: string;
  keywords: string[];
}

export interface NichePromptItem {
  id: string;
  title: string;
  prompt: string;
  assetType: NicheAssetType;
  styleNote: string;
  aspectRatio: string;
}

export function parseTrendWindow(raw: unknown): TrendWindowDays {
  const n = Number(raw);
  if (n === 60) return 60;
  return 30;
}

export function parseTrendAssetFilter(raw: unknown): TrendAssetFilter {
  if (raw === 'photo' || raw === 'vector' || raw === 'video') return raw;
  return 'all';
}

export function parseNicheAssetType(raw: unknown): NicheAssetType {
  if (raw === 'vector' || raw === 'video') return raw;
  return 'photo';
}

/**
 * Extracts a JSON object or array string from a model response that may contain
 * markdown code fences or explanatory prose around the JSON payload.
 */
export function extractJsonBlockFromText(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  // Strip fenced ```json ... ``` blocks first
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }

  const firstObj = trimmed.indexOf('{');
  const firstArr = trimmed.indexOf('[');
  let start = -1;
  let openChar = '';
  let closeChar = '';

  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
    start = firstObj;
    openChar = '{';
    closeChar = '}';
  } else if (firstArr >= 0) {
    start = firstArr;
    openChar = '[';
    closeChar = ']';
  }

  if (start < 0) return trimmed;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return trimmed.slice(start, i + 1);
      }
    }
  }

  const lastClose = trimmed.lastIndexOf(closeChar);
  if (lastClose > start) {
    return trimmed.slice(start, lastClose + 1);
  }
  return trimmed.slice(start);
}

function slugifyId(text: string, fallbackIdx: number): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || `niche-${fallbackIdx + 1}`;
}

function sanitizeAssetTypes(raw: unknown): NicheAssetType[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const valid: NicheAssetType[] = [];
  for (const item of list) {
    const s = String(item || '').trim().toLowerCase();
    if (s.includes('video') || s.includes('footage') || s.includes('motion')) {
      if (!valid.includes('video')) valid.push('video');
    } else if (s.includes('vector') || s.includes('illustrat') || s.includes('icon')) {
      if (!valid.includes('vector')) valid.push('vector');
    } else if (s.includes('photo') || s.includes('image')) {
      if (!valid.includes('photo')) valid.push('photo');
    }
  }
  return valid.length > 0 ? valid : ['photo'];
}

function sanitizeDemand(raw: unknown): NicheDemandLevel {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'rising' || s.includes('rise') || s.includes('grow') || s.includes('fast')) {
    return 'rising';
  }
  if (s === 'steady' || s.includes('stable') || s.includes('medium') || s.includes('evergreen')) {
    return 'steady';
  }
  return 'high';
}

function sanitizeCompetition(raw: unknown): NicheCompetitionLevel {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'low' || s.includes('low')) return 'low';
  if (s === 'high' || s.includes('high') || s.includes('saturated')) return 'high';
  return 'medium';
}

export function sanitizeTrendingNiches(raw: unknown, maxCount = 5): TrendingNicheItem[] {
  const arr = Array.isArray(raw) ? raw : [];
  const seenNames = new Set<string>();
  const out: TrendingNicheItem[] = [];

  for (let i = 0; i < arr.length; i++) {
    const entry = arr[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = String(obj.name || obj.niche || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (name.length < 3) continue;
    const key = name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    const nameBn = String(obj.nameBn || obj.bengaliTitle || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const category = String(obj.category || 'General').replace(/\s+/g, ' ').trim().slice(0, 40) || 'General';
    const marketSignal = String(obj.marketSignal || obj.reason || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);

    const rawKw = Array.isArray(obj.keywords)
      ? obj.keywords
      : typeof obj.keywords === 'string'
        ? obj.keywords.split(',')
        : [];
    const seenKw = new Set<string>();
    const keywords: string[] = [];
    for (const k of rawKw) {
      const cleaned = String(k || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s\-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length < 2 || cleaned.length > 36 || seenKw.has(cleaned)) continue;
      seenKw.add(cleaned);
      keywords.push(cleaned);
      if (keywords.length >= 6) break;
    }

    out.push({
      id: `${slugifyId(name, i)}-${out.length + 1}`,
      name,
      nameBn,
      category,
      demandLevel: sanitizeDemand(obj.demandLevel),
      competitionLevel: sanitizeCompetition(obj.competitionLevel),
      bestAssetTypes: sanitizeAssetTypes(obj.bestAssetTypes),
      marketSignal,
      keywords,
    });
    if (out.length >= maxCount) break;
  }

  return out;
}

const VALID_ASPECT_RATIOS = new Set(['16:9', '9:16', '3:2', '2:3', '4:3', '4:5', '1:1', '21:9']);

export function sanitizeNichePrompts(
  raw: unknown,
  fallbackAssetType: NicheAssetType = 'photo',
  exactMax = 5
): NichePromptItem[] {
  const arr = Array.isArray(raw) ? raw : [];
  const seenPrompts = new Set<string>();
  const out: NichePromptItem[] = [];

  for (let i = 0; i < arr.length; i++) {
    const entry = arr[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawPrompt = String(obj.prompt || '')
      .replace(/\s+/g, ' ')
      .replace(/^["']+|["']+$/g, '')
      .trim();
    if (rawPrompt.length < 20) continue;

    const fingerprint = rawPrompt.toLowerCase().slice(0, 90);
    if (seenPrompts.has(fingerprint)) continue;
    seenPrompts.add(fingerprint);

    const title = String(obj.title || `Concept ${out.length + 1}`)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    const styleNote = String(obj.styleNote || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    const rawAr = String(obj.aspectRatio || '').trim();
    const aspectRatio = VALID_ASPECT_RATIOS.has(rawAr)
      ? rawAr
      : fallbackAssetType === 'video'
        ? '16:9'
        : fallbackAssetType === 'vector'
          ? '1:1'
          : '3:2';
    const rawType = String(obj.assetType || fallbackAssetType).trim().toLowerCase();
    const assetType: NicheAssetType =
      rawType === 'vector' || rawType === 'video' || rawType === 'photo'
        ? rawType
        : fallbackAssetType;

    const prompt = enhanceStockPrompt(rawPrompt, assetType, {
      addQuality: true,
      maxLength: 920,
    });

    out.push({
      id: `p-${out.length + 1}-${slugifyId(title, i).slice(0, 20)}`,
      title,
      prompt,
      assetType,
      styleNote,
      aspectRatio,
    });
    if (out.length >= exactMax) break;
  }

  return out;
}

/**
 * Safely extracts unique grounded HTTP/HTTPS url_citation links from a Gemini Interaction response.
 */
export function extractGroundedSources(interaction: unknown, maxSources = 6): TrendSourceLink[] {
  if (!interaction || typeof interaction !== 'object') return [];
  const steps = (interaction as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return [];

  const seen = new Set<string>();
  const out: TrendSourceLink[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; annotations?: unknown };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: string; title?: string };
        if (a.type !== 'url_citation' || typeof a.url !== 'string') continue;
        const url = a.url.trim();
        if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
        seen.add(url);
        out.push({
          url,
          title: typeof a.title === 'string' && a.title.trim() ? a.title.trim().slice(0, 100) : undefined,
        });
        if (out.length >= maxSources) return out;
      }
    }
  }
  return out;
}

export function getWindowStartDateIso(referenceDateIso: string, windowDays: TrendWindowDays): string {
  const parsed = Date.parse(`${referenceDateIso}T00:00:00Z`);
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  const startMs = baseMs - windowDays * 24 * 60 * 60 * 1000;
  return new Date(startMs).toISOString().slice(0, 10);
}

export function getWindowEndDateIso(referenceDateIso: string, windowDays: TrendWindowDays): string {
  const parsed = Date.parse(`${referenceDateIso}T00:00:00Z`);
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  const endMs = baseMs + windowDays * 24 * 60 * 60 * 1000;
  return new Date(endMs).toISOString().slice(0, 10);
}

export interface UniquePromptDirective {
  slot: number;
  angle: string;
  palette: string;
  lighting: string;
  setting: string;
  useCase: string;
  mediumStyle: string;
  aspectRatio: string;
  focalTreatment: string;
}

const DIVERSITY_ANGLES = [
  'low-angle heroic perspective looking slightly upward',
  'clean overhead top-down flat-lay viewpoint',
  'candid eye-level documentary framing',
  'wide panoramic architectural establishing shot',
  'intimate macro close-up focusing on tactile texture',
  'refined isometric three-quarter elevated view',
  'over-the-shoulder viewer-point-of-view angle',
  'dynamic diagonal composition with leading lines',
  'balanced symmetrical centered frontal shot',
  'framed-through-foreground depth perspective',
  'high-angle bird-eye overview showing spatial layout',
  'side-profile minimal silhouette framing',
  'pull-back environmental wide frame with context',
  'tabletop three-quarter hero angle with subtle reflection',
  'off-center rule-of-thirds editorial framing',
  'gentle tilted vantage creating organic visual rhythm',
];

const DIVERSITY_PALETTES = [
  'warm terracotta, sand beige, and muted olive',
  'deep midnight navy, soft cyan, and crisp white',
  'forest emerald, antique gold, and warm ivory',
  'soft blush, dusty rose, and champagne',
  'charcoal slate, brushed copper, and cream',
  'cobalt blue, warm saffron, and cool gray',
  'sage green, natural oak wood, and linen white',
  'rich burgundy, warm amber, and espresso',
  'pastel lavender, silver mist, and pearl white',
  'burnt sienna, muted teal, and off-white',
  'sunlit lemon, sky blue, and pale concrete',
  'indigo dusk, coral rim accent, and soft stone',
  'nordic ice blue, frosted gray, and pale birch',
  'botanical moss, warm ochre, and raw clay',
  'graphite black, champagne gold, and pearl',
  'mint eucalyptus, soft peach, and alabaster',
];

const DIVERSITY_LIGHTING = [
  'soft morning golden-hour side light',
  'bright diffused overcast studio light',
  'dramatic chiaroscuro rim lighting',
  'dappled sunlit window shadows',
  'cool blue-hour twilight ambiance',
  'crisp high-key commercial daylight',
  'warm ambient evening bokeh glow',
  'soft translucent backlit illumination',
  'balanced architectural daylight with clean soft shadows',
  'refined editorial softbox lighting',
  'warm clean late-afternoon side illumination',
  'calm diffused dawn directional light',
];

const DIVERSITY_SETTINGS = [
  'sunlit minimalist studio desk with matte props',
  'modern glass corporate atrium with clean geometry',
  'cozy Scandinavian interior corner with natural textures',
  'lush outdoor botanical garden terrace',
  'honed travertine marble countertop surface',
  'artisan sunlit workshop workbench',
  'bright airy residential living space',
  'sleek dark matte architectural backdrop',
  'natural woven linen fabric surface',
  'serene coastal stone balcony at calm hour',
  'minimal contemporary gallery wall setting',
  'warm walnut wooden cafe tabletop',
  'open urban rooftop overlooking soft skyline haze',
  'quiet open nature clearing with soft depth',
];

const DIVERSITY_USE_CASES = [
  'generous left-third negative space for website headline',
  'open right-side copy space for landing page hero banner',
  'balanced centered framing tailored for social media ad post',
  'tall vertical framing with clean top breathing room for mobile story',
  'editorial magazine feature visual with authentic atmosphere',
  'uncluttered commercial banner layout for campaign header',
  'executive annual report cover visual aesthetic',
  'clean minimalist product showcase backdrop',
  'subtle visual backdrop suitable for slide deck title screen',
  'gallery-ready minimalist poster framing',
];

const DIVERSITY_VECTOR_STYLES = [
  'Swiss geometric flat vector style with crisp uniform shapes',
  'clean editorial flat vector illustration with smooth solid fills',
  'refined monoline continuous line art vector illustration',
  'clean isometric layered vector graphic with sharp alignment',
  'mid-century modern organic shape vector illustration',
  'crisp layered paper-cut flat vector artwork with clean depth',
  'smooth modern gradient mesh abstract vector graphic',
  'bold minimalist bauhaus poster vector with razor-sharp edges',
];

const DIVERSITY_VIDEO_MOTIONS = [
  'ultra-slow steady forward dolly push-in',
  'gentle horizontal slider drift from left to right',
  'calm locked-off tripod frame with subtle ambient subject motion',
  'smooth aerial pull-back reveal with crisp clean depth',
  'slow graceful orbital arc around the focal point',
  'smooth controlled macro focus pull across sharp textures',
  'serene upward pedestal tilt opening toward copy space',
  'subtle diagonal parallax glide across clean layered depth',
];

const DIVERSITY_PHOTO_FOCALS = [
  'shot on 35mm full-frame lens with tack-sharp commercial clarity and clean tones',
  'shot on 85mm prime lens with crisp subject focus and clean soft background',
  'shot on 50mm full-frame lens with balanced true-to-life perspective and crisp edges',
  'shot on 24mm architectural lens with straight vertical lines and sharp depth',
  'shot on 90mm macro lens capturing crisp clean organic micro-texture',
  'medium-format commercial studio clarity with balanced highlights and crisp detail',
];

const DIVERSITY_FOCAL_TREATMENTS = [
  'single hero subject placed cleanly with intentional breathing room',
  'paired complementary elements arranged asymmetrically for balance',
  'layered foreground-midground-background composition creating depth',
  'minimalist sparse arrangement emphasizing form and negative space',
  'rhythmic repeating visual motif leading the viewer eye smoothly',
  'clean object-focused still-life arrangement with no human faces, brands, logos, or text',
];

function fnv1aHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDistinct<T>(pool: readonly T[], count: number, rand: () => number): T[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const out: T[] = [];
  for (let i = 0; i < count; i++) {
    out.push(copy[i % copy.length]);
  }
  return out;
}

export function buildUniquePromptDirectives(params: {
  seedStr: string;
  assetType: NicheAssetType;
  nonce?: number;
  count?: number;
}): { seed: number; directives: UniquePromptDirective[] } {
  const count = Math.max(1, Math.min(8, Math.round(params.count ?? 5)));
  const noncePart = Math.abs(Math.floor(params.nonce ?? 0)) % 2147483647;
  const seed = (fnv1aHash(params.seedStr || 'default') ^ Math.imul(noncePart + 1, 2654435761)) >>> 0;
  const rand = createMulberry32(seed);

  const angles = pickDistinct(DIVERSITY_ANGLES, count, rand);
  const palettes = pickDistinct(DIVERSITY_PALETTES, count, rand);
  const lightings = pickDistinct(DIVERSITY_LIGHTING, count, rand);
  const settings = pickDistinct(DIVERSITY_SETTINGS, count, rand);
  const useCases = pickDistinct(DIVERSITY_USE_CASES, count, rand);
  const focals = pickDistinct(DIVERSITY_FOCAL_TREATMENTS, count, rand);

  const mediumPool =
    params.assetType === 'vector'
      ? DIVERSITY_VECTOR_STYLES
      : params.assetType === 'video'
        ? DIVERSITY_VIDEO_MOTIONS
        : DIVERSITY_PHOTO_FOCALS;
  const mediumStyles = pickDistinct(mediumPool, count, rand);

  const aspectPool =
    params.assetType === 'video'
      ? ['16:9', '9:16', '1:1', '16:9', '21:9']
      : params.assetType === 'vector'
        ? ['1:1', '16:9', '4:5', '3:2', '9:16']
        : ['3:2', '16:9', '4:5', '1:1', '9:16'];
  const aspectRatios = pickDistinct(aspectPool, count, rand);

  const directives: UniquePromptDirective[] = Array.from({ length: count }, (_, idx) => ({
    slot: idx + 1,
    angle: angles[idx],
    palette: palettes[idx],
    lighting: lightings[idx],
    setting: settings[idx],
    useCase: useCases[idx],
    mediumStyle: mediumStyles[idx],
    aspectRatio: aspectRatios[idx],
    focalTreatment: focals[idx],
  }));

  return { seed, directives };
}
