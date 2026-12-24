export type TrackerSearchMode = 'auto' | 'creator' | 'asset' | 'url' | 'keyword';
export type TrackerSortBy = 'most_downloaded' | 'most_recent' | 'popularity' | 'relevance';
export type TrackerContentType = 'all' | 'photo' | 'vector' | 'illustration' | 'video' | 'template';
export type TrackerAiFilter = 'all' | 'exclude' | 'only';

export interface ParsedAdobeQuery {
  kind: 'creator' | 'asset' | 'url' | 'keyword';
  creatorId?: string;
  assetId?: string;
  url?: string;
  keyword?: string;
  displayLabel: string;
}

export interface LiveAdobeAsset {
  id: string;
  title: string;
  thumbnailUrl: string;
  detailsUrl: string;
  downloads: number | null;
  views: number | null;
  creatorId: string;
  creatorName: string;
  contentType: string;
  isAi: boolean | null;
  creationDate: string;
  keywords: string[];
  premium: string;
}

/**
 * Parses user input such as "creator:213371976", a contributor URL,
 * an Adobe Stock asset ID ("2259125823"), an asset URL, or a keyword.
 */
export function parseAdobeTrackerQuery(
  rawInput: string,
  mode: TrackerSearchMode = 'auto'
): ParsedAdobeQuery | null {
  const input = rawInput.trim();
  if (!input) return null;

  const creatorPrefix = input.match(/^creator\s*:\s*(\d{4,15})$/i);
  if (creatorPrefix) {
    return {
      kind: 'creator',
      creatorId: creatorPrefix[1],
      displayLabel: `creator:${creatorPrefix[1]}`,
    };
  }

  const contributorUrl = input.match(/stock\.adobe\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?contributor\/(\d{4,15})/i);
  if (contributorUrl) {
    return {
      kind: 'creator',
      creatorId: contributorUrl[1],
      displayLabel: `creator:${contributorUrl[1]}`,
    };
  }

  if (mode === 'creator') {
    const digits = input.replace(/[^\d]/g, '');
    if (digits.length >= 4 && digits.length <= 15) {
      return {
        kind: 'creator',
        creatorId: digits,
        displayLabel: `creator:${digits}`,
      };
    }
    return null;
  }

  if (/^https?:\/\/(?:[a-z0-9-]+\.)?stock\.adobe\.com\//i.test(input)) {
    const assetInUrl = input.match(/\/(?:images|video|vectors|illustrations|templates)\/(?:[^/]+\/)?(\d{6,14})(?:[/?#]|$)/i);
    if (assetInUrl && mode !== 'url') {
      return {
        kind: 'asset',
        assetId: assetInUrl[1],
        url: input,
        displayLabel: assetInUrl[1],
      };
    }
    return {
      kind: 'url',
      url: input,
      displayLabel: input.replace(/^https?:\/\/(?:www\.)?/i, '').slice(0, 48),
    };
  }

  if (mode === 'asset' || (mode === 'auto' && /^\d{6,14}$/.test(input))) {
    const digits = input.replace(/[^\d]/g, '');
    if (digits.length >= 6 && digits.length <= 14) {
      return {
        kind: 'asset',
        assetId: digits,
        url: `https://stock.adobe.com/images/id/${digits}`,
        displayLabel: digits,
      };
    }
    return null;
  }

  if (mode === 'url') {
    return null;
  }

  return {
    kind: 'keyword',
    keyword: input,
    displayLabel: input,
  };
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toKeywordsArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object' && 'name' in item) {
          return String((item as { name?: unknown }).name ?? '').trim();
        }
        return '';
      })
      .filter(Boolean)
      .slice(0, 60);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 60);
  }
  return [];
}

/**
 * Normalizes records returned by Apify Adobe Stock scrapers (apimy, clearpath, hyperbach, etc.)
 * into a single consistent LiveAdobeAsset shape.
 */
