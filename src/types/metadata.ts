import type { JpegInspection } from '../utils/jpegMetadata';

export type PlatformId =
  | 'adobe'
  | 'shutterstock'
  | 'freepik'
  | 'magnific'
  | 'vecteezy'
  | 'dreamstime';

export type AssetFormat = 'JPG' | 'PNG' | 'WEBP' | 'EPS' | 'AI' | 'SVG' | 'VIDEO';

export type ItemStatus = 'ready' | 'incomplete' | 'error';

export type FilterMode = 'all' | 'ready' | 'incomplete' | 'error';

export type SortMode = 'added' | 'filename' | 'status' | 'keywords';

export type ExportScope = 'all' | 'selected' | 'ready';

export interface CategoryOption {
  value: string;
  label: string;
}

export interface PlatformPreset {
  id: PlatformId;
  name: string;
  shortName: string;
  description: string;
  csvHeaders: string[];
  titleMaxLength: number;
  descriptionMaxLength: number;
  descriptionRequired: boolean;
  titleRequired: boolean;
  minKeywords: number;
  maxKeywords: number;
  categoryRequired: boolean;
  categories: CategoryOption[];
}

export interface MediaItem {
  id: string;
  filename: string;
  fileSize: number;
  format: AssetFormat;
  width: number | null;
  height: number | null;
  dimensionUnit: 'px' | 'pt';
  previewUrl: string | null;
  previewIsEmbedded: boolean;
  isVector: boolean;
  title: string;
  description: string;
  keywords: string;
  category: string;
  secondaryCategory: string;
  editorial: boolean;
  illustration: boolean;
  generativeAi: boolean;
  matureContent: boolean;
  releases: string;
  prompt: string;
  aiModel?: string;
  selected: boolean;
  addedAt: number;
  epsInfo?: {
    creator?: string;
    hasEmbeddedPreview: boolean;
    boundingBoxRaw?: string;
  };
  sourceFile?: Blob;
  frameBlob?: Blob | null;
  isVideo?: boolean;
  durationSec?: number;
  aiStatus?: 'idle' | 'generating' | 'done' | 'error';
  aiError?: string;
  jpegMeta?: JpegInspection;
  sampleDraftRestored?: boolean;
}

export interface DraftRecord {
  title: string;
  description: string;
  keywords: string;
  category: string;
  secondaryCategory: string;
  editorial: boolean;
  illustration: boolean;
  generativeAi?: boolean;
  matureContent: boolean;
  releases: string;
  prompt?: string;
  aiModel?: string;
  updatedAt: number;
}

export interface ValidationResult {
  status: ItemStatus;
  label: string;
  issues: string[];
  keywordList: string[];
  keywordCount: number;
  duplicateCount: number;
  keywordTier: 'optimal' | 'low' | 'mid' | 'high';
  titleLength: number;
  titleIssue: 'empty' | 'over-200' | 'over-preset' | null;
  descriptionLength: number;
  needsCleaning: boolean;
}

export interface BulkEditPayload {
  scope: 'selected' | 'all';
  titleMode: 'keep' | 'replace' | 'prefix' | 'suffix' | 'from-filename';
  titleValue: string;
  descriptionMode: 'keep' | 'replace' | 'append' | 'copy-title';
  descriptionValue: string;
  keywordMode: 'keep' | 'append' | 'remove' | 'replace' | 'dedupe';
  keywordValue: string;
  categoryMode: 'keep' | 'set';
  categoryValue: string;
  editorialMode: 'keep' | 'true' | 'false';
  illustrationMode: 'keep' | 'true' | 'false';
  generativeAiMode: 'keep' | 'true' | 'false';
}
