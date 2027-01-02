import { PLATFORM_PRESETS } from '../data/presets';
import type { PlatformId } from '../types/metadata';
import type { EpsInspectionResult } from './epsInspector';
import type { PixelQualityReport } from './imageQualityCheck';
import { BANNED_SPAM_KEYWORDS } from './metadataQuality';

export type CheckerAssetType = 'photo_ai' | 'vector_pack' | 'video';
export type RiskSeverity = 'high' | 'medium' | 'low';
export type RiskTier = 'safe' | 'review' | 'high';

export const RISK_PROMPT_THRESHOLD = 50;

export interface VectorChecklistState {
  pathsExpanded: boolean;
  noRasterElements: boolean;
  cleanCopySpace: boolean;
  eps10Compatible: boolean;
}

export interface RejectionIssue {
  id: string;
  category:
    | 'technical'
    | 'hygiene'
    | 'title'
    | 'keywords'
    | 'ip_trademark'
    | 'ai_disclosure'
    | 'vector'
    | 'ai_vision';
  severity: RiskSeverity;
  title: string;
  detail: string;
  fix: string;
  points: number;
}

export type SimilarContentLikelihood = 'low' | 'medium' | 'high';

export interface SimilarContentRisk {
  likelihood: SimilarContentLikelihood;
  percent: number;
  reason: string;
  tip: string;
}

export interface AiVisionScanResult {
  checkedAt: string;
  summary: string;
  verdict?: 'pass' | 'borderline' | 'likely_reject';
  artifactRisk: 'none' | 'low' | 'medium' | 'high';
  artifactsFound: string[];
  visibleBrandsOrCharacters: string[];
  textQualityIssues: string[];
  releaseRisks?: string[];
  metadataMismatch: string[];
  suggestedFixes: string[];
  scoreAdjustment: number;
  alternativePrompt?: string;
  similarContentRisk?: SimilarContentRisk;
}

export interface RejectionCheckEntry {
  id: string;
  filename: string;
  file?: File | null;
  previewUrl?: string | null;
  width: number;
  height: number;
  durationSec?: number;
  fileSizeBytes: number;
  format: string;
  mimeType: string;
  title: string;
  keywords: string;
  platform: PlatformId;
  assetType: CheckerAssetType;
  containsGenerativeAI: boolean;
  aiDisclosedConfirmed: boolean;
  vectorChecklist: VectorChecklistState;
  epsInspection?: EpsInspectionResult | null;
  pixelQuality?: PixelQualityReport | null;
  dHash?: string;
  checked?: boolean;
  aiVisionStatus?: 'verified' | 'failed' | 'skipped';
  metadataProvided?: boolean;
  issues: RejectionIssue[];
  riskScore: number;
  riskTier: RiskTier;
  megapixels: number;
  aspectRatioLabel: string;
  aiScan?: AiVisionScanResult | null;
  aiScanning?: boolean;
  aiScanError?: string | null;
}

export interface PlatformCheckRule {
  platform: PlatformId;
  label: string;
  minMegapixels: number;
  maxFileSizeMb: number;
  titleMinWords: number;
  titleMaxChars: number;
  minKeywords: number;
  maxKeywords: number;
  allowsGenerativeAi: boolean;
  aiDisclosureLabel: string;
}

export const PLATFORM_CHECK_RULES: Record<PlatformId, PlatformCheckRule> = {
  adobe: {
    platform: 'adobe',
    label: PLATFORM_PRESETS.adobe.name,
    minMegapixels: 4,
    maxFileSizeMb: 45,
    titleMinWords: 5,
    titleMaxChars: PLATFORM_PRESETS.adobe.titleMaxLength,
    minKeywords: PLATFORM_PRESETS.adobe.minKeywords,
    maxKeywords: PLATFORM_PRESETS.adobe.maxKeywords,
    allowsGenerativeAi: true,
    aiDisclosureLabel: 'Enable "Created using generative AI tools" checkbox in Adobe Stock portal.',
  },
  shutterstock: {
    platform: 'shutterstock',
    label: PLATFORM_PRESETS.shutterstock.name,
    minMegapixels: 4,
    maxFileSizeMb: 50,
    titleMinWords: 5,
    titleMaxChars: PLATFORM_PRESETS.shutterstock.titleMaxLength,
    minKeywords: PLATFORM_PRESETS.shutterstock.minKeywords,
    maxKeywords: PLATFORM_PRESETS.shutterstock.maxKeywords,
    allowsGenerativeAi: false,
    aiDisclosureLabel:
      'Shutterstock rejects third-party Generative AI uploads. Only submit original photos/vectors or use Adobe Stock / Freepik instead.',
  },
  freepik: {
    platform: 'freepik',
    label: PLATFORM_PRESETS.freepik.name,
    minMegapixels: 4,
    maxFileSizeMb: 80,
    titleMinWords: 5,
    titleMaxChars: PLATFORM_PRESETS.freepik.titleMaxLength,
    minKeywords: PLATFORM_PRESETS.freepik.minKeywords,
    maxKeywords: PLATFORM_PRESETS.freepik.maxKeywords,
    allowsGenerativeAi: true,
    aiDisclosureLabel: 'Mark asset as "Created with AI" and include prompt details in Freepik Contributor.',
  },
  magnific: {
    platform: 'magnific',
    label: PLATFORM_PRESETS.magnific.name,
    minMegapixels: 1,
    maxFileSizeMb: 80,
    titleMinWords: 5,
    titleMaxChars: Math.min(200, PLATFORM_PRESETS.magnific.titleMaxLength || 200),
    minKeywords: PLATFORM_PRESETS.magnific.minKeywords,
    maxKeywords: PLATFORM_PRESETS.magnific.maxKeywords,
    allowsGenerativeAi: true,
    aiDisclosureLabel: 'Select the AI generator model accurately in Magnific / submission form.',
  },
  vecteezy: {
    platform: 'vecteezy',
    label: PLATFORM_PRESETS.vecteezy.name,
    minMegapixels: 4,
    maxFileSizeMb: 50,
    titleMinWords: 5,
    titleMaxChars: PLATFORM_PRESETS.vecteezy.titleMaxLength,
    minKeywords: PLATFORM_PRESETS.vecteezy.minKeywords,
    maxKeywords: PLATFORM_PRESETS.vecteezy.maxKeywords,
    allowsGenerativeAi: true,
    aiDisclosureLabel: 'Check the "AI-Generated" license flag in Vecteezy Contributor Manager.',
  },
  dreamstime: {
    platform: 'dreamstime',
    label: PLATFORM_PRESETS.dreamstime.name,
    minMegapixels: 3,
    maxFileSizeMb: 50,
    titleMinWords: 5,
    titleMaxChars: PLATFORM_PRESETS.dreamstime.titleMaxLength,
    minKeywords: PLATFORM_PRESETS.dreamstime.minKeywords,
    maxKeywords: PLATFORM_PRESETS.dreamstime.maxKeywords,
    allowsGenerativeAi: true,
    aiDisclosureLabel: 'Disclose AI generation accurately in Dreamstime submission metadata.',
  },
};