export function normalizeApifyAdobeAsset(raw: Record<string, unknown>, fallbackCreatorId = ''): LiveAdobeAsset {
  const idRaw = raw.id ?? raw.assetId ?? raw.asset_id ?? raw.mediaId ?? raw.media_id ?? '';
  const id = String(idRaw).trim();

  const title = String(raw.title ?? raw.name ?? raw.description ?? (id ? `Adobe Asset #${id}` : 'Untitled Asset')).trim();

  const thumbnailUrl = String(
    raw.thumbnailUrl ??
      raw.thumbnail_url ??
      raw.thumbnail_500_url ??
      raw.thumbnail_1000_url ??
      raw.thumbnail ??
      raw.previewUrl ??
      raw.preview_url ??
      raw.imageUrl ??
      ''
  ).trim();

  const detailsUrlRaw = String(
    raw.detailsUrl ?? raw.details_url ?? raw.url ?? raw.link ?? raw.assetUrl ?? ''
  ).trim();
  const detailsUrl =
    detailsUrlRaw || (id ? `https://stock.adobe.com/images/id/${encodeURIComponent(id)}` : 'https://stock.adobe.com');

  const downloads = toFiniteNumberOrNull(
    raw.downloads ?? raw.nbDownloads ?? raw.nb_downloads ?? raw.downloadCount ?? raw.download_count
  );
  const views = toFiniteNumberOrNull(
    raw.views ?? raw.nbViews ?? raw.nb_views ?? raw.viewCount ?? raw.view_count
  );

  const creatorId = String(
    raw.creatorId ?? raw.creator_id ?? raw.authorId ?? fallbackCreatorId ?? ''
  ).trim();
  const creatorName = String(
    raw.creatorName ?? raw.creator_name ?? raw.authorName ?? raw.author ?? raw.contributor ?? ''
  ).trim();

  const contentTypeRaw = String(
    raw.contentType ?? raw.content_type ?? raw.mediaType ?? raw.media_type ?? raw.assetType ?? raw.type ?? 'Image'
  ).trim();

  let isAi: boolean | null = null;
  if (typeof raw.isGenerativeAI === 'boolean') isAi = raw.isGenerativeAI;
  else if (typeof raw.isGenerativeAi === 'boolean') isAi = raw.isGenerativeAi;
  else if (typeof raw.is_gentech === 'boolean') isAi = raw.is_gentech;
  else if (typeof raw.isAI === 'boolean') isAi = raw.isAI;
  else if (typeof raw.aiGenerated === 'boolean') isAi = raw.aiGenerated;

  const rawDateCandidate =
    raw.createdAt ??
    raw.creation_date ??
    raw.creationDate ??
    raw.uploadDate ??
    raw.upload_date ??
    raw.publishedAt ??
    raw.publishDate ??
    raw.date_created ??
    raw.date ??
    '';
  let creationDate = '';
  if (typeof rawDateCandidate === 'number' && Number.isFinite(rawDateCandidate) && rawDateCandidate > 0) {
    const ms = rawDateCandidate < 1e12 ? rawDateCandidate * 1000 : rawDateCandidate;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) creationDate = d.toISOString().slice(0, 10);
  } else {
    const dateStr = String(rawDateCandidate ?? '').trim();
    if (dateStr) {
      const parsedMs = Date.parse(dateStr);
      if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
        creationDate = dateStr.slice(0, 10);
      } else if (!Number.isNaN(parsedMs)) {
        creationDate = new Date(parsedMs).toISOString().slice(0, 10);
      }
    }
  }

  const keywords = toKeywordsArray(raw.keywords ?? raw.tags ?? raw.keywordList);
  const premium = String(raw.premiumLevel ?? raw.premium ?? raw.license ?? '').trim();

  return {
    id,
    title,
    thumbnailUrl,
    detailsUrl,
    downloads,
    views,
    creatorId,
    creatorName,
    contentType: contentTypeRaw,
    isAi,
    creationDate,
    keywords,
    premium,
  };
}

