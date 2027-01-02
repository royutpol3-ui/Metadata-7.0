export type StockPromptAssetType = 'photo' | 'vector' | 'video';

export const COPYRIGHT_SAFE_CLAUSE =
  'No human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text.';

export const STOCK_QUALITY_CLAUSES: Record<StockPromptAssetType, string> = {
  photo:
    'Tack-sharp focus, clean natural lighting, balanced exposure, authentic crisp surface textures, uncluttered background with generous copy space, zero noise, grain, blur, distortion, or AI artifacts.',
  vector:
    'Crisp clean scalable vector paths, smooth flat or subtle gradient fills, sharp uniform edges, balanced negative space on a clean solid background, zero raster artifacts, grain, blur, or banding.',
  video:
    'Ultra-clean stable smooth camera motion, tack-sharp geometry, balanced natural lighting, clean copy space, zero flicker, warping, noise, blur, or visual artifacts.',
};

interface SafetyRequirement {
  pattern: RegExp;
  phrase: string;
}

const COPYRIGHT_REQUIREMENTS: readonly SafetyRequirement[] = [
  {
    pattern: /\b(no|zero|without)\s+(?:human\s+)?faces?\b|\bfaceless\b/i,
    phrase: 'no human faces',
  },
  {
    pattern: /\b(no|zero|without)\s+identifiable\s+people\b|\bno\s+recognizable\s+people\b/i,
    phrase: 'no identifiable people',
  },
  {
    pattern: /\b(no|zero|without)\s+brands?\b|\bunbranded\b/i,
    phrase: 'no brands',
  },
  {
    pattern: /\b(no|zero|without)\s+logos?\b/i,
    phrase: 'no logos',
  },
  {
    pattern: /\b(no|zero|without)\s+trademarks?\b/i,
    phrase: 'no trademarks',
  },
  {
    pattern: /\b(no|zero|without)\s+copyright(?:ed)?(?:\s+(?:characters?|elements?|content|material))?\b/i,
    phrase: 'no copyrighted characters',
  },
  {
    pattern: /\b(no|zero|without)\s+watermarks?\b/i,
    phrase: 'no watermarks',
  },
  {
    pattern: /\b(no|zero|without)\s+(?:readable\s+)?text\b/i,
    phrase: 'no readable text',
  },
];

const QUALITY_MARKERS: Record<StockPromptAssetType, RegExp> = {
  photo: /\btack[- ]sharp\b.*\b(zero|no)\s+(?:noise|grain|blur|artifacts?)\b/i,
  vector: /\bscalable\s+vector\s+paths?\b.*\b(zero|no)\s+(?:raster|artifacts?|blur|grain)\b/i,
  video: /\b(ultra[- ]clean|stable\s+smooth)\b.*\b(zero|no)\s+(?:flicker|warping|artifacts?|noise)\b/i,
};

function cleanBasePrompt(raw: string): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

function stripTrailingPunctuation(text: string): string {
  return text.replace(/[\s,.;:!?]+$/g, '').trim();
}

function trimPromptAtBoundary(text: string, maxLen: number): string {
  const cleaned = stripTrailingPunctuation(text);
  if (cleaned.length <= maxLen) return cleaned;
  if (maxLen <= 0) return '';
  const slice = cleaned.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const bounded = lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  return stripTrailingPunctuation(bounded);
}

function getMissingCopyrightPhrases(prompt: string): string[] {
  return COPYRIGHT_REQUIREMENTS.filter((req) => !req.pattern.test(prompt)).map(
    (req) => req.phrase
  );
}

export function hasFullCopyrightSafety(prompt: string): boolean {
  return getMissingCopyrightPhrases(prompt).length === 0;
}

export function ensureCopyrightSafePrompt(prompt: string, maxLength = 1200): string {
  const base = cleanBasePrompt(prompt);
  if (!base) return '';

  const missing = getMissingCopyrightPhrases(base);
  if (missing.length === 0) {
    return base.length <= maxLength ? base : `${trimPromptAtBoundary(base, maxLength - 1)}.`;
  }

  const formattedClause =
    missing.length === COPYRIGHT_REQUIREMENTS.length
      ? COPYRIGHT_SAFE_CLAUSE
      : `${missing[0].charAt(0).toUpperCase()}${missing[0].slice(1)}${
          missing.length > 1 ? `, ${missing.slice(1).join(', ')}` : ''
        }.`;

  const separator = '. ';
  const budgetForBody = maxLength - separator.length - formattedClause.length;
  if (budgetForBody <= 10) {
    return formattedClause.slice(0, maxLength);
  }

  const trimmedBody = trimPromptAtBoundary(base, budgetForBody);
  if (!trimmedBody) return formattedClause.slice(0, maxLength);
  return `${trimmedBody}${separator}${formattedClause}`;
}

export function enhanceStockPrompt(
  prompt: string,
  assetType: StockPromptAssetType = 'photo',
  options?: { addQuality?: boolean; maxLength?: number }
): string {
  const base = cleanBasePrompt(prompt);
  if (!base) return '';

  const maxLength = Math.max(180, options?.maxLength ?? 920);
  const addQuality = options?.addQuality !== false;
  const qualityClause = STOCK_QUALITY_CLAUSES[assetType] || STOCK_QUALITY_CLAUSES.photo;
  const needsQuality = addQuality && !QUALITY_MARKERS[assetType].test(base);

  const missing = getMissingCopyrightPhrases(base);
  const safetyClause =
    missing.length === 0
      ? ''
      : missing.length === COPYRIGHT_REQUIREMENTS.length
        ? COPYRIGHT_SAFE_CLAUSE
        : `${missing[0].charAt(0).toUpperCase()}${missing[0].slice(1)}${
            missing.length > 1 ? `, ${missing.slice(1).join(', ')}` : ''
          }.`;

  const suffixParts = [needsQuality ? qualityClause : '', safetyClause].filter(Boolean);
  if (suffixParts.length === 0) {
    return base.length <= maxLength ? base : `${trimPromptAtBoundary(base, maxLength - 1)}.`;
  }

  const suffix = suffixParts.join(' ');
  const separator = '. ';
  const budgetForBody = maxLength - separator.length - suffix.length;
  if (budgetForBody <= 20) {
    return ensureCopyrightSafePrompt(base, maxLength);
  }

  const trimmedBody = trimPromptAtBoundary(base, budgetForBody);
  if (!trimmedBody) return ensureCopyrightSafePrompt(base, maxLength);
  return `${trimmedBody}${separator}${suffix}`;
}
