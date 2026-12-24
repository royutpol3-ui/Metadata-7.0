export type TrendWindowDays = 30 | 60 | 180;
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
  if (n === 180) return 180;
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

export function sanitizeTrendingNiches(raw: unknown, maxCount = 12): TrendingNicheItem[] {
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
    const prompt = String(obj.prompt || '')
      .replace(/\s+/g, ' ')
      .replace(/^["']+|["']+$/g, '')
      .trim()
      .slice(0, 750);
    if (prompt.length < 20) continue;

    const fingerprint = prompt.toLowerCase().slice(0, 90);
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