export function formatUploadAge(dateStr: string, nowMs = Date.now()): string {
  const clean = String(dateStr ?? '').trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const targetMs = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : Date.parse(clean);
  if (Number.isNaN(targetMs)) return '';

  const nowDate = new Date(nowMs);
  const todayUtc = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const targetDate = new Date(targetMs);
  const targetUtc = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate()
  );

  const diffDays = Math.floor((todayUtc - targetUtc) / 86_400_000);
  if (diffDays <= 0) return 'আজকে';
  if (diffDays === 1) return '1 দিন আগে';
  if (diffDays < 30) return `${diffDays} দিন আগে`;
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months} মাস আগে (${diffDays} দিন)`;
  }
  const years = Math.floor(diffDays / 365);
  const remMonths = Math.floor((diffDays % 365) / 30);
  return remMonths > 0 ? `${years} বছর ${remMonths} মাস আগে` : `${years} বছর আগে`;
}

export function getAdobeImageFilename(
  asset: Pick<LiveAdobeAsset, 'id' | 'title'>,
  mimeType = 'image/jpeg'
): string {
  const safeId = String(asset.id || 'asset').replace(/[^a-zA-Z0-9_-]/g, '') || 'asset';
  const ext =
    mimeType.includes('png')
      ? 'png'
      : mimeType.includes('webp')
        ? 'webp'
        : mimeType.includes('gif')
          ? 'gif'
          : 'jpg';
  return `adobe-stock-${safeId}.${ext}`;
}

export function sortLiveAdobeAssets(
  assets: LiveAdobeAsset[],
  sortBy: TrackerSortBy
): LiveAdobeAsset[] {
  const copy = [...assets];
  if (sortBy === 'most_downloaded') {
    copy.sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1));
  } else if (sortBy === 'most_recent') {
    copy.sort((a, b) => (b.creationDate || '').localeCompare(a.creationDate || ''));
  } else if (sortBy === 'popularity') {
    copy.sort((a, b) => (b.views ?? b.downloads ?? -1) - (a.views ?? a.downloads ?? -1));
  }
  return copy;
}

export interface ApifyInputOptions {
  actorId: string;
  parsed: ParsedAdobeQuery;
  sortBy: TrackerSortBy;
  contentType: TrackerContentType;
  aiFilter: TrackerAiFilter;
  limit: number;
}

/**
 * Builds an input payload matching the exact published Apify input schema
 * for apimy~adobe-stock-scraper, clearpath~adobe-stock-scraper, and hyperbach~adobe-stock-scraper.
 */
export function buildApifyActorInput(opts: ApifyInputOptions): Record<string, unknown> {
  const { actorId, parsed, sortBy, contentType, aiFilter } = opts;
  const maxItems = parsed.kind === 'asset' ? 1 : Math.max(1, Math.min(100, Math.floor(opts.limit || 20)));
  const normalizedActor = actorId.toLowerCase().replace('/', '~');

  if (normalizedActor.includes('clearpath')) {
    const sortMap: Record<TrackerSortBy, string> = {
      most_downloaded: 'downloads',
      most_recent: 'newest',
      popularity: 'featured',
      relevance: 'relevance',
    };
    const input: Record<string, unknown> = {
      maxItems,
      sortBy: sortMap[sortBy],
      aiGenerated: aiFilter,
    };
    if (contentType !== 'all') input.contentTypes = [contentType];
    if (parsed.kind === 'creator' && parsed.creatorId) input.creatorIds = [parsed.creatorId];
    else if (parsed.kind === 'asset' && parsed.assetId) input.assetIds = [parsed.assetId];
    else if (parsed.kind === 'url' && parsed.url) input.startUrls = [parsed.url];
    else if (parsed.keyword) input.searchQueries = [parsed.keyword];
    return input;
  }

  if (normalizedActor.includes('hyperbach')) {
    const orderMap: Record<TrackerSortBy, string> = {
      most_downloaded: 'downloads',
      most_recent: 'newest',
      popularity: 'popularity',
      relevance: 'relevance',
    };
    const input: Record<string, unknown> = {
      maxItems,
      order: orderMap[sortBy],
      assetType: contentType,
      aiFilter,
    };
    if (parsed.kind === 'creator' && parsed.creatorId) input.creators = [parsed.creatorId];
    else if (parsed.kind === 'asset' && parsed.assetId) input.assetIds = [parsed.assetId];
    else if (parsed.kind === 'url' && parsed.url) input.startUrls = [parsed.url];
    else if (parsed.keyword) input.queries = [parsed.keyword];
    return input;
  }

  // Default: apimy~adobe-stock-scraper
  const sortMap: Record<TrackerSortBy, string> = {
    most_downloaded: 'downloads',
    most_recent: 'newest',
    popularity: 'popularity',
    relevance: 'relevance',
  };
  const aiMap: Record<TrackerAiFilter, string> = {
    all: 'include',
    exclude: 'exclude',
    only: 'only',
  };
  const input: Record<string, unknown> = {
    maxItems,
    sortBy: sortMap[sortBy],
    contentType,
    aiGenerated: aiMap[aiFilter],
    includeKeywords: true,
  };
  if (parsed.kind === 'creator' && parsed.creatorId) {
    input.creatorIds = [parsed.creatorId];
  } else if ((parsed.kind === 'asset' || parsed.kind === 'url') && parsed.url) {
    input.startUrls = [{ url: parsed.url }];
  } else if (parsed.keyword) {
    input.searchQueries = [parsed.keyword];
  }
  return input;
}