export const DEFAULT_VECTOR_CHECKLIST: VectorChecklistState = {
  pathsExpanded: false,
  noRasterElements: false,
  cleanCopySpace: false,
  eps10Compatible: false,
};

export const VECTOR_CHECKLIST_ITEMS: Array<{
  key: keyof VectorChecklistState;
  label: string;
  hint: string;
}> = [
  {
    key: 'pathsExpanded',
    label: 'All paths & strokes expanded (Illustrator)',
    hint: 'Use Object → Expand Appearance / Expand so line widths scale cleanly in every editor.',
  },
  {
    key: 'noRasterElements',
    label: 'Zero embedded raster elements / effects',
    hint: 'Remove raster drop shadows, Gaussian blurs, placed JPG/PNG links, and unexpanded mesh gradients.',
  },
  {
    key: 'cleanCopySpace',
    label: 'Clean copy space & consistent grid alignment',
    hint: 'Keep even margins for 10×3 (e.g. 7500×2500 px) and 10×4 (e.g. 5000×3000 px) icon packs with aligned baselines.',
  },
  {
    key: 'eps10Compatible',
    label: 'Proper EPS 10 compatibility saved',
    hint: 'Export Illustrator EPS Version 10 with matching preview JPG/PNG, no open/stray paths, and unlocked layers.',
  },
];

export const TRADEMARK_IP_BLACKLIST: ReadonlyArray<{ term: string; note?: string }> = [
  { term: 'apple', note: 'Only safe if describing the literal fruit with no tech logo or device; remove if referring to Apple Inc.' },
  { term: 'iphone' },
  { term: 'ipad' },
  { term: 'macbook' },
  { term: 'airpods' },
  { term: 'imac' },
  { term: 'ios' },
  { term: 'apple watch' },
  { term: 'nike' },
  { term: 'air jordan' },
  { term: 'adidas' },
  { term: 'puma' },
  { term: 'reebok' },
  { term: 'under armour' },
  { term: 'new balance' },
  { term: 'disney' },
  { term: 'pixar' },
  { term: 'mickey mouse' },
  { term: 'minnie mouse' },
  { term: 'marvel' },
  { term: 'avengers' },
  { term: 'iron man' },
  { term: 'spider-man' },
  { term: 'spiderman' },
  { term: 'batman' },
  { term: 'superman' },
  { term: 'dc comics' },
  { term: 'star wars' },
  { term: 'harry potter' },
  { term: 'pokemon' },
  { term: 'pikachu' },
  { term: 'barbie' },
  { term: 'lego' },
  { term: 'coca-cola' },
  { term: 'coca cola' },
  { term: 'pepsi' },
  { term: 'starbucks' },
  { term: 'mcdonalds' },
  { term: "mcdonald's" },
  { term: 'burger king' },
  { term: 'kfc' },
  { term: 'red bull' },
  { term: 'gucci' },
  { term: 'prada' },
  { term: 'chanel' },
  { term: 'louis vuitton' },
  { term: 'dior' },
  { term: 'versace' },
  { term: 'balenciaga' },
  { term: 'hermes' },
  { term: 'supreme' },
  { term: 'rolex' },
  { term: 'cartier' },
  { term: 'ferrari' },
  { term: 'lamborghini' },
  { term: 'porsche' },
  { term: 'bmw' },
  { term: 'mercedes' },
  { term: 'mercedes-benz' },
  { term: 'audi' },
  { term: 'tesla' },
  { term: 'bugatti' },
  { term: 'toyota' },
  { term: 'honda' },
  { term: 'ford' },
  { term: 'google' },
  { term: 'microsoft' },
  { term: 'windows' },
  { term: 'amazon' },
  { term: 'meta' },
  { term: 'facebook' },
  { term: 'instagram' },
  { term: 'youtube' },
  { term: 'tiktok' },
  { term: 'snapchat' },
  { term: 'whatsapp' },
  { term: 'twitter' },
  { term: 'netflix' },
  { term: 'spotify' },
  { term: 'samsung' },
  { term: 'sony' },
  { term: 'playstation' },
  { term: 'xbox' },
  { term: 'nintendo' },
  { term: 'canon' },
  { term: 'nikon' },
  { term: 'leica' },
  { term: 'gopro' },
  { term: 'fujifilm' },
  { term: 'adobe' },
  { term: 'photoshop' },
  { term: 'illustrator' },
  { term: 'figma' },
  { term: 'canva' },
  { term: 'midjourney' },
  { term: 'openai' },
  { term: 'chatgpt' },
  { term: 'dall-e' },
  { term: 'stable diffusion' },
];

const EXTRA_GENERIC_SPAM_WORDS = new Set<string>([
  'best',
  'nice',
  'cool',
  'amazing',
  'awesome',
  'beautiful',
  'great',
  'good',
  'very',
  'ultra',
  'super',
  'hyper',
  'masterpiece',
  'trending',
  'viral',
  'popular',
  'top',
  'number one',
  'cheap',
  'buy',
  'sale',
  'click here',
  'untitled',
  'new image',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchBlacklistTerms(text: string): Array<{ term: string; note?: string }> {
  const lower = text.toLowerCase();
  const hits: Array<{ term: string; note?: string }> = [];
  for (const entry of TRADEMARK_IP_BLACKLIST) {
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegex(entry.term)}(?![a-z0-9])`, 'i');
    if (pattern.test(lower)) {
      hits.push(entry);
    }
  }
  return hits;
}

export function splitCheckerKeywords(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

export function calculateMegapixels(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 0;
  return Math.round(((width * height) / 1_000_000) * 100) / 100;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '—';
  const ratio = width / height;
  if (Math.abs(ratio - 3) < 0.06) return '3:1 (10×3 Pack)';
  if (Math.abs(ratio - 2.5) < 0.06) return '5:2 (10×4 Pack)';
  if (Math.abs(ratio - 5 / 3) < 0.04) return '5:3';
  if (Math.abs(ratio - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(ratio - 3 / 2) < 0.04) return '3:2';
  if (Math.abs(ratio - 4 / 3) < 0.04) return '4:3';
  if (Math.abs(ratio - 1) < 0.03) return '1:1';
  if (Math.abs(ratio - 2 / 3) < 0.04) return '2:3';
  if (Math.abs(ratio - 9 / 16) < 0.04) return '9:16';
  const d = gcd(width, height);
  const w = Math.round(width / d);
  const h = Math.round(height / d);
  if (w <= 32 && h <= 32) return `${w}:${h}`;
  return `${ratio.toFixed(2)}:1`;
}

export function isPanoramicIconPackSize(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  const ratio = width / height;
  return ratio >= 1.6 && ratio <= 3.6 && width >= 4000;
}

export function detectTitleStuffing(title: string): { stuffed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const trimmed = title.trim();
  if (!trimmed) return { stuffed: false, reasons };

  const commaCount = (trimmed.match(/,/g) || []).length;
  if (commaCount >= 4) {
    reasons.push(`Contains ${commaCount} commas (looks like a keyword list instead of a sentence).`);
  }

  const words = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'from', 'into', 'over', 'near'].includes(w));

  if (words.length >= 6) {
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
    const repeated = Array.from(counts.entries()).filter(([, c]) => c >= 3);
    if (repeated.length > 0) {
      reasons.push(`Repeated words: ${repeated.map(([w, c]) => `"${w}" (${c}×)`).join(', ')}.`);
    }
    const uniqueRatio = counts.size / words.length;
    if (uniqueRatio < 0.62) {
      reasons.push(`Low word diversity (${Math.round(uniqueRatio * 100)}% unique words).`);
    }
  }

  return { stuffed: reasons.length > 0, reasons };
}

export function getRiskTier(score: number): RiskTier {
  if (score <= 25) return 'safe';
  if (score <= 60) return 'review';
  return 'high';
}

export function getRiskTierLabel(tier: RiskTier): string {
  if (tier === 'safe') return 'Safe to Submit';
  if (tier === 'review') return 'Review Needed';
  return 'High Rejection Risk';
}

export function evaluateRejectionEntry(
  input: Omit<
    RejectionCheckEntry,
    'issues' | 'riskScore' | 'riskTier' | 'megapixels' | 'aspectRatioLabel'
  >
): RejectionCheckEntry {
  const rule = PLATFORM_CHECK_RULES[input.platform] ?? PLATFORM_CHECK_RULES.adobe;
  const issues: RejectionIssue[] = [];
  const megapixels = calculateMegapixels(input.width, input.height);
  const aspectRatioLabel = formatAspectRatioLabel(input.width, input.height);

  // 1. File Hygiene & Format Check
  const ext = (input.filename.split('.').pop() || '').toLowerCase();
  const mimeLower = (input.mimeType || '').toLowerCase();
  const isEpsFile = ext === 'eps' || Boolean(input.epsInspection);
  const isVideoFile = input.assetType === 'video' || ['mp4', 'mov', 'webm', 'avi', 'mkv'].includes(ext) || mimeLower.startsWith('video/');
  const isImageSupported =
    ['jpg', 'jpeg', 'png'].includes(ext) || ['image/jpeg', 'image/png'].includes(mimeLower);

  if (input.file && !isEpsFile && !isVideoFile && !isImageSupported) {
    issues.push({
      id: 'hygiene-format',
      category: 'hygiene',
      severity: 'high',
      title: 'Unsupported preview format',
      detail: `File "${input.filename}" uses format "${ext || input.mimeType || 'unknown'}". Use JPG, JPEG, PNG, EPS, MP4, or MOV.`,
      fix: 'Export a clean sRGB JPG/PNG, Illustrator 10 EPS, or H.264 MP4/MOV before uploading.',
      points: 28,
    });
  }

  // Video container check
  if (isVideoFile && ['webm', 'avi', 'mkv'].includes(ext)) {
    issues.push({
      id: 'video-format-unsupported',
      category: 'hygiene',
      severity: 'high',
      title: `Unsupported stock video format (.${ext.toUpperCase()})`,
      detail: `${rule.label} requires MP4 (H.264) or MOV (ProRes/H.264) video uploads and rejects .${ext}.`,
      fix: 'Re-encode your video as H.264 MP4 (30fps or 60fps, high bitrate) before submitting.',
      points: 50,
    });
  }

  // File size check tailored per asset type
  if (input.fileSizeBytes > 0 && !isEpsFile) {
    const fileSizeMb = input.fileSizeBytes / (1024 * 1024);
    const maxMb = isVideoFile ? 3900 : rule.maxFileSizeMb;
    if (fileSizeMb > maxMb) {
      issues.push({
        id: 'hygiene-size-high',
        category: 'hygiene',
        severity: 'high',
        title: 'File size exceeds platform limit',
        detail: `File size is ${fileSizeMb.toFixed(1)} MB, exceeding ${rule.label}'s safe limit of ${maxMb} MB.`,
        fix: isVideoFile
          ? 'Compress cleanly to high-bitrate H.264 MP4 under 3.9 GB.'
          : `Re-save as high-quality JPG (sRGB, 88–92% quality) to bring size under ${maxMb} MB without artifacts.`,
        points: 25,
      });
    } else if (!isVideoFile && fileSizeMb > maxMb * 0.85) {
      issues.push({
        id: 'hygiene-size-warn',
        category: 'hygiene',
        severity: 'low',
        title: 'File size approaching platform cap',
        detail: `File size is ${fileSizeMb.toFixed(1)} MB (limit: ${maxMb} MB).`,
        fix: 'Keep JPG compression balanced so uploads remain fast and reliable.',
        points: 5,
      });
    }
  }

  if (/(…|\.\.\.|^IMG_\d+|^DSC_?\d+|^Screenshot)/i.test(input.filename)) {
    issues.push({
      id: 'hygiene-filename',
      category: 'hygiene',
      severity: 'low',
      title: 'Generic or truncated filename',
      detail: `Filename "${input.filename}" looks auto-generated or truncated.`,
      fix: 'Rename the file using descriptive English words and underscores (e.g. minimalist_coffee_cup_studio.jpg).',
      points: 5,
    });
  }

  // 2A. Real EPS Binary/ASCII Inspection (NO fake penalties!)
  if (input.epsInspection) {
    for (const epsErr of input.epsInspection.issues) {
      issues.push({
        id: epsErr.id,
        category: 'vector',
        severity: epsErr.severity,
        title: epsErr.title,
        detail: epsErr.detail,
        fix: epsErr.fix,
        points: epsErr.points,
      });
    }
  }

  // 2B. Video Technical Check
  if (isVideoFile) {
    if (input.width > 0 && input.height > 0) {
      if (Math.max(input.width, input.height) < 1280 || Math.min(input.width, input.height) < 720) {
        issues.push({
          id: 'video-low-res',
          category: 'technical',
          severity: 'high',
          title: 'Video resolution below 720p minimum',
          detail: `Video is ${input.width}×${input.height} px. Stock agencies require at least 1280×720 HD (1080p or 4K recommended).`,
          fix: 'Re-export at 1920×1080 (Full HD) or 3840×2160 (4K UHD) for smooth acceptance.',
          points: 45,
        });
      } else if (Math.max(input.width, input.height) < 1920) {
        issues.push({
          id: 'video-hd-note',
          category: 'technical',
          severity: 'low',
          title: 'Video is 720p HD (1080p/4K sells better)',
          detail: `Video is ${input.width}×${input.height} px.`,
          fix: 'Export at 1080p or 4K UHD when possible for higher commercial acceptance and sales.',
          points: 8,
        });
      }
      const vRatio = input.width / input.height;
      if (vRatio > 2.4 || vRatio < 0.45) {
        issues.push({
          id: 'tech-aspect-ratio',
          category: 'technical',
          severity: 'medium',
          title: 'Unusual video aspect ratio',
          detail: `Video ratio is ${aspectRatioLabel} (${input.width}×${input.height} px).`,
          fix: 'Use standard 16:9 horizontal, 9:16 vertical, or 1:1 square framing.',
          points: 14,
        });
      }
    } else if (input.file) {
      issues.push({
        id: 'video-no-dims',
        category: 'technical',
        severity: 'medium',
        title: 'Could not read video stream metadata',
        detail: 'Browser could not decode this video file header.',
        fix: 'Verify the video uses standard H.264 MP4 or MOV encoding and is not corrupted.',
        points: 20,
      });
    }

    if (typeof input.durationSec === 'number' && input.durationSec > 0) {
      if (input.durationSec < 5) {
        issues.push({
          id: 'video-too-short',
          category: 'technical',
          severity: 'high',
          title: `Video too short (${input.durationSec.toFixed(1)}s)`,
          detail: 'Adobe Stock and Shutterstock reject stock clips shorter than 5 seconds.',
          fix: 'Extend or loop the clip cleanly to 8–15 seconds (minimum 5 seconds).',
          points: 45,
        });
      } else if (input.durationSec > 60) {
        issues.push({
          id: 'video-too-long',
          category: 'technical',
          severity: 'high',
          title: `Video exceeds 60s stock limit (${input.durationSec.toFixed(1)}s)`,
          detail: 'Most stock agencies reject clips longer than 60 seconds.',
          fix: 'Trim the clip down to 5–60 seconds (sweet spot is 8–20 seconds).',
          points: 40,
        });
      }
    }
  } else if (!isEpsFile) {
    // 2C. Image Technical Check (JPG/JPEG/PNG)
    if (input.width > 0 && input.height > 0) {
      if (megapixels < rule.minMegapixels) {
        issues.push({
          id: 'tech-low-mp',
          category: 'technical',
          severity: 'high',
          title: 'Below minimum resolution (MP)',
          detail: `${input.width}×${input.height} px equals ${megapixels.toFixed(2)} MP, below ${rule.label}'s minimum of ${rule.minMegapixels} MP.`,
          fix:
            input.assetType === 'vector_pack'
              ? `Re-export the vector preview at higher pixel dimensions (e.g. 5000×3000 px = 15 MP or 7500×2500 px = 18.75 MP).`
              : `Upscale cleanly to at least ${rule.minMegapixels} MP (e.g. 2400×1800 px or higher) using Upscayl or native export.`,
          points: 52,
        });
      }

      const ratio = input.width / input.height;
      const isVectorPackBanner = input.assetType === 'vector_pack' && ratio >= 1.5 && ratio <= 3.6;
      if (!isVectorPackBanner && (ratio > 3.2 || ratio < 1 / 3.2)) {
        issues.push({
          id: 'tech-aspect-ratio',
          category: 'technical',
          severity: 'medium',
          title: 'Unusual extreme aspect ratio',
          detail: `Aspect ratio is ${aspectRatioLabel} (${input.width}×${input.height} px), which may trigger framing rejection or limit buyer usability.`,
          fix:
            input.assetType === 'vector_pack'
              ? 'Standardize icon packs to 10×3 (7500×2500 px, 3:1) or 10×4 (5000×3000 px, 5:3).'
              : 'Crop to a standard stock ratio such as 16:9, 3:2, 4:3, 1:1, or 2:3.',
          points: 18,
        });
      }
    } else if (input.file) {
      issues.push({
        id: 'tech-no-dims',
        category: 'technical',
        severity: 'medium',
        title: 'Could not read image dimensions',
        detail: 'Unable to determine pixel width and height from this file.',
        fix: 'Verify the file is not corrupted and is a valid JPG or PNG image.',
        points: 15,
      });
    }
  }

  // 3 & 4. Title & Keyword Audit
  // IMPORTANT: Avoid false-positive scores when a user drops a file ONLY to inspect the file itself
  // before supplying Title/Keywords. Metadata checks activate once Title OR Keywords is provided.
  const trimmedTitle = input.title.trim();
  const rawKeywords = splitCheckerKeywords(input.keywords);
  const metadataProvided = trimmedTitle.length > 0 || rawKeywords.length > 0;

  if (metadataProvided) {
    const titleWords = trimmedTitle ? trimmedTitle.split(/\s+/).filter(Boolean) : [];
    if (!trimmedTitle) {
      issues.push({
        id: 'title-missing',
        category: 'title',
        severity: 'medium',
        title: 'Title is missing',
        detail: `${rule.label} requires a descriptive English title/description when submitting metadata.`,
        fix: 'Write a clear 7–15 word natural sentence describing the subject, setting, and mood.',
        points: 18,
      });
    } else {
      if (titleWords.length < rule.titleMinWords) {
        issues.push({
          id: 'title-short',
          category: 'title',
          severity: 'medium',
          title: 'Title is too short',
          detail: `Title has only ${titleWords.length} word${titleWords.length === 1 ? '' : 's'} (recommended minimum: ${rule.titleMinWords} words).`,
          fix: 'Expand the title with who/what is shown, key visual details, setting, and commercial context.',
          points: 14,
        });
      }
      if (trimmedTitle.length > 200) {
        issues.push({
          id: 'title-too-long-hard',
          category: 'title',
          severity: 'high',
          title: 'Title exceeds 200 characters',
          detail: `Title is ${trimmedTitle.length} characters long (hard limit: 200 characters).`,
          fix: 'Trim redundant adjectives and keep the title concise under 150–200 characters.',
          points: 22,
        });
      } else if (trimmedTitle.length > rule.titleMaxChars) {
        issues.push({
          id: 'title-too-long-platform',
          category: 'title',
          severity: 'medium',
          title: `Title exceeds ${rule.label} limit (${rule.titleMaxChars} chars)`,
          detail: `Title is ${trimmedTitle.length} characters long.`,
          fix: `Shorten the title to ${rule.titleMaxChars} characters or fewer for ${rule.label}.`,
          points: 16,
        });
      }

      const stuffing = detectTitleStuffing(trimmedTitle);
      if (stuffing.stuffed) {
        issues.push({
          id: 'title-stuffing',
          category: 'title',
          severity: 'medium',
          title: 'Possible title keyword stuffing',
          detail: stuffing.reasons.join(' '),
          fix: 'Rewrite as a single natural descriptive sentence without comma-separated keyword lists or repeated words.',
          points: 15,
        });
      }
    }

    const seenKw = new Map<string, number>();
    const duplicateList: string[] = [];
    const spamList: string[] = [];

    for (const kw of rawKeywords) {
      const norm = kw.toLowerCase().replace(/\s+/g, ' ').trim();
      const prev = seenKw.get(norm) || 0;
      if (prev === 1) duplicateList.push(kw);
      seenKw.set(norm, prev + 1);

      if (BANNED_SPAM_KEYWORDS.has(norm) || EXTRA_GENERIC_SPAM_WORDS.has(norm)) {
        if (!spamList.some((s) => s.toLowerCase() === norm)) {
          spamList.push(kw);
        }
      }
    }

    const uniqueCount = seenKw.size;

    if (rawKeywords.length === 0) {
      issues.push({
        id: 'kw-missing',
        category: 'keywords',
        severity: 'medium',
        title: 'No keywords provided',
        detail: `${rule.label} expects ${rule.minKeywords}–${rule.maxKeywords} relevant comma-separated keywords.`,
        fix: 'Add 25–45 specific visual, conceptual, and style keywords sorted by importance.',
        points: 16,
      });
    } else {
      if (uniqueCount < rule.minKeywords) {
        issues.push({
          id: 'kw-too-few',
          category: 'keywords',
          severity: 'medium',
          title: 'Too few keywords',
          detail: `Only ${uniqueCount} unique keyword${uniqueCount === 1 ? '' : 's'} found (${rule.label} minimum: ${rule.minKeywords}).`,
          fix: `Add at least ${Math.max(rule.minKeywords, 20) - uniqueCount} more accurate, descriptive keywords.`,
          points: 16,
        });
      }
      if (rawKeywords.length > rule.maxKeywords) {
        issues.push({
          id: 'kw-excessive',
          category: 'keywords',
          severity: 'high',
          title: `Excessive keywords (${rawKeywords.length}/${rule.maxKeywords})`,
          detail: `${rule.label} rejects or truncates metadata beyond ${rule.maxKeywords} keywords.`,
          fix: `Remove the ${rawKeywords.length - rule.maxKeywords} weakest keywords and keep the top ${rule.maxKeywords} terms.`,
          points: 20,
        });
      }
      if (duplicateList.length > 0) {
        issues.push({
          id: 'kw-duplicates',
          category: 'keywords',
          severity: 'medium',
          title: `Duplicate keywords found (${duplicateList.length})`,
          detail: `Repeated terms: ${duplicateList.slice(0, 8).join(', ')}${duplicateList.length > 8 ? '…' : ''}.`,
          fix: 'Deduplicate keywords to avoid wasting slots and triggering spam filters.',
          points: Math.min(18, 6 + duplicateList.length * 3),
        });
      }
      if (spamList.length > 0) {
        issues.push({
          id: 'kw-spam',
          category: 'keywords',
          severity: 'medium',
          title: `Generic / banned spam keywords (${spamList.length})`,
          detail: `Flagged terms: ${spamList.slice(0, 10).join(', ')}${spamList.length > 10 ? '…' : ''}.`,
          fix: 'Remove resolution junk (4k, 8k, hd), format tags (jpg, png), software names, and vague filler words.',
          points: Math.min(20, 6 + spamList.length * 3),
        });
      }
    }
  }

  // 5. Trademark / Brand / IP Blacklist Check
  const titleIpHits = trimmedTitle ? matchBlacklistTerms(trimmedTitle) : [];
  const kwIpHits = input.keywords ? matchBlacklistTerms(input.keywords) : [];
  const allIpTerms = new Map<string, { places: Set<string>; note?: string }>();
  for (const h of titleIpHits) {
    const cur = allIpTerms.get(h.term) || { places: new Set(), note: h.note };
    cur.places.add('Title');
    allIpTerms.set(h.term, cur);
  }
  for (const h of kwIpHits) {
    const cur = allIpTerms.get(h.term) || { places: new Set(), note: h.note };
    cur.places.add('Keywords');
    allIpTerms.set(h.term, cur);
  }

  if (allIpTerms.size > 0) {
    const itemsDesc = Array.from(allIpTerms.entries())
      .map(([term, meta]) => `"${term}" (${Array.from(meta.places).join(' + ')})${meta.note ? ` — ${meta.note}` : ''}`)
      .join('; ');
    const onlyAppleFruitAmbiguous = allIpTerms.size === 1 && allIpTerms.has('apple');
    issues.push({
      id: 'ip-trademark',
      category: 'ip_trademark',
      severity: onlyAppleFruitAmbiguous ? 'medium' : 'high',
      title: `Trademark / Brand / IP risk (${allIpTerms.size} term${allIpTerms.size === 1 ? '' : 's'})`,
      detail: `Detected restricted terms: ${itemsDesc}.`,
      fix: onlyAppleFruitAmbiguous
        ? 'Confirm the image shows the literal fruit with no tech logo or device; otherwise remove "apple".'
        : 'Remove all brand, product, trademark, and copyrighted character names from Title and Keywords (or mark Editorial only where allowed).',
      points: onlyAppleFruitAmbiguous ? 18 : Math.min(48, 32 + (allIpTerms.size - 1) * 8),
    });
  }

  // 6. Generative AI Disclosure Check
  if (input.containsGenerativeAI) {
    if (!rule.allowsGenerativeAi) {
      issues.push({
        id: 'ai-platform-disallowed',
        category: 'ai_disclosure',
        severity: 'high',
        title: `${rule.label} restricts Generative AI submissions`,
        detail: rule.aiDisclosureLabel,
        fix: 'Switch target platform to Adobe Stock, Freepik, or Vecteezy, or upload only non-AI original artwork to Shutterstock.',
        points: 65,
      });
    } else if (!input.aiDisclosedConfirmed) {
      issues.push({
        id: 'ai-disclosure-missing',
        category: 'ai_disclosure',
        severity: 'high',
        title: 'AI disclosure not confirmed (High Risk)',
        detail: `Asset is marked as Generative AI, but disclosure for ${rule.label} has not been confirmed.`,
        fix: rule.aiDisclosureLabel,
        points: 38,
      });
    }
  }

  // 7. Vector Icon Pack Quick Checklist (ONLY apply penalty points when NO real .eps file was parsed)
  if (input.assetType === 'vector_pack' && !input.epsInspection) {
    const unchecked = VECTOR_CHECKLIST_ITEMS.filter((item) => !input.vectorChecklist[item.key]);
    if (unchecked.length > 0) {
      issues.push({
        id: 'vector-checklist-incomplete',
        category: 'vector',
        severity: unchecked.length >= 3 ? 'medium' : 'low',
        title: `Vector Pack checklist incomplete (${4 - unchecked.length}/4 checked)`,
        detail: `Unchecked: ${unchecked.map((u) => u.label).join('; ')}.`,
        fix: 'Upload the real .eps file for automatic inspection or check off EPS 10, expanded strokes, zero raster effects, and grid alignment.',
        points: unchecked.length * 6,
      });
    }
  }

  // 7B. Client-Side Pixel Quality Check (sharpness/blur, contrast, exposure clipping)
  if (input.pixelQuality && input.pixelQuality.issues.length > 0) {
    for (const pq of input.pixelQuality.issues) {
      issues.push({
        id: pq.id,
        category: 'technical',
        severity: pq.severity,
        title: pq.title,
        detail: pq.detail,
        fix: pq.fix,
        points: pq.points,
      });
    }
  }

  // 8. Real AI Vision Scan findings (strict stock-agency review)
  let aiBonusPoints = 0;
  if (input.aiScan) {
    const scan = input.aiScan;
    aiBonusPoints = Math.max(0, Math.min(95, Math.round(scan.scoreAdjustment || 0)));

    if (scan.visibleBrandsOrCharacters.length > 0) {
      issues.push({
        id: 'ai-vision-ip',
        category: 'ai_vision',
        severity: 'high',
        title: 'Visible logo / brand / trademark / watermark',
        detail: scan.visibleBrandsOrCharacters.join('; '),
        fix: 'Remove logos, brand marks, watermarks, or copyrighted IP cleanly — or regenerate with the new prompt below.',
        points: 0,
      });
    }
    if (scan.artifactsFound.length > 0) {
      issues.push({
        id: 'ai-vision-artifacts',
        category: 'ai_vision',
        severity: scan.artifactRisk === 'high' ? 'high' : 'medium',
        title: 'Visual quality / AI artifact issues detected',
        detail: scan.artifactsFound.join('; '),
        fix: scan.suggestedFixes[0] || 'Inspect at 100% zoom and retouch flaws — or regenerate with the clean prompt below.',
        points: 0,
      });
    }
    if (scan.textQualityIssues.length > 0) {
      issues.push({
        id: 'ai-vision-text',
        category: 'ai_vision',
        severity: 'high',
        title: 'Garbled or unreadable text detected',
        detail: scan.textQualityIssues.join('; '),
        fix: 'Remove distorted AI text or replace it with clean vector typography.',
        points: 0,
      });
    }
    if (scan.releaseRisks && scan.releaseRisks.length > 0) {
      issues.push({
        id: 'ai-vision-release',
        category: 'ai_vision',
        severity: 'medium',
        title: 'Possible Model / Property Release required',
        detail: scan.releaseRisks.join('; '),
        fix: 'Attach signed model/property releases or crop/regenerate without recognizable faces or private landmarks.',
        points: 0,
      });
    }
    if (scan.metadataMismatch.length > 0) {
      issues.push({
        id: 'ai-vision-mismatch',
        category: 'ai_vision',
        severity: 'medium',
        title: 'Title / Keyword mismatch with visible image',
        detail: scan.metadataMismatch.join('; '),
        fix: 'Update Title and Keywords so every term accurately describes what is visibly shown.',
        points: 0,
      });
    }
  }

  const ruleScore = issues.reduce((acc, item) => acc + item.points, 0);
  const riskScore = Math.max(0, Math.min(100, Math.round(ruleScore + aiBonusPoints)));
  const riskTier = getRiskTier(riskScore);

  return {
    ...input,
    metadataProvided,
    megapixels,
    aspectRatioLabel,
    issues,
    riskScore,
    riskTier,
  };
}

export interface ParsedCsvMetadataRow {
  filename: string;
  title: string;
  keywords: string;
  platform?: PlatformId;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseMetadataCsvForChecker(csvText: string): ParsedCsvMetadataRow[] {
  const clean = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semicolons = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  const delimiter = semicolons > commas ? ';' : ',';

  const headers = parseDelimitedLine(headerLine, delimiter).map((h) => h.toLowerCase().trim());
  const findCol = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const fileIdx = findCol(['filename', 'file name', 'file', 'asset', 'name']);
  const titleIdx = findCol(['title', 'description', 'caption']);
  const kwIdx = findCol(['keywords', 'tags', 'keyword']);
  const platformIdx = findCol(['platform', 'site', 'agency']);

  if (fileIdx === -1 && titleIdx === -1 && kwIdx === -1) return [];

  const rows: ParsedCsvMetadataRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i], delimiter);
    const filename = fileIdx >= 0 ? cols[fileIdx] || '' : '';
    const title = titleIdx >= 0 ? cols[titleIdx] || '' : '';
    const keywords = kwIdx >= 0 ? cols[kwIdx] || '' : '';
    const rawPlat = platformIdx >= 0 ? (cols[platformIdx] || '').toLowerCase() : '';

    let platform: PlatformId | undefined;
    if (rawPlat.includes('adobe')) platform = 'adobe';
    else if (rawPlat.includes('shutter')) platform = 'shutterstock';
    else if (rawPlat.includes('freepik')) platform = 'freepik';
    else if (rawPlat.includes('magnific')) platform = 'magnific';
    else if (rawPlat.includes('vecteezy')) platform = 'vecteezy';
    else if (rawPlat.includes('dreamstime')) platform = 'dreamstime';

    if (!filename && !title && !keywords) continue;
    rows.push({ filename, title, keywords, platform });
  }
  return rows;
}

export function normalizeBaseName(filename: string): string {
  return filename.trim().toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, '');
}

function csvCell(value: string | number | boolean): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function sanitizeConceptText(text: string): string {
  let clean = text;
  for (const entry of TRADEMARK_IP_BLACKLIST) {
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegex(entry.term)}(?![a-z0-9])`, 'gi');
    clean = clean.replace(pattern, ' ');
  }
  return clean
    .replace(/[_-]+/g, ' ')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PHOTO_VARIATION_STYLES = [
  'shot from a fresh 45-degree angle with soft natural window daylight, calm neutral palette, and clean uncluttered negative space',
  'framed as a clean overhead flat-lay composition with crisp diffused studio lighting, modern muted tones, and generous copy space',
  'captured at eye-level with shallow depth of field, warm golden-hour rim light, authentic textures, and balanced minimalist framing',
  'composed in a wide editorial perspective with crisp side lighting, harmonious earthy palette, and airy distraction-free background',
];

const VECTOR_VARIATION_STYLES = [
  'using uniform monoline strokes on a clean navy-and-emerald palette isolated on solid pure white background',
  'in a crisp rounded geometric flat style with balanced teal, slate, and warm amber accents on pure white background',
  'rendered as minimal duotone outline icons with consistent stroke caps, generous padding, and even grid spacing on white background',
  'designed as clean modern thin-line glyphs with crisp symmetry, sharp anchor alignment, and cohesive corporate color scheme on white',
];

/**
 * Generates a fresh, unique, rejection-safe regeneration prompt ONLY when riskScore >= 50 (50%–100%).
 * Returns null for lower-risk (0–49%) entries.
 */
export function buildRiskFixPrompt(
  entry: RejectionCheckEntry,
  variationIndex = 0
): { prompt: string; source: 'ai' | 'auto' } | null {
  const aiLikelyReject = entry.aiScan?.verdict === 'likely_reject';
  if (entry.riskScore < RISK_PROMPT_THRESHOLD && !aiLikelyReject) return null;

  // Prefer AI Vision reference-based prompt on variation 0 when available
  const aiAlt = entry.aiScan?.alternativePrompt?.trim();
  if (aiAlt && variationIndex === 0) {
    return { prompt: aiAlt, source: 'ai' };
  }

  const issueIds = new Set(entry.issues.map((i) => i.id));
  const rawBase =
    entry.title.trim() ||
    splitCheckerKeywords(entry.keywords).slice(0, 6).join(', ') ||
    entry.filename.replace(/[_-]+/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, '');

  const cleanedTitle = sanitizeConceptText(rawBase);
  const cleanKeywords = splitCheckerKeywords(entry.keywords)
    .map((kw) => kw.trim())
    .filter((kw) => {
      const norm = kw.toLowerCase().replace(/\s+/g, ' ');
      if (!norm || norm.length < 2) return false;
      if (BANNED_SPAM_KEYWORDS.has(norm) || EXTRA_GENERIC_SPAM_WORDS.has(norm)) return false;
      return !matchBlacklistTerms(norm).length;
    })
    .slice(0, 6);

  const subjectPhrase = cleanedTitle
    ? cleanedTitle
    : cleanKeywords.length > 0
      ? cleanKeywords.join(', ')
      : entry.assetType === 'vector_pack'
        ? 'minimalist business and lifestyle icons'
        : 'clean modern commercial lifestyle scene';

  const variantIdx = Math.abs(Math.floor(variationIndex)) % 4;
  const constraints: string[] = [];

  if (entry.assetType === 'vector_pack') {
    const packRatio =
      entry.width > 0 && entry.height > 0 && Math.abs(entry.width / entry.height - 2.5) < 0.1
        ? '10x4 grid layout (5000x3000 px panoramic ratio)'
        : '10x3 grid layout (7500x2500 px panoramic ratio)';

    constraints.push('pure scalable flat vector geometry with clean expanded strokes');
    constraints.push('zero raster effects, zero drop shadows, zero blur, zero grain, zero textures');
    constraints.push('no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks, no readable text');
    if (issueIds.has('ai-vision-artifacts')) {
      constraints.push('simplified crisp symmetrical shapes free of distortions');
    }
    return {
      prompt: `Create a fresh, original commercial vector icon pack inspired by: ${subjectPhrase}. Arrange neatly in a balanced ${packRatio} ${VECTOR_VARIATION_STYLES[variantIdx]}. Design rules: ${constraints.join(', ')}, ready for clean Adobe Illustrator EPS 10 export.`,
      source: 'auto',
    };
  }

  constraints.push('no human faces, no identifiable people, no brands, no logos, no trademarks, no copyrighted characters, no watermarks');
  if (issueIds.has('ai-vision-text')) {
    constraints.push('strictly no readable text, letters, numbers, or signage anywhere in frame');
  } else {
    constraints.push('no readable text or signage');
  }
  if (issueIds.has('ai-vision-artifacts')) {
    constraints.push('razor-sharp natural focus, accurate clean anatomy and natural hands, zero AI artifacts or warped details');
  } else {
    constraints.push('sharp focus, clean realistic textures, natural proportions, zero distortion');
  }
  if (issueIds.has('tech-low-mp')) {
    constraints.push('clean high-resolution composition suitable for 12MP+ commercial stock export');
  }
  if (issueIds.has('tech-aspect-ratio')) {
    constraints.push('balanced 3:2 or 16:9 commercial aspect ratio framing');
  }
  if (issueIds.has('ai-vision-mismatch') && cleanKeywords.length > 0) {
    constraints.push(`clearly depict ${cleanKeywords.slice(0, 4).join(', ')} visibly in frame`);
  }

  const promptParts = [
    `Create a completely new, unique commercial stock image representing: ${subjectPhrase}`,
    PHOTO_VARIATION_STYLES[variantIdx],
    cleanKeywords.length > 0 ? `Key visual details: ${cleanKeywords.join(', ')}` : '',
    `Strict quality rules: ${constraints.join(', ')}`,
  ].filter(Boolean);

  return { prompt: `${promptParts.join('. ')}.`, source: 'auto' };
}

export function buildRejectionReportCsv(entries: RejectionCheckEntry[]): string {
  const headers = [
    'Filename',
    'Platform',
    'Asset Type',
    'Resolution',
    'Duration (s)',
    'Megapixels',
    'Aspect Ratio',
    'File Size (KB)',
    'EPS Version',
    'Contains Generative AI',
    'AI Disclosure Confirmed',
    'Risk Score (0-100)',
    'Status',
    'Issue Count',
    'Flagged Issues',
    'Actionable Fixes',
    'Fix Prompt (50-100% Risk Only)',
    'AI Visual Scan Summary',
  ];

  const rows = entries.map((e) => {
    const fixPromptObj = buildRiskFixPrompt(e, 0);
    const assetLabel =
      e.assetType === 'vector_pack'
        ? 'EPS / Vector Pack'
        : e.assetType === 'video'
          ? 'Video'
          : 'Photo/AI Image';
    const epsVer = e.epsInspection
      ? e.epsInspection.illustratorVersion !== null
        ? `Illustrator ${e.epsInspection.illustratorVersion}`
        : e.epsInspection.isValidEps
          ? 'EPS (Valid)'
          : 'Invalid EPS'
      : '';
    return [
      e.filename,
      PLATFORM_CHECK_RULES[e.platform]?.label ?? e.platform,
      assetLabel,
      e.epsInspection?.boundingBox
        ? `${e.epsInspection.boundingBox.width}x${e.epsInspection.boundingBox.height} pt`
        : e.width > 0 && e.height > 0
          ? `${e.width}x${e.height}`
          : 'N/A',
      typeof e.durationSec === 'number' && e.durationSec > 0 ? e.durationSec.toFixed(1) : '',
      e.megapixels > 0 ? e.megapixels.toFixed(2) : '0',
      e.aspectRatioLabel,
      Math.round(e.fileSizeBytes / 1024),
      epsVer,
      e.containsGenerativeAI ? 'Yes' : 'No',
      e.containsGenerativeAI ? (e.aiDisclosedConfirmed ? 'Yes' : 'No') : 'N/A',
      e.riskScore,
      getRiskTierLabel(e.riskTier),
      e.issues.length,
      e.issues.map((i) => `[${i.severity.toUpperCase()}] ${i.title}`).join(' | '),
      e.issues.map((i) => i.fix).join(' | '),
      fixPromptObj ? fixPromptObj.prompt : '',
      e.aiScan ? `${e.aiScan.summary} (Risk: ${e.aiScan.artifactRisk})` : 'Not scanned',
    ];
  });

  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Zero-dependency 64-bit dHash (9×8 RGBA grid) so Checker stays lightweight. */
export function computeDHashFromRgbaLite(
  rgba: Uint8ClampedArray | number[],
  width = 9,
  height = 8
): string {
  const gray: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      gray.push(0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0));
    }
  }
  let bits = '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      bits += gray[y * width + x] < gray[y * width + x + 1] ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export function hammingDistanceHexLite(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist + Math.abs(a.length - b.length) * 4;
}

export interface BatchDuplicateMatch {
  filename: string;
  matchPercent: number;
}

export function findClosestBatchSimilar(
  entry: Pick<RejectionCheckEntry, 'id' | 'dHash'>,
  allEntries: ReadonlyArray<Pick<RejectionCheckEntry, 'id' | 'filename' | 'dHash'>>
): BatchDuplicateMatch | null {
  if (!entry.dHash || entry.dHash.length < 16) return null;
  let bestPct = 0;
  let bestName = '';
  for (const other of allEntries) {
    if (other.id === entry.id || !other.dHash || other.dHash.length < 16) continue;
    const dist = hammingDistanceHexLite(entry.dHash, other.dHash);
    const pct = Math.max(0, Math.min(100, Math.round(((64 - Math.min(64, dist)) / 64) * 100)));
    if (pct > bestPct) {
      bestPct = pct;
      bestName = other.filename;
    }
  }
  if (bestPct < 78 || !bestName) return null;
  return { filename: bestName, matchPercent: bestPct };
}

export function resolveSimilarContentAssessment(
  entry: Pick<RejectionCheckEntry, 'aiScan'>,
  batchDuplicate: BatchDuplicateMatch | null
): (SimilarContentRisk & { batchDuplicate: BatchDuplicateMatch | null }) | null {
  const aiSim = entry.aiScan?.similarContentRisk;
  if (!aiSim && !batchDuplicate) return null;

  const basePercent = aiSim ? Math.max(0, Math.min(100, Math.round(aiSim.percent))) : 0;
  const percent = batchDuplicate ? Math.max(basePercent, batchDuplicate.matchPercent) : basePercent;
  const likelihood: SimilarContentLikelihood =
    percent >= 65 ? 'high' : percent >= 35 ? 'medium' : 'low';

  return {
    likelihood,
    percent,
    reason:
      aiSim?.reason?.trim() ||
      (batchDuplicate
        ? `আপলোড করা অন্য ফাইল "${batchDuplicate.filename}"-এর সাথে প্রায় ${batchDuplicate.matchPercent}% মিল রয়েছে।`
        : ''),
    tip:
      aiSim?.tip?.trim() ||
      'অ্যাঙ্গেল, কালার, সাবজেক্ট বা ব্যাকগ্রাউন্ড পরিবর্তন করে নতুন ইউনিক ভ্যারিয়েশন তৈরি করুন।',
    batchDuplicate,
  };
}

