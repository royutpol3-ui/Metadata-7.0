import {
  getVectorSceneLayers,
  isValidVectorScene,
  type MotionVectorScene,
  renderVectorSceneFrame,
  sanitizeVectorScene,
} from './vectorSceneRenderer.ts';
import {
  computeVariationCameraState,
  type MotionVariationConfig,
  renderMotionVariationBackgroundTexture,
  renderMotionVariationTemplateAndProps,
  renderMotionVariationTransition,
  sanitizeMotionVariationConfig,
} from './motionVariationSystem.ts';
import type {
  MotionDiversificationMeta,
  MotionStyleModeId,
} from './motionDiversifier.ts';
import type { PromptIntegritySummary } from './promptIntegrity.ts';

export type MotionMode = 'image' | 'text';
export type MotionVisualMatch = 'exact' | 'remix';
export type MotionStyle = 'auto' | 'smooth' | 'pulse' | 'parallax' | 'ambient';
export type MotionResolution = '4k' | '1080p' | '720p';
export type MotionQualityPreset = 'standard' | 'stock_pro' | 'cinema_master';

export type MotionArchetype =
  | 'landscape'
  | 'tunnel'
  | 'rain'
  | 'mandala'
  | 'dna'
  | 'ocean'
  | 'aurora'
  | 'matrix_grid'
  | 'fireworks'
  | 'leaves_petals'
  | 'geometric'
  | 'liquid_silk';

export const ALL_MOTION_ARCHETYPES: MotionArchetype[] = [
  'landscape',
  'tunnel',
  'rain',
  'mandala',
  'dna',
  'ocean',
  'aurora',
  'matrix_grid',
  'fireworks',
  'leaves_petals',
  'geometric',
  'liquid_silk',
];

export type MotionHeroSubject =
  | 'none'
  | 'crescent_lantern'
  | 'heart_pulse'
  | 'globe_wireframe'
  | 'clock_gears'
  | 'soundwave_eq'
  | 'christmas_tree'
  | 'lotus_flower'
  | 'sunburst_rays'
  | 'radar_hud';

export const ALL_HERO_SUBJECTS: MotionHeroSubject[] = [
  'none',
  'crescent_lantern',
  'heart_pulse',
  'globe_wireframe',
  'clock_gears',
  'soundwave_eq',
  'christmas_tree',
  'lotus_flower',
  'sunburst_rays',
  'radar_hud',
];

export const HERO_SUBJECT_LABELS: Record<MotionHeroSubject, string> = {
  none: 'None (Background Only)',
  crescent_lantern: 'Crescent Moon & Lantern',
  heart_pulse: 'Heart & ECG Pulse',
  globe_wireframe: '3D Rotating Globe',
  clock_gears: 'Clock & Mechanical Gears',
  soundwave_eq: 'Music Equalizer Wave',
  christmas_tree: 'Holiday Pine Tree',
  lotus_flower: 'Blooming Lotus Flower',
  sunburst_rays: 'Promo Sunburst Rays',
  radar_hud: 'Radar / HUD Scanner',
};

export type CopySpaceSide = 'none' | 'left' | 'right' | 'center';

export const COPY_SPACE_LABELS: Record<CopySpaceSide, string> = {
  none: 'Auto / Full Frame',
  left: 'Left Copy Space',
  right: 'Right Copy Space',
  center: 'Center Copy Space',
};

export interface MotionMeshBlob {
  color: string;
  x: number;
  y: number;
  radiusPercent: number;
  opacity: number;
  orbitX: number;
  orbitY: number;
  phase: number;
  cycles: number;
}

export interface MotionRingLayer {
  color: string;
  x: number;
  y: number;
  count: number;
  baseRadiusPercent: number;
  spacingPercent: number;
  thickness: number;
  opacity: number;
  arcDegrees: number;
  pulseAmount: number;
  rotationCycles: number;
}

export interface MotionConstellation {
  color: string;
  lineColor: string;
  count: number;
  connectDistPercent: number;
  opacity: number;
  seed: number;
}

export interface MotionCloudLayer {
  color: string;
  yPercent: number;
  count: number;
  scale: number;
  opacity: number;
  driftCycles: number;
  seed: number;
}

export interface MotionStarfield {
  color: string;
  count: number;
  opacity: number;
  flareCount: number;
  seed: number;
}

export interface MotionWaveLayer {
  color: string;
  opacity: number;
  yPercent: number;
  amplitude: number;
  frequency: number;
  phase: number;
  cycles: number;
  fillToBottom: boolean;
  strokeWidth?: number;
}

export interface MotionMountainLayer {
  color: string;
  yPercent: number;
  heightPercent: number;
  peaks: number;
  seed: number;
  driftX: number;
  trees?: boolean;
}

export interface MotionRibbonLayer {
  colorA: string;
  colorB: string;
  opacity: number;
  yPercent: number;
  amplitude: number;
  thickness: number;
  frequency: number;
  phase: number;
  glow: boolean;
}

export interface MotionParticleSystem {
  kind: 'bokeh' | 'sparkle' | 'dust' | 'ember' | 'snow';
  color: string;
  count: number;
  minSize: number;
  maxSize: number;
  opacity: number;
  driftX: number;
  driftY: number;
  seed: number;
}

export interface MotionLightRay {
  color: string;
  opacity: number;
  count: number;
  originX: number;
  originY: number;
  spreadDeg: number;
  angleDeg: number;
  swayDeg: number;
  widthRatio: number;
}

export interface MotionOrb {
  color: string;
  glowColor: string;
  x: number;
  y: number;
  radiusPercent: number;
  pulseAmount: number;
  driftX: number;
  driftY: number;
  opacity: number;
}

export interface MotionSpeedBurst {
  color: string;
  count: number;
  centerX: number;
  centerY: number;
  opacity: number;
  thickness: number;
  seed: number;
}

export interface MotionGrid {
  color: string;
  opacity: number;
  horizonY: number;
  perspective: boolean;
  spacing: number;
}

export interface MotionScene {
  title: string;
  description: string;
  archetype: MotionArchetype;
  heroSubject: MotionHeroSubject;
  focalX: number; // 15..85 (% of canvas width)
  focalY: number; // 20..80 (% of canvas height)
  focalScale: number; // 0.4..1.8
  copySpaceSide: CopySpaceSide;
  promptMatchScore?: number; // 0..100 reported by AI director
  matchedElements?: string[];
  seed: number; // deterministic geometry variation seed
  layoutVariant?: number; // 0..7 distinct compositional variant per archetype
  cameraRollDeg?: number; // -16..16 subtle cinema horizon tilt
  secondaryHueShiftDeg?: number; // -45..45 secondary accent harmony shift
  depthLayers?: number; // 2..4 foreground/mid/background depth complexity
  polygonSides?: number; // for tunnel / geometric / mandala (3..12)
  directionAngleDeg?: number; // for rain / leaves / silk flow
  style: MotionStyle;
  palette: string[]; // 3..5 hex colors
  backgroundAngleDeg: number;
  vignetteOpacity: number;
  filmGrain: number;
  cameraZoom: number;
  cameraPanX: number;
  cameraPanY: number;
  orb?: MotionOrb | null;
  lightRays?: MotionLightRay | null;
  grid?: MotionGrid | null;
  speedBurst?: MotionSpeedBurst | null;
  constellation?: MotionConstellation | null;
  stars?: MotionStarfield | null;
  meshBlobs: MotionMeshBlob[];
  clouds: MotionCloudLayer[];
  rings: MotionRingLayer[];
  mountains: MotionMountainLayer[];
  waves: MotionWaveLayer[];
  ribbons: MotionRibbonLayer[];
  particles: MotionParticleSystem[];
  vectorScene?: MotionVectorScene | null;
  variation?: MotionVariationConfig | null;
  request_id?: string;
  applied_style_mode?: MotionStyleModeId;
  diversificationMeta?: MotionDiversificationMeta;
  promptIntegrity?: PromptIntegritySummary;
}

export type MotionLayerKey =
  | 'background'
  | 'stars'
  | 'hero_artwork'
  | 'orb'
  | 'clouds'
  | 'grid'
  | 'constellation'
  | 'light_rays'
  | 'rings'
  | 'speed_burst'
  | 'mountains'
  | 'waves'
  | 'ribbons'
  | 'particles'
  | 'hero_subject'
  | 'copy_space'
  | 'grain_vignette';

export interface MotionLayerItem {
  key: MotionLayerKey;
  label: string;
  count?: number;
}

export interface MotionRenderOverrides {
  glowBoost?: number;
  grainBoost?: number;
  vignetteOverride?: number | null;
  zoomBoost?: number;
  hiddenLayers?: MotionLayerKey[];
  hiddenVectorLayers?: string[];
  reversePlayback?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  hueShiftDeg?: number;
  saturationBoost?: number;
  brightnessBoost?: number;
  contrastBoost?: number;
}

export interface MotionDraft {
  id: string;
  title: string;
  createdAt: string;
  mode: MotionMode;
  visualMatch: MotionVisualMatch;
  prompt: string;
  notes: string;
  thumbnailDataUrl: string;
  referenceImageUrl?: string;
  scene: MotionScene;
  isPreset?: boolean;
}

const TWO_PI = Math.PI * 2;

export const ARCHETYPE_LABELS: Record<MotionArchetype, string> = {
  landscape: 'Landscape Valley',
  tunnel: '3D Portal Tunnel',
  rain: 'Rain / Digital Fall',
  mandala: 'Sacred Mandala',
  dna: '3D DNA Helix',
  ocean: 'Ocean Caustics',
  aurora: 'Aurora Curtains',
  matrix_grid: 'Cyber 3D Grid',
  fireworks: 'Firework Bursts',
  leaves_petals: 'Falling Petals / Leaves',
  geometric: '3D Crystal Shards',
  liquid_silk: 'Liquid Silk Waves',
};

export const RESOLUTION_MAP: Record<
  MotionResolution,
  { width: number; height: number; label: string; bitrate: number; h264Codec: string }
> = {
  '4k': {
    width: 3840,
    height: 2160,
    label: '4K UHD (3840×2160)',
    bitrate: 33_000_000,
    h264Codec: 'avc1.640033',
  },
  '1080p': {
    width: 1920,
    height: 1080,
    label: 'Full HD (1920×1080)',
    bitrate: 20_000_000,
    h264Codec: 'avc1.64002a',
  },
  '720p': {
    width: 1280,
    height: 720,
    label: 'HD (1280×720)',
    bitrate: 10_000_000,
    h264Codec: 'avc1.640020',
  },
};

export const QUALITY_PRESET_MAP: Record<
  MotionQualityPreset,
  { label: string; shortLabel: string; bitrates: Record<MotionResolution, number>; desc: string }
> = {
  standard: {
    label: 'Standard (29.5 Mbps 4K · ~28 MB)',
    shortLabel: '29.5 Mbps',
    bitrates: { '4k': 29_500_000, '1080p': 14_000_000, '720p': 7_000_000 },
    desc: 'দ্রুত ও লাইট এক্সপোর্ট (২৮–৩৫ MB)',
  },
  stock_pro: {
    label: 'Adobe Stock Pro (33 Mbps 4K · ~31.5 MB)',
    shortLabel: '33 Mbps PRO',
    bitrates: { '4k': 33_000_000, '1080p': 20_000_000, '720p': 10_000_000 },
    desc: 'স্টক সাইটে আপলোডের জন্য সেরা কোয়ালিটি (২৮–৩৫ MB)',
  },
  cinema_master: {
    label: 'Cinema Master (36 Mbps 4K · ~34.3 MB)',
    shortLabel: '36 Mbps MAX',
    bitrates: { '4k': 36_000_000, '1080p': 25_000_000, '720p': 14_000_000 },
    desc: 'সর্বোচ্চ ডিটেইল ও ব্যালেন্সড ফাইল সাইজ (২৮–৩৫ MB)',
  },
};

export function getTargetBitrate(resolution: MotionResolution, quality: MotionQualityPreset): number {
  return QUALITY_PRESET_MAP[quality]?.bitrates[resolution] ?? RESOLUTION_MAP[resolution].bitrate;
}

export function estimateExportSizeMb(
  resolution: MotionResolution,
  durationSec: number,
  quality: MotionQualityPreset
): number {
  const bitrate = getTargetBitrate(resolution, quality);
  const bytes = (bitrate * Math.max(1, durationSec)) / 8;
  return Math.max(1, Math.round((bytes / (1024 * 1024)) * 10) / 10);
}

export function hashPromptSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 90000) + 1000;
}

const EXPLICIT_ARCHETYPE_CUE_RE =
  /\b(mandalas?|lotus|sacred|kaleido|ramadan|eid|islamic|arabesque|chakras?|dna|helix|molecules?|atoms?|virus|protein|tunnels?|vortex|portals?|wormholes?|hyperspace|hexagons?|led frame|bulb frame|stage lights?|particle frame|bokeh frame|dot frame|gala frame|fireworks?|new year|diwali|spark fountain|confetti|rain|matrix|waterfalls?|petals?|sakura|cherry blossoms?|autumn leaf|autumn leaves|underwater|ocean|caustics|coral|auroras?|northern lights?|polar|milky way|synthwave|retrowave|vaporwave|blockchain|circuits?|mountains?|valleys?|forests?|pines?|sunsets?|sunrises?|deserts?|dunes?|silk|satin|prisms?|crystals?|cyber grid)\b/i;

export function hasExplicitPromptArchetype(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  return EXPLICIT_ARCHETYPE_CUE_RE.test(clean);
}

export function detectArchetypeFromText(text: string, seed = 0): MotionArchetype {
  const p = text.toLowerCase();
  if (/mandala|lotus|sacred|kaleido|ornament|ramadan|eid|islamic|arabesque|pattern|zen|chakra|floral ring/.test(p)) {
    return 'mandala';
  }
  if (/dna|helix|gene|medical|bio|science|molecule|atom|virus|health|protein|pharma/.test(p)) {
    return 'dna';
  }
  if (/tunnel|vortex|portal|wormhole|hyperspace|corridor|zoom|hexagon|infinite|warp|led frame|bulb frame|stage light|dot tunnel|particle frame|bokeh frame|gala frame/.test(p)) {
    return 'tunnel';
  }
  if (/firework|burst|celebrat|new year|diwali|spark fountain|festival|confetti|party|\bfire\b|\bflame\b|ember/.test(p)) {
    return 'fireworks';
  }
  if (/rain|matrix|code|storm|meteor|shower|drop|drizzle|falling line|stream|waterfall|snow|frost/.test(p)) {
    return 'rain';
  }
  if (/petal|leaf|leaves|autumn|cherry|blossom|sakura|flower|rose|feather|botanical|spring|\bfall\b/.test(p)) {
    return 'leaves_petals';
  }
  if (/ocean|water|underwater|sea|bubble|caustic|aqua|coral|pool|deep blue|ripple|marine|beach/.test(p)) {
    return 'ocean';
  }
  if (/aurora|northern light|polar|night sky|galaxy|nebula|cosmos|space|star|milky way|midnight|\bnight\b|ice/.test(p)) {
    return 'aurora';
  }
  if (/grid|synthwave|retrowave|vaporwave|cyber|blockchain|network|circuit|\bai\b|data|tech|hud|digital/.test(p)) {
    return 'matrix_grid';
  }
  if (/mountain|valley|forest|pine|sunset|sunrise|golden hour|desert|dune|hill|nature|landscape|horizon|cloud|mist|fog/.test(p)) {
    return 'landscape';
  }
  if (/triangle|prism|crystal|shard|polygon|geometric|cube|glass|diamond|low poly|abstract shape|minimalist/.test(p)) {
    return 'geometric';
  }
  if (/silk|gold|golden|luxury|champagne|liquid|satin|ribbon|velvet|cream|wedding|elegance|wave|marble|smoke|bokeh/.test(p)) {
    return 'liquid_silk';
  }
  return ALL_MOTION_ARCHETYPES[Math.abs(seed) % ALL_MOTION_ARCHETYPES.length];
}

export function detectHeroSubjectFromText(text: string): MotionHeroSubject {
  const p = text.toLowerCase();
  if (/ramadan|eid|crescent|lantern|fanous|islamic moon|mosque|hilal/.test(p)) {
    return 'crescent_lantern';
  }
  if (/heartbeat|ecg|ekg|cardio|pulse line|heart rate|love heart|valentine|heart/.test(p)) {
    return 'heart_pulse';
  }
  if (/globe|earth|world map|planet|global|international|satellite orbit/.test(p)) {
    return 'globe_wireframe';
  }
  if (/clock|gear|watch|cog|mechanical|countdown|timepiece|timer/.test(p)) {
    return 'clock_gears';
  }
  if (/equalizer|soundwave|sound wave|audio spectrum|music beat|podcast|waveform|dj /.test(p)) {
    return 'soundwave_eq';
  }
  if (/christmas|xmas|pine tree|holiday tree|fir tree|santa/.test(p)) {
    return 'christmas_tree';
  }
  if (/lotus|blooming flower|water lily|floral bloom/.test(p)) {
    return 'lotus_flower';
  }
  if (/sunburst|promo|discount|flash sale|big sale|mega sale|black friday|spotlight burst/.test(p)) {
    return 'sunburst_rays';
  }
  if (/radar|sonar|scanner|target lock|hud scope|tactical/.test(p)) {
    return 'radar_hud';
  }
  return 'none';
}

export function detectCopySpaceFromText(text: string): CopySpaceSide {
  const p = text.toLowerCase();
  if (/copy ?space (on the )?left|left copy ?space|empty left|space left|text on (the )?left/.test(p)) {
    return 'left';
  }
  if (/copy ?space (on the )?right|right copy ?space|empty right|space right|text on (the )?right/.test(p)) {
    return 'right';
  }
  if (/copy ?space (in the )?center|center copy ?space|empty center|frame border/.test(p)) {
    return 'center';
  }
  return 'none';
}

export function computeFocalXForCopySpace(side: CopySpaceSide, fallback = 50): number {
  if (side === 'left') return 71;
  if (side === 'right') return 29;
  return clamp(fallback, 15, 85);
}

function normalizeHeroSubject(raw: unknown, fallbackText: string): MotionHeroSubject {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_') as MotionHeroSubject;
    if (ALL_HERO_SUBJECTS.includes(cleaned)) return cleaned;
  }
  return detectHeroSubjectFromText(fallbackText);
}

function normalizeCopySpaceSide(raw: unknown, fallbackText: string): CopySpaceSide {
  if (raw === 'left' || raw === 'right' || raw === 'center' || raw === 'none') {
    return raw;
  }
  return detectCopySpaceFromText(fallbackText);
}

function normalizeArchetype(raw: unknown, fallbackText: string, seed: number): MotionArchetype {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_') as MotionArchetype;
    if (ALL_MOTION_ARCHETYPES.includes(cleaned)) return cleaned;
  }
  return detectArchetypeFromText(fallbackText, seed);
}

export function getToggleableSceneLayers(
  scene: MotionScene,
  hasExactRefImage = false
): MotionLayerItem[] {
  const out: MotionLayerItem[] = [];

  if (hasExactRefImage) {
    out.push({ key: 'background', label: 'Reference Photo' });
    if (scene.lightRays) {
      out.push({ key: 'light_rays', label: 'Light Rays', count: scene.lightRays.count });
    }
    if (scene.waves.length > 0 && ['liquid_silk', 'landscape', 'ocean'].includes(scene.archetype)) {
      out.push({ key: 'waves', label: 'Overlay Waves', count: scene.waves.length });
    }
    if (scene.particles.length > 0) {
      const total = scene.particles.reduce((sum, p) => sum + p.count, 0);
      out.push({ key: 'particles', label: 'Atmosphere', count: total });
    }
    out.push({ key: 'grain_vignette', label: 'Grain & Vignette' });
    return out;
  }

  out.push({
    key: 'background',
    label: scene.archetype === 'landscape' ? 'Sky & Glow' : 'Background',
  });

  if (scene.stars) {
    out.push({ key: 'stars', label: 'Stars', count: scene.stars.count });
  }

  const hasDedicatedHeroArtwork = ![
    'landscape',
    'matrix_grid',
    'liquid_silk',
  ].includes(scene.archetype);
  if (hasDedicatedHeroArtwork) {
    out.push({
      key: 'hero_artwork',
      label: ARCHETYPE_LABELS[scene.archetype] || 'Hero Artwork',
    });
  }

  if (scene.orb && !['tunnel', 'rain', 'dna', 'fireworks', 'ocean'].includes(scene.archetype)) {
    out.push({
      key: 'orb',
      label: scene.archetype === 'landscape' ? 'Sun / Orb' : 'Glowing Orb',
    });
  }

  if (scene.clouds.length > 0 && ['landscape', 'aurora', 'liquid_silk'].includes(scene.archetype)) {
    out.push({ key: 'clouds', label: 'Clouds & Mist', count: scene.clouds.length });
  }

  if (scene.grid && (scene.archetype === 'matrix_grid' || scene.grid.opacity > 0.3)) {
    out.push({ key: 'grid', label: 'Perspective Grid' });
  }

  if (scene.constellation && (scene.archetype === 'matrix_grid' || scene.archetype === 'dna')) {
    out.push({ key: 'constellation', label: 'Network Nodes', count: scene.constellation.count });
  }

  if (scene.lightRays && ['landscape', 'liquid_silk', 'leaves_petals'].includes(scene.archetype)) {
    out.push({ key: 'light_rays', label: 'Light Rays', count: scene.lightRays.count });
  }

  if (scene.rings.length > 0 && ['matrix_grid', 'geometric', 'mandala'].includes(scene.archetype)) {
    out.push({ key: 'rings', label: 'Halo Rings', count: scene.rings.length });
  }

  if (scene.speedBurst && scene.archetype !== 'mandala' && scene.archetype !== 'rain') {
    out.push({ key: 'speed_burst', label: 'Speed Burst', count: scene.speedBurst.count });
  }

  if (scene.mountains.length > 0 && ['landscape', 'aurora'].includes(scene.archetype)) {
    out.push({
      key: 'mountains',
      label: scene.archetype === 'landscape' ? 'Ridges & Trees' : 'Horizon Peaks',
      count: scene.mountains.length,
    });
  }

  if (scene.waves.length > 0 && ['liquid_silk', 'landscape', 'ocean'].includes(scene.archetype)) {
    out.push({ key: 'waves', label: 'Silk Waves', count: scene.waves.length });
  }

  if (scene.ribbons.length > 0 && ['liquid_silk', 'matrix_grid'].includes(scene.archetype)) {
    out.push({ key: 'ribbons', label: 'Light Ribbons', count: scene.ribbons.length });
  }

  if (scene.particles.length > 0) {
    const total = scene.particles.reduce((sum, p) => sum + p.count, 0);
    out.push({ key: 'particles', label: 'Atmosphere', count: total });
  }

  if (scene.heroSubject && scene.heroSubject !== 'none') {
    out.push({
      key: 'hero_subject',
      label: HERO_SUBJECT_LABELS[scene.heroSubject] || 'Hero Subject',
    });
  }

  if (scene.copySpaceSide && scene.copySpaceSide !== 'none') {
    out.push({
      key: 'copy_space',
      label: 'Copy Space',
    });
  }

  out.push({ key: 'grain_vignette', label: 'Grain & Vignette' });
  return out;
}

export function countActiveSceneLayers(scene: MotionScene): Array<{ label: string; count?: number }> {
  if (isValidVectorScene(scene.vectorScene)) {
    const names = getVectorSceneLayers(scene.vectorScene);
    if (names.length > 0) {
      return names.map((label) => ({
        label,
        count: scene.vectorScene!.elements.filter((e) => (e.layer || '') === label).length || undefined,
      }));
    }
  }
  const out: Array<{ label: string; count?: number }> = [
    { label: ARCHETYPE_LABELS[scene.archetype] || scene.archetype },
  ];
  if (scene.heroSubject && scene.heroSubject !== 'none') {
    out.push({ label: `Hero: ${HERO_SUBJECT_LABELS[scene.heroSubject]}` });
  }
  if (scene.copySpaceSide && scene.copySpaceSide !== 'none') {
    out.push({ label: COPY_SPACE_LABELS[scene.copySpaceSide] });
  }
  if (scene.meshBlobs.length) out.push({ label: 'Mesh', count: scene.meshBlobs.length });
  if (scene.orb) out.push({ label: 'Orb' });
  if (scene.stars) out.push({ label: 'Stars', count: scene.stars.count });
  if (scene.lightRays) out.push({ label: 'Rays', count: scene.lightRays.count });
  if (scene.grid) out.push({ label: 'Grid' });
  if (scene.constellation) out.push({ label: 'Network', count: scene.constellation.count });
  if (scene.rings.length) out.push({ label: 'Rings', count: scene.rings.length });
  if (scene.speedBurst) out.push({ label: 'Burst' });
  if (scene.clouds.length) out.push({ label: 'Clouds', count: scene.clouds.length });
  if (scene.mountains.length) out.push({ label: 'Mountains', count: scene.mountains.length });
  if (scene.waves.length) out.push({ label: 'Waves', count: scene.waves.length });
  if (scene.ribbons.length) out.push({ label: 'Ribbons', count: scene.ribbons.length });
  if (scene.particles.length) {
    out.push({ label: 'Particles', count: scene.particles.reduce((s, p) => s + p.count, 0) });
  }
  return out;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function safeHex(input: unknown, fallback: string): string {
  if (typeof input === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(input.trim())) {
    return input.trim();
  }
  return fallback;
}

function seededRand(seed: number): () => number {
  let s = (Math.floor(Math.abs(seed) * 9301) + 49297) % 233280;
  if (s <= 0) s += 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function normalizeStyle(raw: unknown): MotionStyle {
  if (raw === 'smooth' || raw === 'pulse' || raw === 'parallax' || raw === 'ambient' || raw === 'auto') {
    return raw;
  }
  return 'smooth';
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const lig = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function shiftHexColor(hex: string, dh: number, ds = 0, dl = 0): string {
  const hsl = hexToHsl(hex);
  return hslToHex(hsl.h + dh, hsl.s + ds, hsl.l + dl);
}

const cachedGrainTiles = new Map<number, HTMLCanvasElement>();
function getGrainTileCanvas(seed = 90210): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const bucket = Math.abs(Math.floor(seed)) % 8;
  const existing = cachedGrainTiles.get(bucket);
  if (existing) return existing;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  const rand = seededRand(90210 + bucket * 7919);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  cachedGrainTiles.set(bucket, c);
  return c;
}

type OpticalSpriteKind = 'bulb' | 'bokeh_ring' | 'flare';
const cachedOpticalSprites = new Map<string, HTMLCanvasElement>();
const MAX_CACHED_SPRITES = 72;

function mixHexToward(hex: string, targetHex: string, amount: number): string {
  const expand = (raw: string) => {
    const s = raw.replace('#', '');
    return s.length === 3 ? s.split('').map((c) => c + c).join('') : s.padEnd(6, '0').slice(0, 6);
  };
  const cleanA = expand(hex);
  const cleanB = expand(targetHex);
  const t = clamp(amount, 0, 1);
  const r = Math.round((parseInt(cleanA.slice(0, 2), 16) || 0) * (1 - t) + (parseInt(cleanB.slice(0, 2), 16) || 0) * t);
  const g = Math.round((parseInt(cleanA.slice(2, 4), 16) || 0) * (1 - t) + (parseInt(cleanB.slice(2, 4), 16) || 0) * t);
  const b = Math.round((parseInt(cleanA.slice(4, 6), 16) || 0) * (1 - t) + (parseInt(cleanB.slice(4, 6), 16) || 0) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generates and caches high-resolution optical light sprites (LED glow bulb,
 * f/1.4 hollow bokeh circle, subtle cross-diffraction micro-flare) so 4K frames
 * render hundreds of cinema-grade additive lights smoothly and rapidly.
 */
function getOpticalSpriteCanvas(hexColor: string, kind: OpticalSpriteKind): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const norm = safeHex(hexColor, '#fbbf24').toLowerCase();
  const key = `${kind}:${norm}`;
  const hit = cachedOpticalSprites.get(key);
  if (hit) return hit;

  if (cachedOpticalSprites.size >= MAX_CACHED_SPRITES) {
    const firstKey = cachedOpticalSprites.keys().next().value;
    if (firstKey) cachedOpticalSprites.delete(firstKey);
  }

  const size = kind === 'bokeh_ring' ? 160 : 128;
  const half = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  const hotCore = mixHexToward(norm, '#fffdf5', 0.86);
  const warmMid = mixHexToward(norm, '#fff8db', 0.38);
  const deepHalo = shiftHexColor(norm, -8, 0.08, -0.2);

  if (kind === 'bulb') {
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 254, 248, 1)');
    grad.addColorStop(0.075, hexToRgba(hotCore, 0.98));
    grad.addColorStop(0.16, hexToRgba(warmMid, 0.86));
    grad.addColorStop(0.28, hexToRgba(norm, 0.48));
    grad.addColorStop(0.48, hexToRgba(deepHalo, 0.18));
    grad.addColorStop(0.72, hexToRgba(deepHalo, 0.045));
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  } else if (kind === 'bokeh_ring') {
    // Authentic f/1.4 optical bokeh disc: translucent warm fill + crisp bright outer lens edge
    const disc = g.createRadialGradient(half, half, 0, half, half, half * 0.72);
    disc.addColorStop(0.0, hexToRgba(norm, 0.08));
    disc.addColorStop(0.58, hexToRgba(norm, 0.15));
    disc.addColorStop(0.79, hexToRgba(warmMid, 0.34));
    disc.addColorStop(0.87, hexToRgba(hotCore, 0.74));
    disc.addColorStop(0.92, hexToRgba(norm, 0.24));
    disc.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(half, half, half * 0.72, 0, TWO_PI);
    g.fill();

    // Soft ambient bloom wrapping the out-of-focus bokeh ring
    const halo = g.createRadialGradient(half, half, half * 0.2, half, half, half);
    halo.addColorStop(0.0, hexToRgba(norm, 0.22));
    halo.addColorStop(0.55, hexToRgba(deepHalo, 0.09));
    halo.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = halo;
    g.fillRect(0, 0, size, size);
  } else {
    // Crisp glowing core + subtle 4-point cinema star glint
    const core = g.createRadialGradient(half, half, 0, half, half, half * 0.68);
    core.addColorStop(0.0, 'rgba(255, 255, 250, 1)');
    core.addColorStop(0.11, hexToRgba(hotCore, 0.92));
    core.addColorStop(0.28, hexToRgba(norm, 0.36));
    core.addColorStop(0.72, hexToRgba(deepHalo, 0.05));
    core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = core;
    g.fillRect(0, 0, size, size);

    g.globalCompositeOperation = 'lighter';
    for (let axis = 0; axis < 2; axis++) {
      g.save();
      g.translate(half, half);
      g.rotate(axis * (Math.PI / 2));
      const spike = g.createLinearGradient(-half * 0.94, 0, half * 0.94, 0);
      spike.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      spike.addColorStop(0.38, hexToRgba(norm, 0.22));
      spike.addColorStop(0.5, 'rgba(255, 254, 248, 0.85)');
      spike.addColorStop(0.62, hexToRgba(norm, 0.22));
      spike.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      g.fillStyle = spike;
      g.beginPath();
      g.ellipse(0, 0, half * 0.94, size * 0.022, 0, 0, TWO_PI);
      g.fill();
      g.restore();
    }
  }

  cachedOpticalSprites.set(key, c);
  return c;
}

function drawOpticalSprite(
  ctx: CanvasRenderingContext2D,
  hexColor: string,
  kind: OpticalSpriteKind,
  cx: number,
  cy: number,
  radius: number,
  alpha: number
): void {
  if (alpha <= 0.008 || radius <= 0.4) return;
  const sprite = getOpticalSpriteCanvas(hexColor, kind);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = clamp(prevAlpha * alpha, 0, 1);
  ctx.drawImage(sprite, cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

function isParticleFrameTunnelScene(scene: MotionScene): boolean {
  const combined = `${scene.title} ${scene.description}`.toLowerCase();
  return /\b(particle|bokeh|led|bulb|bulbs|dot|dots|dotted|gold|golden|champagne|amber|stage|award|awards|gala|vip|luxury|rect|rectangular|rectangle|frame|marquee|glitter|sparkle|spotlights?|lights?)\b/.test(
    combined
  );
}

export function sanitizeMotionScene(raw: unknown, fallbackStyle: MotionStyle = 'smooth'): MotionScene {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const title = String(obj.title || 'Seamless Motion Loop').trim().slice(0, 80);
  const description = String(obj.description || '').trim().slice(0, 220);
  const seed = Math.abs(Math.floor(Number(obj.seed))) || hashPromptSeed(`${title} ${description}`);
  const archetype = normalizeArchetype(obj.archetype, `${title} ${description}`, seed);
  const heroSubject = normalizeHeroSubject(obj.heroSubject, `${title} ${description}`);
  const copySpaceSide = normalizeCopySpaceSide(obj.copySpaceSide, `${title} ${description}`);
  const rawFocalX = Number(obj.focalX);
  const focalX = computeFocalXForCopySpace(copySpaceSide, Number.isFinite(rawFocalX) ? rawFocalX : 50);
  const focalY = clamp(Number(obj.focalY ?? 50), 20, 80);
  const focalScale = clamp(Number(obj.focalScale ?? 1.0), 0.4, 1.8);
  const promptMatchScore =
    obj.promptMatchScore !== undefined && Number.isFinite(Number(obj.promptMatchScore))
      ? Math.round(clamp(Number(obj.promptMatchScore), 0, 100))
      : undefined;
  const matchedElements = Array.isArray(obj.matchedElements)
    ? obj.matchedElements
        .map((e) => String(e || '').trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

  const rawPalette = Array.isArray(obj.palette)
    ? obj.palette.map((c) => safeHex(c, '')).filter(Boolean).slice(0, 5)
    : [];
  const palette = rawPalette.length >= 2 ? rawPalette : ['#0b1220', '#163056', '#0099e5'];

  const style = normalizeStyle(obj.style ?? fallbackStyle);

  const rawOrb = obj.orb && typeof obj.orb === 'object' ? (obj.orb as Record<string, unknown>) : null;
  const orb: MotionOrb | null = rawOrb
    ? {
        color: safeHex(rawOrb.color, '#fde68a'),
        glowColor: safeHex(rawOrb.glowColor, palette[palette.length - 1]),
        x: clamp(Number(rawOrb.x ?? 50), 0, 100),
        y: clamp(Number(rawOrb.y ?? 35), 0, 100),
        radiusPercent: clamp(Number(rawOrb.radiusPercent ?? 12), 2, 40),
        pulseAmount: clamp(Number(rawOrb.pulseAmount ?? 0.08), 0, 0.35),
        driftX: clamp(Number(rawOrb.driftX ?? 1.5), -8, 8),
        driftY: clamp(Number(rawOrb.driftY ?? 1.0), -8, 8),
        opacity: clamp(Number(rawOrb.opacity ?? 0.9), 0, 1),
      }
    : null;

  const rawRays = obj.lightRays && typeof obj.lightRays === 'object' ? (obj.lightRays as Record<string, unknown>) : null;
  const lightRays: MotionLightRay | null = rawRays
    ? {
        color: safeHex(rawRays.color, '#fef3c7'),
        opacity: clamp(Number(rawRays.opacity ?? 0.2), 0.02, 0.65),
        count: Math.round(clamp(Number(rawRays.count ?? 7), 3, 16)),
        originX: clamp(Number(rawRays.originX ?? 20), -20, 120),
        originY: clamp(Number(rawRays.originY ?? -10), -30, 120),
        spreadDeg: clamp(Number(rawRays.spreadDeg ?? 80), 15, 180),
        angleDeg: clamp(Number(rawRays.angleDeg ?? 55), -180, 180),
        swayDeg: clamp(Number(rawRays.swayDeg ?? 6), 0, 25),
        widthRatio: clamp(Number(rawRays.widthRatio ?? 0.08), 0.02, 0.22),
      }
    : null;

  const rawGrid = obj.grid && typeof obj.grid === 'object' ? (obj.grid as Record<string, unknown>) : null;
  const grid: MotionGrid | null = rawGrid
    ? {
        color: safeHex(rawGrid.color, '#38bdf8'),
        opacity: clamp(Number(rawGrid.opacity ?? 0.25), 0.03, 0.7),
        horizonY: clamp(Number(rawGrid.horizonY ?? 58), 25, 90),
        perspective: rawGrid.perspective !== false,
        spacing: clamp(Number(rawGrid.spacing ?? 60), 24, 140),
      }
    : null;

  const rawBurst = obj.speedBurst && typeof obj.speedBurst === 'object' ? (obj.speedBurst as Record<string, unknown>) : null;
  const speedBurst: MotionSpeedBurst | null = rawBurst
    ? {
        color: safeHex(rawBurst.color, '#facc15'),
        count: Math.round(clamp(Number(rawBurst.count ?? 36), 10, 90)),
        centerX: clamp(Number(rawBurst.centerX ?? 50), 0, 100),
        centerY: clamp(Number(rawBurst.centerY ?? 50), 0, 100),
        opacity: clamp(Number(rawBurst.opacity ?? 0.55), 0.05, 0.95),
        thickness: clamp(Number(rawBurst.thickness ?? 3), 1, 12),
        seed: Math.abs(Math.floor(Number(rawBurst.seed ?? seed))) || 42,
      }
    : null;

  const rawConst =
    obj.constellation && typeof obj.constellation === 'object'
      ? (obj.constellation as Record<string, unknown>)
      : null;
  const constellation: MotionConstellation | null = rawConst
    ? {
        color: safeHex(rawConst.color, '#7dd3fc'),
        lineColor: safeHex(rawConst.lineColor, '#38bdf8'),
        count: Math.round(clamp(Number(rawConst.count ?? 28), 10, 55)),
        connectDistPercent: clamp(Number(rawConst.connectDistPercent ?? 18), 8, 30),
        opacity: clamp(Number(rawConst.opacity ?? 0.55), 0.1, 0.95),
        seed: Math.abs(Math.floor(Number(rawConst.seed ?? seed + 17))) || 71,
      }
    : null;

  const rawStars = obj.stars && typeof obj.stars === 'object' ? (obj.stars as Record<string, unknown>) : null;
  const stars: MotionStarfield | null = rawStars
    ? {
        color: safeHex(rawStars.color, '#f8fafc'),
        count: Math.round(clamp(Number(rawStars.count ?? 80), 20, 180)),
        opacity: clamp(Number(rawStars.opacity ?? 0.78), 0.15, 1),
        flareCount: Math.round(clamp(Number(rawStars.flareCount ?? 6), 0, 16)),
        seed: Math.abs(Math.floor(Number(rawStars.seed ?? seed + 31))) || 303,
      }
    : null;

  const meshBlobs: MotionMeshBlob[] = (Array.isArray(obj.meshBlobs) ? obj.meshBlobs : [])
    .slice(0, 6)
    .map((b, idx) => {
      const bb = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
      return {
        color: safeHex(bb.color, palette[idx % palette.length]),
        x: clamp(Number(bb.x ?? (idx % 2 === 0 ? 28 : 72)), 0, 100),
        y: clamp(Number(bb.y ?? 30 + (idx % 3) * 20), 0, 100),
        radiusPercent: clamp(Number(bb.radiusPercent ?? 36), 16, 70),
        opacity: clamp(Number(bb.opacity ?? 0.34), 0.08, 0.85),
        orbitX: clamp(Number(bb.orbitX ?? 9), 0, 22),
        orbitY: clamp(Number(bb.orbitY ?? 7), 0, 22),
        phase: clamp(Number(bb.phase ?? idx * 0.27), 0, 1),
        cycles: Math.max(1, Math.round(clamp(Number(bb.cycles ?? 1), 1, 2))),
      };
    });

  const clouds: MotionCloudLayer[] = (Array.isArray(obj.clouds) ? obj.clouds : [])
    .slice(0, 4)
    .map((c, idx) => {
      const cc = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
      return {
        color: safeHex(cc.color, '#ffffff'),
        yPercent: clamp(Number(cc.yPercent ?? 30 + idx * 18), 10, 94),
        count: Math.round(clamp(Number(cc.count ?? 5), 2, 12)),
        scale: clamp(Number(cc.scale ?? 1.0), 0.4, 2.2),
        opacity: clamp(Number(cc.opacity ?? 0.2), 0.04, 0.65),
        driftCycles: Math.round(clamp(Number(cc.driftCycles ?? 1), -1, 1)) || 1,
        seed: Math.abs(Math.floor(Number(cc.seed ?? seed + idx * 19))) || 50,
      };
    });

  const rings: MotionRingLayer[] = (Array.isArray(obj.rings) ? obj.rings : [])
    .slice(0, 4)
    .map((r, idx) => {
      const rr = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
      return {
        color: safeHex(rr.color, palette[palette.length - 1]),
        x: clamp(Number(rr.x ?? 50), 0, 100),
        y: clamp(Number(rr.y ?? 50), 0, 100),
        count: Math.round(clamp(Number(rr.count ?? 4), 1, 10)),
        baseRadiusPercent: clamp(Number(rr.baseRadiusPercent ?? 12 + idx * 5), 4, 42),
        spacingPercent: clamp(Number(rr.spacingPercent ?? 6), 2, 16),
        thickness: clamp(Number(rr.thickness ?? 2.4), 1, 12),
        opacity: clamp(Number(rr.opacity ?? 0.35), 0.06, 0.9),
        arcDegrees: clamp(Number(rr.arcDegrees ?? 300), 60, 360),
        pulseAmount: clamp(Number(rr.pulseAmount ?? 0.05), 0, 0.18),
        rotationCycles: Math.round(clamp(Number(rr.rotationCycles ?? (idx % 2 === 0 ? 1 : -1)), -2, 2)),
      };
    });

  const mountains: MotionMountainLayer[] = (Array.isArray(obj.mountains) ? obj.mountains : [])
    .slice(0, 6)
    .map((m, idx) => {
      const mm = m && typeof m === 'object' ? (m as Record<string, unknown>) : {};
      return {
        color: safeHex(mm.color, palette[Math.min(idx, palette.length - 1)]),
        yPercent: clamp(Number(mm.yPercent ?? 65 + idx * 7), 30, 98),
        heightPercent: clamp(Number(mm.heightPercent ?? 18 - idx * 2), 3, 45),
        peaks: Math.round(clamp(Number(mm.peaks ?? 5 + idx), 2, 12)),
        seed: Math.abs(Number(mm.seed ?? seed + idx * 7)) || 11,
        driftX: clamp(Number(mm.driftX ?? 1.2 + idx * 0.6), 0, 8),
        trees: Boolean(mm.trees),
      };
    });

  const waves: MotionWaveLayer[] = (Array.isArray(obj.waves) ? obj.waves : [])
    .slice(0, 6)
    .map((w, idx) => {
      const ww = w && typeof w === 'object' ? (w as Record<string, unknown>) : {};
      return {
        color: safeHex(ww.color, palette[idx % palette.length]),
        opacity: clamp(Number(ww.opacity ?? 0.45), 0.05, 1),
        yPercent: clamp(Number(ww.yPercent ?? 60 + idx * 7), 10, 96),
        amplitude: clamp(Number(ww.amplitude ?? 4.5), 0.5, 22),
        frequency: clamp(Number(ww.frequency ?? 1.6), 0.5, 6),
        phase: clamp(Number(ww.phase ?? idx * 0.2), 0, 1),
        cycles: Math.max(1, Math.round(clamp(Number(ww.cycles ?? 1), 1, 3))),
        fillToBottom: ww.fillToBottom !== false,
        strokeWidth: ww.strokeWidth ? clamp(Number(ww.strokeWidth), 1, 14) : undefined,
      };
    });

  const ribbons: MotionRibbonLayer[] = (Array.isArray(obj.ribbons) ? obj.ribbons : [])
    .slice(0, 6)
    .map((r, idx) => {
      const rr = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
      return {
        colorA: safeHex(rr.colorA, '#00e5ff'),
        colorB: safeHex(rr.colorB, '#a855f7'),
        opacity: clamp(Number(rr.opacity ?? 0.65), 0.08, 1),
        yPercent: clamp(Number(rr.yPercent ?? 45 + (idx - 1) * 9), 8, 92),
        amplitude: clamp(Number(rr.amplitude ?? 12), 2, 32),
        thickness: clamp(Number(rr.thickness ?? 6), 1.5, 28),
        frequency: clamp(Number(rr.frequency ?? 1.5), 0.5, 5),
        phase: clamp(Number(rr.phase ?? idx * 0.23), 0, 1),
        glow: rr.glow !== false,
      };
    });

  const particles: MotionParticleSystem[] = (Array.isArray(obj.particles) ? obj.particles : [])
    .slice(0, 4)
    .map((p, idx) => {
      const pp = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
      const kindRaw = String(pp.kind || 'bokeh');
      const kind: MotionParticleSystem['kind'] =
        kindRaw === 'sparkle' || kindRaw === 'dust' || kindRaw === 'ember' || kindRaw === 'snow'
          ? kindRaw
          : 'bokeh';
      return {
        kind,
        color: safeHex(pp.color, '#ffffff'),
        count: Math.round(clamp(Number(pp.count ?? 32), 6, 120)),
        minSize: clamp(Number(pp.minSize ?? 3), 1, 40),
        maxSize: clamp(Number(pp.maxSize ?? 22), 2, 120),
        opacity: clamp(Number(pp.opacity ?? 0.45), 0.05, 0.95),
        driftX: Math.round(clamp(Number(pp.driftX ?? 1), -2, 2)),
        driftY: Math.round(clamp(Number(pp.driftY ?? (kind === 'snow' ? 1 : -1)), -2, 2)),
        seed: Math.abs(Number(pp.seed ?? seed + idx * 31)) || 100,
      };
    });

  return {
    title,
    description,
    archetype,
    heroSubject,
    focalX,
    focalY,
    focalScale,
    copySpaceSide,
    ...(promptMatchScore !== undefined ? { promptMatchScore } : {}),
    ...(matchedElements && matchedElements.length > 0 ? { matchedElements } : {}),
    seed,
    layoutVariant: Math.abs(Math.floor(Number(obj.layoutVariant ?? (seed % 8)))) % 8,
    cameraRollDeg: clamp(Number(obj.cameraRollDeg ?? 0), -16, 16),
    secondaryHueShiftDeg: clamp(Number(obj.secondaryHueShiftDeg ?? 0), -45, 45),
    depthLayers: Math.round(clamp(Number(obj.depthLayers ?? 3), 2, 4)),
    polygonSides: Math.round(clamp(Number(obj.polygonSides ?? 6), 3, 12)),
    directionAngleDeg: clamp(Number(obj.directionAngleDeg ?? 102), -180, 180),
    style,
    palette,
    backgroundAngleDeg: clamp(Number(obj.backgroundAngleDeg ?? 155), 0, 360),
    vignetteOpacity: clamp(Number(obj.vignetteOpacity ?? 0.36), 0, 0.85),
    filmGrain: clamp(Number(obj.filmGrain ?? 0.055), 0, 0.18),
    cameraZoom: clamp(Number(obj.cameraZoom ?? 0.045), 0, 0.14),
    cameraPanX: clamp(Number(obj.cameraPanX ?? 0.015), -0.06, 0.06),
    cameraPanY: clamp(Number(obj.cameraPanY ?? 0.01), -0.06, 0.06),
    orb,
    lightRays,
    grid,
    speedBurst,
    constellation,
    stars,
    meshBlobs,
    clouds,
    rings,
    mountains,
    waves,
    ribbons,
    particles,
    vectorScene: sanitizeVectorScene(obj.vectorScene),
    variation: sanitizeMotionVariationConfig(obj.variation),
    ...(typeof obj.request_id === 'string' && obj.request_id.trim()
      ? { request_id: obj.request_id.trim().slice(0, 80) }
      : {}),
    ...(typeof obj.applied_style_mode === 'string' && obj.applied_style_mode.trim()
      ? { applied_style_mode: obj.applied_style_mode.trim() as MotionStyleModeId }
      : {}),
    ...(obj.diversificationMeta && typeof obj.diversificationMeta === 'object'
      ? { diversificationMeta: obj.diversificationMeta as MotionDiversificationMeta }
      : {}),
    ...(obj.promptIntegrity && typeof obj.promptIntegrity === 'object'
      ? { promptIntegrity: obj.promptIntegrity as PromptIntegritySummary }
      : {}),
  };
}

/**
 * Tailors each scene strictly around its chosen MotionArchetype instead of stamping
 * identical fallback ribbons/rays onto every prompt.
 */
export function enrichMotionSceneFromPrompt(
  base: MotionScene,
  prompt: string,
  exactImageOverlay = false
): MotionScene {
  const scene: MotionScene = {
    ...base,
    meshBlobs: [...base.meshBlobs],
    clouds: [...base.clouds],
    rings: [...base.rings],
    mountains: [...base.mountains],
    waves: [...base.waves],
    ribbons: [...base.ribbons],
    particles: [...base.particles],
  };

  // Custom prompt-matched 4K vector scenes must NEVER be polluted with generic preset waves/blobs
  if (!exactImageOverlay && isValidVectorScene(scene.vectorScene)) {
    return scene;
  }

  if (exactImageOverlay) {
    if (scene.particles.length === 0) {
      scene.particles.push({
        kind: 'dust',
        color: scene.palette[scene.palette.length - 1] || '#fef3c7',
        count: 34,
        minSize: 2,
        maxSize: 7,
        opacity: 0.45,
        driftX: 1,
        driftY: -1,
        seed: scene.seed + 11,
      });
    }
    return scene;
  }

  // Respect explicit prompt intent when user writes unmistakable keywords
  if (prompt.trim()) {
    const detected = detectArchetypeFromText(prompt, scene.seed);
    if (
      /mandala|dna|tunnel|firework|rain|matrix|petal|leaf|leaves|autumn|cherry|ocean|underwater|aurora|grid|synthwave|mountain|valley|crystal|prism|triangle/.test(
        prompt.toLowerCase()
      )
    ) {
      scene.archetype = detected;
    }
    const detectedHero = detectHeroSubjectFromText(prompt);
    if (scene.heroSubject === 'none' && detectedHero !== 'none') {
      scene.heroSubject = detectedHero;
    }
    const detectedCopy = detectCopySpaceFromText(prompt);
    if (scene.copySpaceSide === 'none' && detectedCopy !== 'none') {
      scene.copySpaceSide = detectedCopy;
      scene.focalX = computeFocalXForCopySpace(detectedCopy, scene.focalX);
    }
  }

  const pSeed = scene.seed;
  const accent = scene.palette[scene.palette.length - 1] || '#38bdf8';
  const mid = scene.palette[Math.floor(scene.palette.length / 2)] || '#1e40af';

  // Ensure crisp cinema grain >= 0.032 for anti-banding & true 4K bitrate retention
  // (keep pure obsidian black particle tunnels ultra-clean without milky grain haze)
  const isLedTunnel = scene.archetype === 'tunnel' && isParticleFrameTunnelScene(scene);
  if (!isLedTunnel && scene.filmGrain < 0.045) scene.filmGrain = 0.055;
  if (isLedTunnel) {
    scene.filmGrain = Math.min(scene.filmGrain, 0.022);
    scene.vignetteOpacity = Math.max(scene.vignetteOpacity, 0.56);
    if (scene.palette.length >= 2) {
      scene.palette = ['#000000', ...scene.palette.slice(1)];
    }
  }

  const variant = Math.abs(scene.layoutVariant ?? pSeed) % 8;

  // Give each archetype distinct, seed- & variant-driven business-class composition (NO cookie-cutter copy-paste!)
  switch (scene.archetype) {
    case 'landscape':
      if (scene.mountains.length === 0) {
        const yFar = 58 + (variant * 2.1) + ((pSeed % 9) - 4);
        const yMid = Math.min(82, yFar + 10 + (pSeed % 5));
        const yFore = Math.min(90, yMid + 9 + (pSeed % 4));
        scene.mountains = [
          { color: scene.palette[2] || mid, yPercent: yFar, heightPercent: 18 + (pSeed % 8), peaks: 3 + (variant % 5), seed: pSeed + 5, driftX: 0.45 },
          { color: mid, yPercent: yMid, heightPercent: 15 + ((pSeed >> 2) % 7), peaks: 4 + ((pSeed >> 1) % 5), seed: pSeed + 19, driftX: 0.95 },
          { color: scene.palette[0], yPercent: yFore, heightPercent: 11 + ((pSeed >> 3) % 6), peaks: 3 + ((pSeed >> 2) % 4), seed: pSeed + 37, driftX: 1.5, trees: variant % 2 === 0 },
        ];
      }
      if (!scene.orb) {
        const orbPositions = [22, 34, 50, 66, 78, 28, 72, 44];
        scene.orb = {
          color: shiftHexColor(accent, 0, -0.18, 0.16),
          glowColor: accent,
          x: orbPositions[variant],
          y: 24 + (pSeed % 22),
          radiusPercent: 7.5 + (pSeed % 7),
          pulseAmount: 0.05 + ((pSeed % 5) * 0.01),
          driftX: (variant % 2 === 0 ? 1 : -1) * 1.1,
          driftY: 0.45,
          opacity: 0.92,
        };
      }
      if (scene.clouds.length === 0) {
        scene.clouds.push({
          color: accent,
          yPercent: 24 + (variant * 3),
          count: 4 + (pSeed % 5),
          scale: 0.9 + ((pSeed % 6) * 0.12),
          opacity: 0.14 + ((pSeed % 6) * 0.015),
          driftCycles: variant % 2 === 0 ? 1 : -1,
          seed: pSeed + 29,
        });
      }
      break;
    case 'matrix_grid':
      if (!scene.grid) {
        scene.grid = {
          color: accent,
          opacity: 0.36 + ((pSeed % 18) / 100),
          horizonY: 42 + (variant * 3.2),
          perspective: true,
          spacing: 42 + (pSeed % 46),
        };
      }
      if (!scene.constellation) {
        scene.constellation = {
          color: '#f8fafc',
          lineColor: accent,
          count: 18 + (pSeed % 18),
          connectDistPercent: 14 + (pSeed % 10),
          opacity: 0.34 + ((pSeed % 20) / 100),
          seed: pSeed + 41,
        };
      }
      break;
    case 'aurora':
      if (!scene.stars) {
        scene.stars = { color: '#f0f9ff', count: 95 + (pSeed % 75), opacity: 0.85, flareCount: 6 + (pSeed % 10), seed: pSeed + 7 };
      }
      break;
    case 'fireworks':
      if (!scene.stars) {
        scene.stars = { color: '#fef9c3', count: 55 + (pSeed % 45), opacity: 0.62, flareCount: 3 + (pSeed % 5), seed: pSeed + 13 };
      }
      break;
    case 'liquid_silk':
      if (scene.ribbons.length === 0 && scene.waves.length === 0) {
        const waveCount = 3 + (variant % 2);
        const startY = 30 + (variant * 4);
        scene.waves = Array.from({ length: waveCount }, (_, i) => ({
          color: scene.palette[(i + 1) % scene.palette.length] || (i % 2 === 0 ? mid : accent),
          opacity: 0.32 + (i * 0.08),
          yPercent: Math.min(84, startY + i * (48 / waveCount)),
          amplitude: 6 + ((pSeed + i * 7) % 8),
          frequency: 0.9 + (((pSeed + i * 11) % 14) / 10),
          phase: ((pSeed % 100) / 100 + i * 0.27) % 1,
          cycles: i === waveCount - 1 ? 1 : ((pSeed + i) % 3 === 0 ? 2 : 1),
          fillToBottom: true,
        }));
      }
      break;
    default:
      // tunnel, rain, mandala, dna, ocean, leaves_petals, geometric each have dedicated full-canvas 4K renderers!
      break;
  }

  return scene;
}

// ======================= 12 DEDICATED 4K HERO ARCHETYPE RENDERERS =======================

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation: number
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * TWO_PI) / sides;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function getTunnelPerimeterPoint(
  u: number,
  halfW: number,
  halfH: number,
  sides: number,
  shapeMode: 'rect' | 'polygon' | 'ellipse',
  rot: number
): { x: number; y: number } {
  const frac = ((u % 1) + 1) % 1;
  if (shapeMode === 'rect') {
    const perim = 4 * (halfW + halfH);
    let d = frac * perim;
    if (d < halfW * 2) return { x: -halfW + d, y: -halfH };
    d -= halfW * 2;
    if (d < halfH * 2) return { x: halfW, y: -halfH + d };
    d -= halfH * 2;
    if (d < halfW * 2) return { x: halfW - d, y: halfH };
    d -= halfW * 2;
    return { x: -halfW, y: halfH - d };
  }
  if (shapeMode === 'ellipse') {
    const a = rot + frac * TWO_PI;
    return { x: Math.cos(a) * halfW, y: Math.sin(a) * halfH };
  }
  // Regular polygon edge-interpolated perimeter
  const edgePos = frac * sides;
  const edgeIdx = Math.floor(edgePos) % sides;
  const edgeT = edgePos - Math.floor(edgePos);
  const a0 = rot + (edgeIdx * TWO_PI) / sides;
  const a1 = rot + (((edgeIdx + 1) % sides) * TWO_PI) / sides;
  const r = Math.min(halfW, halfH);
  return {
    x: (Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * edgeT) * r,
    y: (Math.sin(a0) + (Math.sin(a1) - Math.sin(a0)) * edgeT) * r,
  };
}

function renderParticleFrameTunnel(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const combined = `${scene.title} ${scene.description}`.toLowerCase();
  const isExplicitGold = /\b(gold|golden|champagne|amber|honey|brass|stage|award|awards|gala|luxury|vip)\b/.test(combined);
  const isExplicitRect = /\b(rect|rectangular|rectangle|frame|stage|award|awards|gala|vip|led|bulb|bulbs|marquee|corridor)\b/.test(combined);
  const isHex = /\b(hex|hexagon|hexagonal)\b/.test(combined);
  const isCircle = /\b(circle|circular|round|oval|ellipse|ring)\b/.test(combined);

  // Use rich incandescent gold palette for luxury/gold cues; otherwise honor scene palette vividly
  const brightColor = isExplicitGold
    ? '#ffd966'
    : mixHexToward(scene.palette[scene.palette.length - 1] || '#fbbf24', '#ffffff', 0.16);
  const midColor = isExplicitGold
    ? '#f59e0b'
    : scene.palette[Math.max(1, Math.floor(scene.palette.length / 2))] || brightColor;
  const softWarmColor = isExplicitGold ? '#fde68a' : mixHexToward(brightColor, '#fffdf5', 0.48);

  const shapeMode: 'rect' | 'polygon' | 'ellipse' = isHex
    ? 'polygon'
    : isCircle
      ? 'ellipse'
      : isExplicitRect
        ? 'rect'
        : Math.abs(scene.seed) % 5 === 0
          ? 'polygon'
          : 'rect';
  const sides = clamp(scene.polygonSides ?? 6, 4, 8);

  // Pure obsidian black backdrop with whisper-soft warm/tinted ambient falloff toward frame edges
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const cx = width * (0.5 + Math.sin(phase) * 0.008);
  const cy = height * (0.5 + Math.cos(phase) * 0.006);

  // Very subtle outer depth warmth so foreground feels volumetric while center stays deep black
  const ambientGlow = ctx.createRadialGradient(
    cx,
    cy,
    Math.min(width, height) * 0.12,
    cx,
    cy,
    Math.hypot(width, height) * 0.56
  );
  ambientGlow.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  ambientGlow.addColorStop(0.55, hexToRgba(midColor, clamp(0.045 * glowBoost, 0, 0.1)));
  ambientGlow.addColorStop(1.0, hexToRgba(midColor, clamp(0.08 * glowBoost, 0, 0.15)));
  ctx.fillStyle = ambientGlow;
  ctx.fillRect(0, 0, width, height);

  // True 3D perspective parameters matching cinema f/1.4 golden LED frame loop
  const frameCount = 15;
  const travelCycles = 2; // Silky smooth continuous forward motion over 8s seamless loop
  const zFar = 9.2;
  const zNear = 0.72;
  const fov = 1.08;
  const baseHalfW = width * 0.56;
  const baseHalfH = height * 0.56;
  const cols = shapeMode === 'rect' ? 16 : shapeMode === 'ellipse' ? 28 : sides * 4;
  const rows = shapeMode === 'rect' ? 8 : 0;
  const nodeTotal = shapeMode === 'rect' ? (cols + rows) * 2 : cols;

  // Compute sorted depth frames from far to near for crisp occlusion & layering
  const frames: Array<{ p: number; z: number; persp: number; halfW: number; halfH: number; alpha: number; rot: number; idx: number }> = [];
  for (let i = 0; i < frameCount; i++) {
    const rawP = ((i + t * travelCycles) % frameCount) / frameCount;
    // Exponential z distribution gives natural camera rush toward the viewer
    const z = zFar * Math.pow(zNear / zFar, rawP);
    const persp = fov / z;
    const halfW = baseHalfW * persp;
    const halfH = baseHalfH * persp;
    // Fade smoothly out of pure black center void & out past camera corners
    const fadeIn = Math.pow(clamp(rawP / 0.24, 0, 1), 1.45);
    const fadeOut = clamp((1.0 - rawP) / 0.11, 0, 1);
    const alpha = clamp(fadeIn * fadeOut, 0, 1);
    const rot = shapeMode === 'rect' ? 0 : shapeMode === 'ellipse' ? 0 : phase * 0.25 * (scene.seed % 2 === 0 ? 1 : -1) + (1 - rawP) * 0.08;
    frames.push({ p: rawP, z, persp, halfW, halfH, alpha, rot, idx: i });
  }
  frames.sort((a, b) => a.p - b.p);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  // 1. Delicate perspective guide rails / dotted convergence rays connecting nodes into depth
  const farFrame = frames[0];
  const nearFrame = frames[frames.length - 1];
  if (farFrame && nearFrame && shapeMode === 'rect') {
    const cornerRatio = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    ctx.strokeStyle = hexToRgba(midColor, clamp(0.14 * glowBoost, 0, 0.28));
    ctx.lineWidth = Math.max(0.8, 1.3 * scale);
    for (const [sx, sy] of cornerRatio) {
      ctx.beginPath();
      ctx.moveTo(sx * farFrame.halfW * 0.55, sy * farFrame.halfH * 0.55);
      ctx.lineTo(sx * baseHalfW * 1.65, sy * baseHalfH * 1.65);
      ctx.stroke();
    }
  }

  // 2. Render each concentric 3D frame: subtle glowing hairline + evenly spaced optical LED bulbs
  for (let fi = 0; fi < frames.length; fi++) {
    const f = frames[fi];
    if (f.alpha < 0.015) continue;

    // Ultra-thin luminous rectangular/polygonal frame hairline
    const lineAlpha = clamp(f.alpha * (0.09 + f.p * 0.17) * glowBoost, 0, 0.34);
    ctx.strokeStyle = hexToRgba(midColor, lineAlpha);
    ctx.lineWidth = Math.max(0.6, (0.7 + f.p * 1.8) * scale);
    ctx.beginPath();
    if (shapeMode === 'rect') {
      ctx.rect(-f.halfW, -f.halfH, f.halfW * 2, f.halfH * 2);
    } else if (shapeMode === 'ellipse') {
      ctx.ellipse(0, 0, f.halfW, f.halfH, 0, 0, TWO_PI);
    } else {
      const r = Math.min(f.halfW, f.halfH);
      for (let s = 0; s < sides; s++) {
        const a = f.rot + (s * TWO_PI) / sides;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.stroke();

    // Scale bulb radius naturally with perspective depth + subtle outer foreground DoF growth
    const baseBulbR = (6 + Math.pow(f.p, 1.85) * 44) * scale;
    const isNearDofLayer = f.p > 0.62;
    const isMidLayer = f.p > 0.34 && f.p <= 0.62;

    // Draw evenly spaced perimeter LED bulbs using cached high-DPI glow sprites
    for (let n = 0; n < nodeTotal; n++) {
      let x = 0;
      let y = 0;
      let isCorner = false;

      if (shapeMode === 'rect') {
        if (n < cols) {
          const u = n / cols;
          x = -f.halfW + u * f.halfW * 2;
          y = -f.halfH;
          isCorner = n === 0;
        } else if (n < cols + rows) {
          const u = (n - cols) / rows;
          x = f.halfW;
          y = -f.halfH + u * f.halfH * 2;
          isCorner = n === cols;
        } else if (n < cols * 2 + rows) {
          const u = (n - cols - rows) / cols;
          x = f.halfW - u * f.halfW * 2;
          y = f.halfH;
          isCorner = n === cols + rows;
        } else {
          const u = (n - cols * 2 - rows) / rows;
          x = -f.halfW;
          y = f.halfH - u * f.halfH * 2;
          isCorner = n === cols * 2 + rows;
        }
      } else {
        const pt = getTunnelPerimeterPoint(n / nodeTotal, f.halfW, f.halfH, sides, shapeMode, f.rot);
        x = pt.x;
        y = pt.y;
        isCorner = shapeMode === 'polygon' && n % Math.max(1, Math.round(nodeTotal / sides)) === 0;
      }

      // Skip bulbs completely offscreen with margin so foreground glow stays fast & smooth
      if (Math.abs(x) > width * 0.6 + baseBulbR || Math.abs(y) > height * 0.6 + baseBulbR) continue;

      // Subtle organic optical shimmer & alternating intensity rhythm (just like real marquee LEDs)
      const nodeHash = ((n * 73 + fi * 131 + scene.seed) % 97) / 97;
      const shimmerFreq = nodeHash > 0.5 ? 2 : 1;
      const shimmer = 0.72 + 0.28 * Math.sin(phase * shimmerFreq + nodeHash * TWO_PI);
      const rhythmBoost = isCorner ? 1.38 : n % 3 === 0 ? 1.15 : 0.9;
      const nodeAlpha = clamp(f.alpha * shimmer * rhythmBoost * (0.68 + f.p * 0.38) * glowBoost, 0, 1);
      const r = baseBulbR * (isCorner ? 1.32 : 0.88 + nodeHash * 0.28);

      // Select alternating golden-white / warm-amber sprites for rich depth realism
      const spriteCol = isCorner || nodeHash > 0.7 ? softWarmColor : nodeHash > 0.28 ? brightColor : midColor;

      if (isNearDofLayer && (isCorner || nodeHash > 0.74)) {
        // Authentic f/1.4 hollow optical bokeh disc wrapping bright foreground bulbs!
        drawOpticalSprite(ctx, spriteCol, 'bokeh_ring', x, y, r * 1.18, nodeAlpha * 0.42);
      }

      if (isMidLayer && isCorner && nodeHash > 0.42) {
        drawOpticalSprite(ctx, softWarmColor, 'flare', x, y, r * 1.15, nodeAlpha * 0.55);
      }

      drawOpticalSprite(ctx, spriteCol, 'bulb', x, y, r, nodeAlpha);
    }
  }

  // 3. Soft drifting foreground micro-sparks & bokeh orbs floating toward the lens
  const sparkRand = seededRand(scene.seed + 419);
  const sparkCount = 42;
  for (let s = 0; s < sparkCount; s++) {
    const ang = sparkRand() * TWO_PI;
    const baseDist = 0.25 + sparkRand() * 0.85;
    const sp = (t * (sparkRand() > 0.45 ? 1 : 2) + sparkRand()) % 1;
    const depth = Math.pow(sp, 1.9);
    const rad = depth * Math.hypot(width, height) * 0.62 * baseDist;
    const sx = Math.cos(ang) * rad;
    const sy = Math.sin(ang) * rad * (height / width) * 1.25;
    const sa = clamp(Math.sin(sp * Math.PI) * (0.35 + sparkRand() * 0.45) * glowBoost, 0, 0.85);
    const sr = (4 + depth * 22) * scale * (0.65 + sparkRand() * 0.7);
    const col = sparkRand() > 0.4 ? brightColor : midColor;
    if (sparkRand() > 0.72 && depth > 0.45) {
      drawOpticalSprite(ctx, col, 'bokeh_ring', sx, sy, sr * 1.35, sa * 0.45);
    } else {
      drawOpticalSprite(ctx, col, 'bulb', sx, sy, sr, sa);
    }
  }

  ctx.restore();

  // 4. Deep pure-black inner vanishing aperture void (prevents center washout, matches reference video!)
  const centerVoid = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    Math.min(width, height) * 0.19
  );
  centerVoid.addColorStop(0.0, 'rgba(0, 0, 0, 1)');
  centerVoid.addColorStop(0.55, 'rgba(0, 0, 0, 0.86)');
  centerVoid.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = centerVoid;
  ctx.beginPath();
  ctx.ellipse(cx, cy, width * 0.145, height * 0.185, 0, 0, TWO_PI);
  ctx.fill();
}

function renderTunnelArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  // Route explicit LED/bokeh/gold/particle/frame/stage tunnels (and half of default auto tunnels)
  // straight into the cinema-grade 3D perspective particle frame renderer
  if (isParticleFrameTunnelScene(scene) || variant === 0 || variant === 4) {
    renderParticleFrameTunnel(ctx, scene, width, height, t, phase, scale, glowBoost);
    return;
  }

  const sides = clamp(scene.polygonSides ?? (4 + (scene.seed % 6)), 3, 10);
  const focalXFrac = variant % 3 === 0 ? 0.5 : clamp((scene.focalX ?? 50) / 100, 0.25, 0.75);
  const focalYFrac = variant % 4 === 0 ? 0.5 : clamp((scene.focalY ?? 50) / 100, 0.28, 0.72);
  const cx = width * (focalXFrac + Math.sin(phase) * 0.032);
  const cy = height * (focalYFrac + Math.cos(phase) * 0.024);
  const maxR = Math.hypot(width, height) * 0.78;
  const count = 18 + (scene.seed % 10); // 18..27 rings
  const primary = scene.palette[scene.palette.length - 1] || '#22d3ee';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#a855f7';
  const tertiary = scene.palette[1] || secondary;
  const spinDir = scene.seed % 2 === 0 ? 1 : -1;
  const twistAmount = 0.28 + ((scene.seed % 120) / 100);
  const portalMode = variant % 4; // 0: polygon, 1: dashed cyber arcs, 2: twisted rounded aperture, 3: double-ring star vortex

  // Deep crisp cinema radial falloff (keeps center punchy without milky washout)
  const core = ctx.createRadialGradient(cx, cy, 4 * scale, cx, cy, maxR * 0.65);
  core.addColorStop(0, hexToRgba(primary, clamp(0.42 * glowBoost, 0, 0.78)));
  core.addColorStop(0.22, hexToRgba(secondary, clamp(0.2 * glowBoost, 0, 0.5)));
  core.addColorStop(0.55, hexToRgba(tertiary, clamp(0.06 * glowBoost, 0, 0.22)));
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const p = (i + t * 2) % count / count;
    const depth = Math.pow(p, 2.35);
    const radius = Math.max(8 * scale, depth * maxR);
    const rot = phase * 0.4 * spinDir + p * twistAmount * spinDir;
    const fadeIn = Math.pow(clamp(p / 0.18, 0, 1), 1.3);
    const fadeOut = clamp((1 - p) / 0.1, 0, 1);
    const alpha = clamp(fadeIn * fadeOut * 0.88 * glowBoost, 0, 1);
    const color = i % 3 === 0 ? primary : i % 3 === 1 ? secondary : tertiary;
    const baseW = Math.max(1.2, (1.6 + depth * 11) * scale);
    const glowW = baseW * 2.8;
    const strokeRing = (lw: number, strokeCol: string, isInner = false) => {
      ctx.lineWidth = lw;
      ctx.strokeStyle = strokeCol;
      if (portalMode === 1) {
        const segs = 2 + (sides % 4);
        const arcSpan = (TWO_PI / segs) * 0.66;
        for (let s = 0; s < segs; s++) {
          const a0 = rot + (s * TWO_PI) / segs;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, a0, a0 + arcSpan);
          ctx.stroke();
        }
      } else if (portalMode === 2) {
        const squish = 0.68 + ((scene.seed % 26) / 100);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * squish, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      } else if (portalMode === 3) {
        drawPolygonPath(ctx, cx, cy, radius, sides, rot);
        ctx.stroke();
        if (!isInner) {
          ctx.lineWidth = Math.max(1, (1 + depth * 4.5) * scale);
          drawPolygonPath(ctx, cx, cy, radius * 0.82, sides, -rot + Math.PI / sides);
          ctx.stroke();
        }
      } else {
        drawPolygonPath(ctx, cx, cy, isInner ? radius * 0.992 : radius, sides, rot);
        ctx.stroke();
      }
    };

    // High-contrast triple-pass optical neon glow + luminous vertex LED anchor nodes
    strokeRing(glowW, hexToRgba(color, alpha * 0.16));
    strokeRing(baseW, hexToRgba(color, alpha * 0.85));
    if (depth > 0.16 && portalMode !== 3) {
      strokeRing(Math.max(0.8, (0.85 + depth * 1.9) * scale), hexToRgba('#ffffff', alpha * 0.44), true);
    }

    // Glowing optical LED nodes at polygon vertices for cinema 3D precision
    if (portalMode !== 1 && portalMode !== 2 && depth > 0.06) {
      const nodeR = (6 + depth * 28) * scale;
      for (let v = 0; v < sides; v++) {
        const a = rot + (v * TWO_PI) / sides;
        const vx = cx + Math.cos(a) * radius;
        const vy = cy + Math.sin(a) * radius;
        if (Math.abs(vx - width * 0.5) < width * 0.65 && Math.abs(vy - height * 0.5) < height * 0.65) {
          drawOpticalSprite(ctx, color, 'bulb', vx, vy, nodeR, alpha * 0.85);
        }
      }
    }
  }

  // Subtle rushing bokeh sparks for added Z-depth parallax
  const sparkRand = seededRand(scene.seed + 547);
  for (let s = 0; s < 30; s++) {
    const a = sparkRand() * TWO_PI;
    const sp = (t * 2 + sparkRand()) % 1;
    const depth = Math.pow(sp, 2.0);
    const rad = depth * maxR * 0.95;
    const sx = cx + Math.cos(a) * rad;
    const sy = cy + Math.sin(a) * rad;
    const sa = clamp(Math.sin(sp * Math.PI) * 0.55 * glowBoost, 0, 0.8);
    drawOpticalSprite(ctx, s % 2 === 0 ? primary : secondary, 'bulb', sx, sy, (4 + depth * 16) * scale, sa);
  }

  // Perspective speed rails
  ctx.lineWidth = Math.max(0.9, 1.5 * scale);
  ctx.strokeStyle = hexToRgba(primary, clamp(0.2 * glowBoost, 0, 0.46));
  const railCount = portalMode === 1 ? sides * 2 : sides;
  for (let k = 0; k < railCount; k++) {
    const a = phase * 0.4 * spinDir + (k * TWO_PI) / railCount;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 14 * scale, cy + Math.sin(a) * 14 * scale);
    ctx.lineTo(cx + Math.cos(a) * maxR * 1.15, cy + Math.sin(a) * maxR * 1.15);
    ctx.stroke();
  }

  ctx.restore();
}

function renderRainArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  scale: number,
  glowBoost: number
): void {
  const rand = seededRand(scene.seed + 701);
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const rainMode = variant % 3; // 0: glass rain + puddles, 1: bioluminescent digital cascade, 2: diagonal meteor shower
  const angleBase =
    rainMode === 1 ? 90 : rainMode === 2 ? (scene.seed % 2 === 0 ? 128 : 52) : 82 + (scene.seed % 22);
  const angleDeg = clamp(
    scene.directionAngleDeg && Math.abs(scene.directionAngleDeg) > 15
      ? rainMode === 2
        ? 42 + (Math.abs(scene.directionAngleDeg) % 30) + (scene.seed % 2 === 0 ? 66 : 0)
        : 72 + (Math.abs(scene.directionAngleDeg) % 36)
      : angleBase,
    38,
    142
  );
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const primary = scene.palette[scene.palette.length - 1] || '#38bdf8';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#22c55e';
  const streakCount = rainMode === 2 ? 75 + (scene.seed % 40) : 110 + (scene.seed % 70);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  for (let i = 0; i < streakCount; i++) {
    const x0 = rand();
    const y0 = rand();
    const depth = rand(); // parallax depth 0..1
    const speedCycles = depth > 0.55 ? 2 : 1;
    const len = ((rainMode === 2 ? 120 : 50) + rand() * (rainMode === 2 ? 260 : 185)) * scale * (0.55 + depth * 0.65);
    const thick = (1 + rand() * (rainMode === 1 ? 4.2 : 3.2)) * scale * (0.5 + depth * 0.7);
    const alpha = clamp((0.14 + rand() * 0.62) * (0.45 + depth * 0.55) * glowBoost, 0, 0.96);
    const col = i % 3 === 0 ? secondary : primary;

    const py = ((y0 + t * speedCycles) % 1) * (height + len * 2) - len;
    const px =
      ((((x0 + t * speedCycles * (dx / Math.max(0.25, dy)) * (height / width)) % 1) + 1) % 1) *
        (width + 200 * scale) -
      100 * scale;

    const grad = ctx.createLinearGradient(px - dx * len, py - dy * len, px, py);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.7, hexToRgba(col, alpha * 0.65));
    grad.addColorStop(1, hexToRgba('#ffffff', alpha));
    ctx.strokeStyle = grad;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(px - dx * len, py - dy * len);
    ctx.lineTo(px, py);
    ctx.stroke();

    if (rainMode === 1 && depth > 0.45) {
      ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.9);
      ctx.beginPath();
      ctx.arc(px, py, thick * 1.15, 0, TWO_PI);
      ctx.fill();
    } else if (rainMode === 2 && i % 4 === 0) {
      const head = ctx.createRadialGradient(px, py, 0, px, py, thick * 5.5);
      head.addColorStop(0, hexToRgba('#ffffff', alpha));
      head.addColorStop(0.4, hexToRgba(col, alpha * 0.45));
      head.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(px, py, thick * 5.5, 0, TWO_PI);
      ctx.fill();
    }
  }

  if (rainMode === 0) {
    const ripples = 10 + (scene.seed % 14);
    const horizonStart = 0.68 + ((scene.seed % 16) / 100);
    for (let r = 0; r < ripples; r++) {
      const rx = rand() * width;
      const ry = height * (horizonStart + rand() * (0.98 - horizonStart));
      const rp = (t + rand()) % 1;
      const radX = (14 + rp * 92) * scale;
      const radY = radX * 0.24;
      ctx.strokeStyle = hexToRgba(primary, clamp((1 - rp) * 0.42 * glowBoost, 0, 0.8));
      ctx.lineWidth = Math.max(1, 1.8 * scale);
      ctx.beginPath();
      ctx.ellipse(rx, ry, radX, radY, 0, 0, TWO_PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderMandalaArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const cx = width * (variant % 3 === 0 ? 0.5 : clamp((scene.focalX ?? 50) / 100, 0.26, 0.74));
  const cy = height * (variant % 4 === 0 ? 0.5 : clamp((scene.focalY ?? 50) / 100, 0.34, 0.66));
  const minDim = Math.min(width, height) * clamp(scene.focalScale ?? 1, 0.75, 1.35);
  const petals = clamp(scene.polygonSides ?? (6 + (scene.seed % 7)), 5, 14);
  const primary = scene.palette[scene.palette.length - 1] || '#fbbf24';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#f97316';
  const tertiary = scene.palette[1] || secondary;
  const styleMode = variant % 4; // 0: lotus, 1: scalloped arc, 2: diamond filigree, 3: star rosette
  const ringCount = 3 + (scene.seed % 4); // 3..6 rings

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'screen';

  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, minDim * 0.62);
  g.addColorStop(0, hexToRgba(primary, clamp(0.48 * glowBoost, 0, 0.92)));
  g.addColorStop(0.42, hexToRgba(secondary, clamp(0.2 * glowBoost, 0, 0.55)));
  g.addColorStop(0.75, hexToRgba(tertiary, clamp(0.08 * glowBoost, 0, 0.32)));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, minDim * 0.62, 0, TWO_PI);
  ctx.fill();

  for (let l = 0; l < ringCount; l++) {
    const frac = (l + 1) / ringCount;
    const baseR = minDim * (0.1 + frac * 0.42) * (0.95 + 0.06 * Math.sin(phase * 2 + l * 0.8));
    const pCount = l % 2 === 0 ? petals : Math.min(24, petals * 2);
    const dir = l % 2 === 0 ? 1 : -1;
    const col = l % 3 === 0 ? primary : l % 3 === 1 ? secondary : tertiary;

    ctx.save();
    ctx.rotate((phase * dir) / (l % 2 === 0 ? 2 : 1));
    ctx.strokeStyle = hexToRgba(col, clamp(0.76 * glowBoost, 0, 0.96));
    ctx.fillStyle = hexToRgba(col, clamp(0.11 * glowBoost, 0, 0.28));
    ctx.lineWidth = Math.max(1.2, (3.2 - frac * 1.1) * scale);

    for (let i = 0; i < pCount; i++) {
      ctx.save();
      ctx.rotate((i * TWO_PI) / pCount);
      ctx.beginPath();
      if (styleMode === 1) {
        ctx.arc(0, -baseR * 0.78, baseR * 0.3, Math.PI * 0.15, Math.PI * 0.85, true);
        ctx.lineTo(0, -baseR * 0.42);
      } else if (styleMode === 2) {
        ctx.moveTo(0, -baseR * 0.42);
        ctx.lineTo(baseR * 0.24, -baseR * 0.78);
        ctx.lineTo(0, -baseR * 1.16);
        ctx.lineTo(-baseR * 0.24, -baseR * 0.78);
      } else if (styleMode === 3) {
        ctx.moveTo(0, -baseR * 0.4);
        ctx.quadraticCurveTo(baseR * 0.18, -baseR * 0.95, 0, -baseR * 1.24);
        ctx.quadraticCurveTo(-baseR * 0.18, -baseR * 0.95, 0, -baseR * 0.4);
      } else {
        ctx.moveTo(0, -baseR * 0.44);
        ctx.quadraticCurveTo(baseR * 0.35, -baseR * 0.84, 0, -baseR * 1.15);
        ctx.quadraticCurveTo(-baseR * 0.35, -baseR * 0.84, 0, -baseR * 0.44);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Luminous optical filigree bead tip
      drawOpticalSprite(ctx, col, 'bulb', 0, -baseR * 1.21, Math.max(4, 9.5 * scale), clamp(0.85 * glowBoost, 0, 1));
      ctx.fillStyle = hexToRgba(col, clamp(0.09 * glowBoost, 0, 0.25));
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.92, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = hexToRgba('#fffbeb', clamp(0.88 * glowBoost, 0, 1));
  ctx.beginPath();
  ctx.arc(0, 0, minDim * 0.028 * (1 + 0.16 * Math.sin(phase * 2)), 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

function renderDnaArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const primary = scene.palette[scene.palette.length - 1] || '#22d3ee';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#38bdf8';
  const tertiary = scene.palette[1] || secondary;
  const rungs = 24 + (scene.seed % 22); // 24..45
  const turns = 1.6 + ((scene.seed % 16) / 10);
  const amp = Math.min(width, height) * (0.2 + ((scene.seed % 10) / 100));
  const tiltAngles = [-0.28, 0.34, 0, -0.72, 0.78, Math.PI / 2, -0.14, 0.56];
  const tilt = tiltAngles[variant] + Math.sin(phase) * 0.045;
  const spanLen = variant === 5 ? height * 1.16 : Math.hypot(width, height) * 0.88;
  const cx = width * (variant % 2 === 0 ? 0.5 : clamp((scene.focalX ?? 50) / 100, 0.3, 0.7));
  const cy = height * (variant % 3 === 0 ? 0.5 : clamp((scene.focalY ?? 50) / 100, 0.35, 0.65));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.globalCompositeOperation = 'screen';

  // Smooth curving glowing backbone ribbons (fast double-pass glow without Gaussian blur stall)
  for (let strand = 0; strand < 2; strand++) {
    const col = strand === 0 ? primary : secondary;
    ctx.beginPath();
    const steps = 64;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = (u - 0.5) * spanLen;
      const ang = u * TWO_PI * turns - phase * 2 + (strand === 1 ? Math.PI : 0);
      const y = Math.sin(ang) * amp;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexToRgba(col, clamp(0.18 * glowBoost, 0, 0.42));
    ctx.lineWidth = Math.max(6, 15 * scale);
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(col, clamp(0.5 * glowBoost, 0, 0.88));
    ctx.lineWidth = Math.max(2, 4.5 * scale);
    ctx.stroke();
  }

  for (let i = 0; i < rungs; i++) {
    const u = i / (rungs - 1);
    const x = (u - 0.5) * spanLen;
    const ang = u * TWO_PI * turns - phase * 2;
    const y1 = Math.sin(ang) * amp;
    const y2 = Math.sin(ang + Math.PI) * amp;
    const z1 = Math.cos(ang);
    const z2 = -z1;

    // Gradient base-pair bridge
    const bridge = ctx.createLinearGradient(x, y1, x, y2);
    bridge.addColorStop(0, hexToRgba(primary, clamp(0.35 * glowBoost, 0, 0.75)));
    bridge.addColorStop(0.5, hexToRgba(tertiary, clamp(0.18 * glowBoost, 0, 0.5)));
    bridge.addColorStop(1, hexToRgba(secondary, clamp(0.35 * glowBoost, 0, 0.75)));
    ctx.shadowBlur = 0;
    ctx.strokeStyle = bridge;
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.stroke();

    // 3D shaded glossy sphere nodes
    const drawNode = (ny: number, nz: number, col: string) => {
      const r = (6.5 + (nz + 1) * 8) * scale;
      const a = clamp((0.36 + (nz + 1) * 0.34) * glowBoost, 0, 1);
      const ng = ctx.createRadialGradient(x - r * 0.3, ny - r * 0.3, r * 0.08, x, ny, r);
      ng.addColorStop(0, hexToRgba('#ffffff', a));
      ng.addColorStop(0.38, hexToRgba(col, a));
      ng.addColorStop(1, hexToRgba(col, a * 0.18));
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(x, ny, r, 0, TWO_PI);
      ctx.fill();
    };
    if (z1 < z2) {
      drawNode(y1, z1, primary);
      drawNode(y2, z2, secondary);
    } else {
      drawNode(y2, z2, secondary);
      drawNode(y1, z1, primary);
    }
  }
  ctx.restore();
}

function renderOceanArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const accent = scene.palette[scene.palette.length - 1] || '#67e8f9';
  const mid = scene.palette[Math.floor(scene.palette.length / 2)] || '#0284c7';
  const rand = seededRand(scene.seed + 503);
  const shaftOriginOffset = variant % 3 === 0 ? 0.5 : variant % 3 === 1 ? 0.18 : 0.82;
  const shaftCount = 7 + (scene.seed % 9);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < shaftCount; i++) {
    const spread = shaftCount === 1 ? 0 : i / (shaftCount - 1) - 0.5;
    const xTop = width * (shaftOriginOffset + spread * 0.88 + Math.sin(phase + i * 0.9) * 0.04);
    const fanDir = (xTop - width * shaftOriginOffset) * 0.42;
    const sway = Math.sin(phase + i * 1.4) * 140 * scale + fanDir;
    const w = (65 + (i % 4) * 48) * scale;
    const rg = ctx.createLinearGradient(xTop, 0, xTop + sway, height * 0.96);
    rg.addColorStop(0, hexToRgba('#f0f9ff', clamp(0.32 * glowBoost, 0, 0.72)));
    rg.addColorStop(0.45, hexToRgba(accent, clamp(0.14 * glowBoost, 0, 0.45)));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(xTop - w * 0.5, 0);
    ctx.lineTo(xTop + w * 0.5, 0);
    ctx.lineTo(xTop + sway + w * 1.55, height);
    ctx.lineTo(xTop + sway - w * 1.55, height);
    ctx.closePath();
    ctx.fill();
  }

  // Dual-layer animated caustic shimmer
  const ringCount = 12 + (scene.seed % 14);
  for (let w = 0; w < ringCount; w++) {
    const cx = rand() * width;
    const cy = height * (0.06 + rand() * 0.42);
    const rx = (70 + rand() * 230) * scale * (0.88 + 0.16 * Math.sin(phase + w));
    ctx.strokeStyle = hexToRgba(w % 2 === 0 ? accent : '#e0f2fe', clamp(0.16 * glowBoost, 0, 0.48));
    ctx.lineWidth = Math.max(1.2, (1.8 + rand() * 2.2) * scale);
    ctx.beginPath();
    ctx.ellipse(cx + Math.sin(phase + w) * 35 * scale, cy, rx, rx * 0.22, (rand() - 0.5) * 0.14, 0, TWO_PI);
    ctx.stroke();
  }

  // Glass-like rising bubbles with rim sheen
  const bubbleCount = 38 + (scene.seed % 42);
  for (let b = 0; b < bubbleCount; b++) {
    const x0 = rand();
    const y0 = rand();
    const r = (4 + rand() * 26) * scale;
    const py = (((y0 - t * (1 + (b % 2))) % 1) + 1) % 1;
    const px = x0 + Math.sin(phase * 2 + b) * 0.02;
    const bx = px * width;
    const by = py * height;

    const bg = ctx.createRadialGradient(bx - r * 0.28, by - r * 0.28, r * 0.05, bx, by, r);
    bg.addColorStop(0, hexToRgba('#ffffff', 0.24));
    bg.addColorStop(0.7, hexToRgba(mid, 0.08));
    bg.addColorStop(1, hexToRgba(accent, clamp(0.45 * glowBoost, 0, 0.85)));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = hexToRgba('#e0f2fe', clamp(0.46 * glowBoost, 0, 0.85));
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    ctx.stroke();

    ctx.fillStyle = hexToRgba('#ffffff', 0.65);
    ctx.beginPath();
    ctx.arc(bx - r * 0.32, by - r * 0.32, r * 0.2, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
}

function renderAuroraArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const c1 = scene.palette[scene.palette.length - 1] || '#34d399';
  const c2 = scene.palette[Math.floor(scene.palette.length / 2)] || '#38bdf8';
  const c3 = scene.palette[1] || c2;
  const bands = 2 + (variant % 3); // 2..4 curved ribbon curtains

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let b = 0; b < bands; b++) {
    const baseY = height * (0.18 + b * 0.14 + ((scene.seed % 12) / 100));
    const amp = height * (0.06 + ((scene.seed + b * 17) % 10) / 100);
    const freq = 1.1 + ((scene.seed + b * 13) % 14) / 10;
    const bandH = height * (0.28 + (b % 2) * 0.14);
    const colA = b % 2 === 0 ? c1 : c2;
    const colB = b % 3 === 0 ? c2 : c3;
    const steps = 48;

    const topPts: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = u * width * 1.1 - width * 0.05;
      const y =
        baseY +
        Math.sin(u * TWO_PI * freq + phase + b * 1.4) * amp +
        Math.cos(u * TWO_PI * (freq * 1.7) - phase) * amp * 0.38;
      topPts.push({ x, y });
    }

    // Soft glowing vertical curtain rays along the curved ribbon
    for (let s = 0; s < steps; s++) {
      const pt = topPts[s];
      const u = s / steps;
      const localH = bandH * (0.65 + 0.35 * Math.sin(u * Math.PI * 2 + phase + b));
      const ag = ctx.createLinearGradient(pt.x, pt.y - localH * 0.15, pt.x, pt.y + localH);
      ag.addColorStop(0, 'rgba(0,0,0,0)');
      ag.addColorStop(0.22, hexToRgba(colA, clamp(0.24 * glowBoost, 0, 0.56)));
      ag.addColorStop(0.58, hexToRgba(colB, clamp(0.16 * glowBoost, 0, 0.44)));
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(pt.x - (width / steps) * 1.35, pt.y - localH * 0.12);
      ctx.lineTo(pt.x + (width / steps) * 1.35, pt.y - localH * 0.12);
      ctx.lineTo(pt.x + (width / steps) * 1.65, pt.y + localH);
      ctx.lineTo(pt.x - (width / steps) * 1.65, pt.y + localH);
      ctx.closePath();
      ctx.fill();
    }

    // Luminous lower shimmer edge (fast double-pass glow)
    ctx.beginPath();
    topPts.forEach((p, idx) => {
      const yy = p.y + bandH * 0.18;
      if (idx === 0) ctx.moveTo(p.x, yy);
      else ctx.lineTo(p.x, yy);
    });
    ctx.strokeStyle = hexToRgba(colA, clamp(0.16 * glowBoost, 0, 0.36));
    ctx.lineWidth = Math.max(8, 22 * scale);
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(colA, clamp(0.44 * glowBoost, 0, 0.78));
    ctx.lineWidth = Math.max(2, 5 * scale);
    ctx.stroke();
  }
  ctx.restore();
}

function renderFireworksArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  scale: number,
  glowBoost: number
): void {
  const rand = seededRand(scene.seed + 881);
  const bursts = 4 + (scene.seed % 6); // 4..9 bursts
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';

  for (let b = 0; b < bursts; b++) {
    const bx = width * (0.12 + rand() * 0.76);
    const by = height * (0.14 + rand() * 0.52);
    const bp = (t + b / bursts + rand() * 0.12) % 1;
    const color = scene.palette[(b + 1) % scene.palette.length] || '#fde047';
    const altColor = scene.palette[(b + 2) % scene.palette.length] || '#f472b6';
    const maxR = (110 + rand() * 260) * scale;
    const burstStyle = (b + scene.seed) % 3; // 0: chrysanthemum, 1: weeping willow, 2: double ring
    const rays = burstStyle === 1 ? 22 + (scene.seed % 14) : 24 + (scene.seed % 20);
    const fade = Math.max(0, 1 - Math.pow(bp, 1.32));
    const rOuter = Math.pow(bp, 0.6) * maxR;
    const rInner = Math.max(0, rOuter - (burstStyle === 1 ? 95 : 55 + rand() * 48) * scale * fade);
    const gravity = bp * bp * (burstStyle === 1 ? 155 : 85) * scale;

    // Soft bloom glow behind burst
    const bloom = ctx.createRadialGradient(bx, by, 0, bx, by, rOuter * 0.9);
    bloom.addColorStop(0, hexToRgba(color, clamp(fade * 0.24 * glowBoost, 0, 0.45)));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(bx, by, rOuter * 0.9, 0, TWO_PI);
    ctx.fill();

    for (let k = 0; k < rays; k++) {
      const a = (k * TWO_PI) / rays + b * 0.27;
      const sx1 = bx + Math.cos(a) * rInner;
      const sy1 = by + Math.sin(a) * rInner + gravity * 0.4;
      const sx2 = bx + Math.cos(a) * rOuter;
      const sy2 = by + Math.sin(a) * rOuter + gravity;

      ctx.strokeStyle = hexToRgba(k % 3 === 0 ? altColor : color, clamp(fade * 0.92 * glowBoost, 0, 1));
      ctx.lineWidth = Math.max(1.2, 3.2 * scale * fade);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();

      drawOpticalSprite(ctx, k % 3 === 0 ? altColor : color, 'bulb', sx2, sy2, Math.max(4, 14 * scale * fade), clamp(fade * glowBoost, 0, 1));

      if (burstStyle === 2) {
        const inner2 = rOuter * 0.56;
        const ix = bx + Math.cos(a + Math.PI / rays) * inner2;
        const iy = by + Math.sin(a + Math.PI / rays) * inner2 + gravity * 0.5;
        drawOpticalSprite(ctx, altColor, 'bulb', ix, iy, Math.max(3, 10 * scale * fade), clamp(fade * 0.9 * glowBoost, 0, 1));
      }
    }
  }
  ctx.restore();
}

function renderLeavesPetalsArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const rand = seededRand(scene.seed + 313);
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const shapeMode = variant % 4; // 0: pointed leaf, 1: sakura petal, 2: floating feather, 3: rounded rose petal
  const count = 32 + (scene.seed % 34); // 32..65
  const windBias = ((scene.directionAngleDeg ?? 0) / 180) * 0.65;

  for (let i = 0; i < count; i++) {
    const x0 = rand();
    const y0 = rand();
    const depth = 0.4 + rand() * 0.85;
    const speedY = 1 + (i % 2);
    const driftX = ((i % 3) - 1) * 0.16 + windBias;
    const py = ((y0 + t * speedY) % 1) * (height + 140 * scale) - 70 * scale;
    const px =
      ((((x0 + t * driftX + Math.sin(phase + i) * 0.045) % 1) + 1) % 1) * (width + 100 * scale) -
      50 * scale;
    const sz = (12 + rand() * 34) * scale * depth;
    const rot = phase * (i % 2 === 0 ? 1 : -1) + rand() * TWO_PI;
    const flip = Math.cos(phase * 2 + i * 0.8);
    const col = scene.palette[(i % Math.max(1, scene.palette.length - 1)) + 1] || scene.palette[0];
    const alpha = clamp((0.36 + depth * 0.52) * glowBoost, 0, 0.96);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.scale(1, Math.max(0.24, Math.abs(flip)));

    const lg = ctx.createLinearGradient(0, -sz, 0, sz);
    lg.addColorStop(0, hexToRgba('#ffffff', alpha * 0.72));
    lg.addColorStop(0.32, hexToRgba(col, alpha));
    lg.addColorStop(1, hexToRgba(scene.palette[0] || col, alpha * 0.88));
    ctx.fillStyle = lg;

    ctx.beginPath();
    if (shapeMode === 1) {
      // Sakura notched petal
      ctx.moveTo(0, sz);
      ctx.bezierCurveTo(sz * 0.9, sz * 0.25, sz * 0.75, -sz * 0.9, sz * 0.18, -sz);
      ctx.lineTo(0, -sz * 0.76);
      ctx.lineTo(-sz * 0.18, -sz);
      ctx.bezierCurveTo(-sz * 0.75, -sz * 0.9, -sz * 0.9, sz * 0.25, 0, sz);
    } else if (shapeMode === 2) {
      // Slender floating feather/seed
      ctx.moveTo(0, -sz * 1.15);
      ctx.bezierCurveTo(sz * 0.42, -sz * 0.3, sz * 0.36, sz * 0.75, 0, sz * 1.15);
      ctx.bezierCurveTo(-sz * 0.36, sz * 0.75, -sz * 0.42, -sz * 0.3, 0, -sz * 1.15);
    } else if (shapeMode === 3) {
      // Soft rounded rose petal
      ctx.arc(0, -sz * 0.2, sz * 0.78, 0, TWO_PI);
    } else {
      ctx.moveTo(0, -sz);
      ctx.bezierCurveTo(sz * 0.85, -sz * 0.4, sz * 0.72, sz * 0.65, 0, sz);
      ctx.bezierCurveTo(-sz * 0.72, sz * 0.65, -sz * 0.85, -sz * 0.4, 0, -sz);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = hexToRgba('#ffffff', 0.32 * depth);
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(0, -sz * 0.72);
    ctx.lineTo(0, sz * 0.72);
    ctx.stroke();
    ctx.restore();
  }
}

function renderGeometricArchetype(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const rand = seededRand(scene.seed + 619);
  const variant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
  const sides = clamp(scene.polygonSides ?? (3 + (scene.seed % 5)), 3, 7);
  const count = 18 + (scene.seed % 20); // 18..37 shards
  const clusterMode = variant % 3; // 0: scattered, 1: diagonal flow, 2: orbiting focal ring
  const focalX = clamp((scene.focalX ?? 50) / 100, 0.25, 0.75) * width;
  const focalY = clamp((scene.focalY ?? 50) / 100, 0.28, 0.72) * height;

  ctx.save();
  for (let i = 0; i < count; i++) {
    let cx: number;
    let cy: number;
    if (clusterMode === 1) {
      const u = i / Math.max(1, count - 1);
      cx = u * width + (rand() - 0.5) * width * 0.28 + Math.sin(phase + i) * 42 * scale;
      cy = (1 - u) * height + (rand() - 0.5) * height * 0.34 + Math.cos(phase + i) * 36 * scale;
    } else if (clusterMode === 2) {
      const a = (i * TWO_PI) / count + phase * (i % 2 === 0 ? 0.5 : -0.5);
      const dist = Math.min(width, height) * (0.14 + rand() * 0.38);
      cx = focalX + Math.cos(a) * dist;
      cy = focalY + Math.sin(a) * dist * 0.76;
    } else {
      cx = rand() * width + Math.sin(phase + i) * 52 * scale;
      cy = rand() * height + Math.cos(phase + i * 1.1) * 40 * scale;
    }

    const depth = i / Math.max(1, count - 1);
    const r = (34 + rand() * 145) * scale * (0.68 + depth * 0.55);
    const rot = phase * (i % 2 === 0 ? 1 : -1) * (i % 3 === 0 ? 0.5 : 1) + rand() * TWO_PI;
    const col = scene.palette[i % scene.palette.length];
    const litCol = scene.palette[scene.palette.length - 1] || '#ffffff';
    const alpha = clamp((0.14 + depth * 0.22 + rand() * 0.14) * glowBoost, 0, 0.68);

    // Fast offset silhouette drop shadow for 3D floating elevation (no 4K Gaussian blur stall)
    if (depth > 0.35) {
      ctx.fillStyle = hexToRgba(scene.palette[0] || '#020617', 0.24 * depth);
      drawPolygonPath(ctx, cx, cy + (7 + depth * 11) * scale, r * 1.02, sides, rot);
      ctx.fill();
    }

    // 3D frosted crystal glass shading
    const fg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    fg.addColorStop(0, hexToRgba('#ffffff', alpha * 0.72));
    fg.addColorStop(0.28, hexToRgba(litCol, alpha * 0.85));
    fg.addColorStop(0.62, hexToRgba(col, alpha * 0.92));
    fg.addColorStop(1, hexToRgba(scene.palette[0] || col, alpha * 0.88));

    ctx.fillStyle = fg;
    drawPolygonPath(ctx, cx, cy, r, sides, rot);
    ctx.fill();

    // Dual inner crystal facet bevels for architectural luxury polish
    const a0 = rot;
    const a1 = rot + TWO_PI / sides;
    const a2 = rot + (2 * TWO_PI) / sides;
    ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.28);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hexToRgba(litCol, alpha * 0.18);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
    ctx.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r);
    ctx.closePath();
    ctx.fill();

    // Crisp rim catchlight
    const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rimGrad.addColorStop(0, hexToRgba('#ffffff', clamp(0.55 * glowBoost, 0, 0.9)));
    rimGrad.addColorStop(0.5, hexToRgba(litCol, clamp(0.28 * glowBoost, 0, 0.65)));
    rimGrad.addColorStop(1, hexToRgba('#ffffff', clamp(0.12 * glowBoost, 0, 0.35)));
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = Math.max(1, (1.4 + depth * 1.1) * scale);
    drawPolygonPath(ctx, cx, cy, r, sides, rot);
    ctx.stroke();

    // Fine inner wireframe echo on hero foreground crystals
    if (depth > 0.6 && i % 2 === 0) {
      ctx.strokeStyle = hexToRgba('#ffffff', clamp(0.2 * glowBoost, 0, 0.42));
      ctx.lineWidth = Math.max(0.8, 1 * scale);
      drawPolygonPath(ctx, cx, cy, r * 0.62, sides, rot);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ======================= SAFE PARAMETERIZED HERO SUBJECT RENDERERS =======================

function renderHeroSubject(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  t: number,
  phase: number,
  scale: number,
  glowBoost: number
): void {
  const subject = scene.heroSubject;
  if (!subject || subject === 'none') return;

  const cx = (clamp(scene.focalX, 15, 85) / 100) * width;
  const cy = (clamp(scene.focalY, 20, 80) / 100) * height;
  const minDim = Math.min(width, height);
  const fScale = clamp(scene.focalScale, 0.4, 1.8);
  const rBase = minDim * 0.2 * fScale;
  const primary = scene.palette[scene.palette.length - 1] || '#fbbf24';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#38bdf8';
  const light = '#fefce8';

  ctx.save();
  ctx.translate(cx, cy);

  if (subject === 'sunburst_rays') {
    const wedges = 18;
    const maxR = Math.hypot(width, height) * 0.92;
    ctx.globalCompositeOperation = 'screen';
    ctx.rotate(phase * 0.5);
    for (let i = 0; i < wedges; i++) {
      const a0 = (i * TWO_PI) / wedges;
      const a1 = a0 + TWO_PI / (wedges * 2.15);
      const rg = ctx.createRadialGradient(0, 0, rBase * 0.1, 0, 0, maxR);
      rg.addColorStop(0, hexToRgba(primary, clamp(0.42 * glowBoost, 0, 0.85)));
      rg.addColorStop(0.55, hexToRgba(secondary, clamp(0.14 * glowBoost, 0, 0.45)));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.globalCompositeOperation = 'screen';

  // Soft ambient halo behind hero focal subject
  const halo = ctx.createRadialGradient(0, 0, rBase * 0.08, 0, 0, rBase * 1.9);
  halo.addColorStop(0, hexToRgba(primary, clamp(0.32 * glowBoost, 0, 0.72)));
  halo.addColorStop(0.5, hexToRgba(secondary, clamp(0.11 * glowBoost, 0, 0.35)));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, rBase * 1.9, 0, TWO_PI);
  ctx.fill();

  if (subject === 'crescent_lantern') {
    // Glowing crescent moon
    const moonR = rBase * 0.72;
    ctx.save();
    ctx.translate(-rBase * 0.28, -rBase * 0.18 + Math.sin(phase) * 8 * scale);
    ctx.shadowColor = primary;
    ctx.shadowBlur = 24 * scale * glowBoost;
    ctx.fillStyle = hexToRgba(light, 0.94);
    ctx.beginPath();
    ctx.arc(0, 0, moonR, 0, TWO_PI);
    ctx.fill();
    // Cutout using destination-over-safe dark fill in scene bg color
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.fillStyle = hexToRgba(scene.palette[0] || '#0b1220', 0.96);
    ctx.beginPath();
    ctx.arc(moonR * 0.36, -moonR * 0.16, moonR * 0.84, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // Hanging ornate lantern on the right of the crescent
    ctx.save();
    const sway = Math.sin(phase) * 0.08;
    ctx.translate(rBase * 0.45, -height * 0.52);
    ctx.rotate(sway);
    const chainLen = height * 0.36;
    ctx.strokeStyle = hexToRgba(primary, 0.85);
    ctx.lineWidth = Math.max(1.5, 2.8 * scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, chainLen);
    ctx.stroke();

    ctx.translate(0, chainLen);
    const lw = rBase * 0.38;
    const lh = rBase * 0.58;
    // Top cap
    ctx.fillStyle = hexToRgba(primary, 0.9);
    ctx.beginPath();
    ctx.moveTo(-lw * 0.65, 0);
    ctx.quadraticCurveTo(0, -lh * 0.45, lw * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    // Lantern glass glow body
    const flicker = 0.85 + 0.15 * Math.sin(phase * 3);
    const lg = ctx.createRadialGradient(0, lh * 0.45, 2, 0, lh * 0.45, lw * 1.15);
    lg.addColorStop(0, hexToRgba('#fffbeb', flicker));
    lg.addColorStop(0.6, hexToRgba(primary, 0.72 * flicker));
    lg.addColorStop(1, hexToRgba(secondary, 0.25));
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-lw * 0.55, 0);
    ctx.lineTo(lw * 0.55, 0);
    ctx.lineTo(lw * 0.38, lh);
    ctx.lineTo(-lw * 0.38, lh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hexToRgba(light, 0.78);
    ctx.lineWidth = Math.max(1.2, 2.2 * scale);
    ctx.stroke();
    // Vertical arch ribs
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, lh);
    ctx.moveTo(-lw * 0.26, 0);
    ctx.lineTo(-lw * 0.18, lh);
    ctx.moveTo(lw * 0.26, 0);
    ctx.lineTo(lw * 0.18, lh);
    ctx.stroke();
    // Base pedestal
    ctx.fillStyle = hexToRgba(primary, 0.92);
    ctx.fillRect(-lw * 0.48, lh, lw * 0.96, lh * 0.13);
    ctx.restore();
  } else if (subject === 'heart_pulse') {
    const beat = 1 + 0.085 * Math.pow(Math.max(0, Math.sin(phase * 2)), 4);
    ctx.save();
    ctx.scale(beat, beat);
    const hs = rBase * 0.92;
    ctx.strokeStyle = hexToRgba(primary, 0.95);
    ctx.fillStyle = hexToRgba(primary, 0.14);
    ctx.lineWidth = Math.max(2, 5.5 * scale);
    ctx.shadowColor = primary;
    ctx.shadowBlur = 24 * scale * glowBoost;
    ctx.beginPath();
    ctx.moveTo(0, hs * 0.65);
    ctx.bezierCurveTo(-hs * 1.15, hs * 0.05, -hs * 1.05, -hs * 0.95, 0, -hs * 0.32);
    ctx.bezierCurveTo(hs * 1.05, -hs * 0.95, hs * 1.15, hs * 0.05, 0, hs * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Sweeping ECG waveform line
    const spanW = width * 0.85;
    const pts = 160;
    ctx.strokeStyle = hexToRgba(light, 0.95);
    ctx.lineWidth = Math.max(1.8, 3.6 * scale);
    ctx.shadowColor = secondary;
    ctx.shadowBlur = 14 * scale * glowBoost;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const u = i / pts;
      const x = (u - 0.5) * spanW;
      const p = ((u - t * 2) % 1 + 1) % 1;
      let y = 0;
      if (p > 0.42 && p < 0.45) y = -rBase * 0.18;
      else if (p >= 0.45 && p < 0.48) y = rBase * 0.14;
      else if (p >= 0.48 && p < 0.51) y = -rBase * 0.65;
      else if (p >= 0.51 && p < 0.54) y = rBase * 0.28;
      else if (p >= 0.54 && p < 0.59) y = -rBase * 0.14 * Math.sin(((p - 0.54) / 0.05) * Math.PI);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (subject === 'globe_wireframe') {
    const gr = rBase * 1.02;
    ctx.strokeStyle = hexToRgba(primary, 0.72);
    ctx.lineWidth = Math.max(1.2, 2.2 * scale);
    ctx.shadowColor = primary;
    ctx.shadowBlur = 14 * scale * glowBoost;

    // Outer sphere
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, TWO_PI);
    ctx.stroke();

    // Latitude rings
    for (let lat = -3; lat <= 3; lat++) {
      const yOff = (lat / 4) * gr;
      const rx = Math.sqrt(Math.max(0, gr * gr - yOff * yOff));
      ctx.beginPath();
      ctx.ellipse(0, yOff, rx, rx * 0.14, 0, 0, TWO_PI);
      ctx.stroke();
    }
    // Rotating longitude meridians
    const meridians = 6;
    for (let m = 0; m < meridians; m++) {
      const ang = (m * Math.PI) / meridians + phase;
      const rx = Math.abs(Math.cos(ang)) * gr;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(1, rx), gr, 0, 0, TWO_PI);
      ctx.stroke();
    }
    // Tilted orbital satellite ring
    ctx.save();
    ctx.rotate(-0.34);
    ctx.strokeStyle = hexToRgba(secondary, 0.85);
    ctx.lineWidth = Math.max(1.2, 2.6 * scale);
    ctx.beginPath();
    ctx.ellipse(0, 0, gr * 1.42, gr * 0.34, 0, 0, TWO_PI);
    ctx.stroke();
    const satX = Math.cos(phase) * gr * 1.42;
    const satY = Math.sin(phase) * gr * 0.34;
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(satX, satY, 7 * scale, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  } else if (subject === 'clock_gears') {
    const drawGear = (gx: number, gy: number, radius: number, teeth: number, rot: number, color: string) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rot);
      ctx.strokeStyle = hexToRgba(color, 0.86);
      ctx.fillStyle = hexToRgba(color, 0.12);
      ctx.lineWidth = Math.max(1.5, 2.6 * scale);
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i * Math.PI) / teeth;
        const rr = i % 2 === 0 ? radius * 1.12 : radius * 0.92;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.38, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    };
    drawGear(-rBase * 0.65, rBase * 0.36, rBase * 0.52, 12, phase, secondary);
    drawGear(rBase * 0.72, -rBase * 0.42, rBase * 0.42, 10, -phase * 1.2, secondary);

    // Main luminous clock dial
    ctx.strokeStyle = hexToRgba(primary, 0.94);
    ctx.lineWidth = Math.max(2, 4.2 * scale);
    ctx.beginPath();
    ctx.arc(0, 0, rBase * 0.88, 0, TWO_PI);
    ctx.stroke();
    for (let h = 0; h < 12; h++) {
      const a = (h * TWO_PI) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rBase * 0.74, Math.sin(a) * rBase * 0.74);
      ctx.lineTo(Math.cos(a) * rBase * 0.84, Math.sin(a) * rBase * 0.84);
      ctx.stroke();
    }
    // Clock hands
    ctx.lineCap = 'round';
    ctx.strokeStyle = light;
    ctx.lineWidth = Math.max(2, 4.4 * scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(phase - Math.PI / 2) * rBase * 0.64, Math.sin(phase - Math.PI / 2) * rBase * 0.64);
    ctx.stroke();
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(2, 6 * scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(phase / 2 - Math.PI / 6) * rBase * 0.44, Math.sin(phase / 2 - Math.PI / 6) * rBase * 0.44);
    ctx.stroke();
  } else if (subject === 'soundwave_eq') {
    const bars = 42;
    const totalW = width * 0.78 * clamp(fScale, 0.6, 1.15);
    const barW = (totalW / bars) * 0.62;
    for (let i = 0; i < bars; i++) {
      const u = i / (bars - 1);
      const env = Math.sin(u * Math.PI);
      const hFrac =
        0.18 +
        0.82 *
          env *
          Math.abs(Math.sin(u * TWO_PI * 3.5 + phase * 2) * 0.65 + Math.cos(u * TWO_PI * 5 - phase * 3) * 0.35);
      const bh = Math.max(10 * scale, hFrac * rBase * 1.45);
      const bx = (u - 0.5) * totalW - barW * 0.5;
      const bg = ctx.createLinearGradient(0, -bh * 0.5, 0, bh * 0.5);
      bg.addColorStop(0, hexToRgba(primary, 0.95));
      bg.addColorStop(0.5, hexToRgba(light, 0.9));
      bg.addColorStop(1, hexToRgba(secondary, 0.95));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(bx, -bh * 0.5, barW, bh, barW * 0.5);
      ctx.fill();
    }
  } else if (subject === 'christmas_tree') {
    const tiers = 4;
    const baseW = rBase * 1.15;
    const treeH = rBase * 1.9;
    ctx.shadowColor = primary;
    ctx.shadowBlur = 14 * scale * glowBoost;
    for (let k = 0; k < tiers; k++) {
      const topY = -treeH * 0.45 + k * treeH * 0.17;
      const botY = topY + treeH * 0.34;
      const w = baseW * (0.48 + k * 0.22);
      ctx.fillStyle = hexToRgba(secondary, 0.46 + k * 0.08);
      ctx.strokeStyle = hexToRgba(primary, 0.78);
      ctx.lineWidth = Math.max(1.2, 2.2 * scale);
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(-w * 0.5, botY);
      ctx.lineTo(w * 0.5, botY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Twinkling ornaments
    const rand = seededRand(scene.seed + 1225);
    for (let o = 0; o < 18; o++) {
      const oyFrac = rand();
      const oy = -treeH * 0.34 + oyFrac * treeH * 0.78;
      const maxOx = (oyFrac * baseW) * 0.42;
      const ox = (rand() - 0.5) * 2 * maxOx;
      const pulse = 0.55 + 0.45 * Math.sin(phase * 2 + o);
      ctx.fillStyle = hexToRgba(o % 2 === 0 ? primary : light, pulse);
      ctx.beginPath();
      ctx.arc(ox, oy, (5 + rand() * 5) * scale, 0, TWO_PI);
      ctx.fill();
    }
    // Top star
    const starY = -treeH * 0.48;
    ctx.fillStyle = light;
    ctx.beginPath();
    for (let s = 0; s < 10; s++) {
      const a = (s * Math.PI) / 5 - Math.PI / 2;
      const rr = s % 2 === 0 ? rBase * 0.22 : rBase * 0.09;
      if (s === 0) ctx.moveTo(Math.cos(a) * rr, starY + Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, starY + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  } else if (subject === 'lotus_flower') {
    const breathe = 1 + 0.06 * Math.sin(phase * 2);
    ctx.save();
    ctx.scale(breathe, breathe);
    const petals = 12;
    for (let ring = 0; ring < 2; ring++) {
      const pr = rBase * (ring === 0 ? 1.05 : 0.72);
      const col = ring === 0 ? secondary : primary;
      ctx.fillStyle = hexToRgba(col, 0.32);
      ctx.strokeStyle = hexToRgba(ring === 0 ? primary : light, 0.9);
      ctx.lineWidth = Math.max(1.5, 2.4 * scale);
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i * TWO_PI) / petals + (ring === 1 ? Math.PI / petals : 0) + phase * 0.25 * (ring === 0 ? 1 : -1));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(pr * 0.32, -pr * 0.55, 0, -pr);
        ctx.quadraticCurveTo(-pr * 0.32, -pr * 0.55, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, rBase * 0.16, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  } else if (subject === 'radar_hud') {
    const rr = rBase * 1.12;
    ctx.strokeStyle = hexToRgba(primary, 0.72);
    ctx.lineWidth = Math.max(1.2, 2.1 * scale);
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, (rr * i) / 4, 0, TWO_PI);
      ctx.stroke();
    }
    // Crosshair lines
    ctx.strokeStyle = hexToRgba(primary, 0.42);
    ctx.beginPath();
    ctx.moveTo(-rr * 1.15, 0);
    ctx.lineTo(rr * 1.15, 0);
    ctx.moveTo(0, -rr * 1.15);
    ctx.lineTo(0, rr * 1.15);
    ctx.stroke();
    // Sweep beam
    ctx.save();
    ctx.rotate(phase);
    const sweep = ctx.createRadialGradient(0, 0, 0, 0, 0, rr);
    sweep.addColorStop(0, hexToRgba(primary, 0.48));
    sweep.addColorStop(1, hexToRgba(secondary, 0.08));
    ctx.fillStyle = sweep;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rr, -0.58, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = light;
    ctx.lineWidth = Math.max(1.8, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(rr, 0);
    ctx.stroke();
    ctx.restore();
    // Blip targets
    const rand = seededRand(scene.seed + 999);
    for (let b = 0; b < 5; b++) {
      const ang = rand() * TWO_PI;
      const dist = (0.28 + rand() * 0.64) * rr;
      const fade = Math.max(0.15, 1 - (((phase - ang) % TWO_PI) + TWO_PI) % TWO_PI / TWO_PI);
      ctx.fillStyle = hexToRgba(light, fade);
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, (4 + fade * 5) * scale, 0, TWO_PI);
      ctx.fill();
    }
  }

  ctx.restore();
}

// ======================= MASTER FRAME RENDERER =======================

let filterScratchCanvas: HTMLCanvasElement | null = null;

function buildCanvasFilterString(overrides?: MotionRenderOverrides): string {
  if (!overrides) return '';
  const hue = Math.round(clamp(overrides.hueShiftDeg ?? 0, -180, 180));
  const sat = clamp(overrides.saturationBoost ?? 1, 0, 2);
  const bri = clamp(overrides.brightnessBoost ?? 1, 0.5, 1.5);
  const con = clamp(overrides.contrastBoost ?? 1, 0.5, 1.6);
  const parts: string[] = [];
  if (hue !== 0) parts.push(`hue-rotate(${hue}deg)`);
  if (Math.abs(sat - 1) > 0.01) parts.push(`saturate(${sat.toFixed(2)})`);
  if (Math.abs(bri - 1) > 0.01) parts.push(`brightness(${bri.toFixed(2)})`);
  if (Math.abs(con - 1) > 0.01) parts.push(`contrast(${con.toFixed(2)})`);
  return parts.join(' ');
}

export function renderMotionFrame(
  ctx: CanvasRenderingContext2D,
  scene: MotionScene,
  width: number,
  height: number,
  tInput: number,
  referenceImage?: HTMLImageElement | null,
  visualMatch: MotionVisualMatch = 'remix',
  overrides?: MotionRenderOverrides
): void {
  const filterStr = buildCanvasFilterString(overrides);
  if (filterStr && typeof document !== 'undefined') {
    if (!filterScratchCanvas) {
      filterScratchCanvas = document.createElement('canvas');
    }
    if (filterScratchCanvas.width !== width || filterScratchCanvas.height !== height) {
      filterScratchCanvas.width = width;
      filterScratchCanvas.height = height;
    }
    const scratchCtx = filterScratchCanvas.getContext('2d');
    if (scratchCtx) {
      const strippedOverrides: MotionRenderOverrides = {
        ...overrides,
        hueShiftDeg: 0,
        saturationBoost: 1,
        brightnessBoost: 1,
        contrastBoost: 1,
      };
      renderMotionFrame(scratchCtx, scene, width, height, tInput, referenceImage, visualMatch, strippedOverrides);
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.filter = filterStr;
      ctx.drawImage(filterScratchCanvas, 0, 0, width, height);
      ctx.filter = 'none';
      ctx.restore();
      return;
    }
  }

  const rawT = ((tInput % 1) + 1) % 1;
  const t = overrides?.reversePlayback ? ((1 - rawT) % 1 + 1) % 1 : rawT;
  const phase = t * TWO_PI;
  const scale = height / 1080;
  const glowBoost = clamp(overrides?.glowBoost ?? 1, 0.35, 2.0);
  const grainBoost = clamp(overrides?.grainBoost ?? 1, 0, 2.8);
  const zoomBoost = clamp(overrides?.zoomBoost ?? 1, 0, 2.2);
  const vigOpacity =
    overrides?.vignetteOverride !== undefined && overrides.vignetteOverride !== null
      ? clamp(overrides.vignetteOverride, 0, 0.9)
      : scene.vignetteOpacity;
  const hiddenSet = overrides?.hiddenLayers?.length ? new Set<MotionLayerKey>(overrides.hiddenLayers) : null;
  const isVisible = (key: MotionLayerKey) => !hiddenSet || !hiddenSet.has(key);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (overrides?.flipX || overrides?.flipY) {
    ctx.translate(overrides.flipX ? width : 0, overrides.flipY ? height : 0);
    ctx.scale(overrides.flipX ? -1 : 1, overrides.flipY ? -1 : 1);
  }

  // Apply subtle 2.5D/3D camera transform from Motion Variation Config when present (Zoom In/Out, Dolly, Dutch Tilt, DOF)
  const activeVariation = scene.variation ?? null;
  if (activeVariation && !(referenceImage && visualMatch === 'exact')) {
    const cam = computeVariationCameraState(activeVariation, t, width, height);
    ctx.translate(width * 0.5 + cam.panX * 0.65, height * 0.5 + cam.panY * 0.65);
    ctx.rotate(cam.rollRad);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-width * 0.5, -height * 0.5);
  }

  // Custom prompt-faithful 4K vector scene path (matches exact user prompt with zero irrelevant preset blobs)
  if (!(referenceImage && visualMatch === 'exact') && isValidVectorScene(scene.vectorScene)) {
    renderVectorSceneFrame(ctx, scene.vectorScene, width, height, t, {
      zoomBoost,
      glowBoost,
      showBackground: isVisible('background'),
      hiddenLayers: overrides?.hiddenVectorLayers,
    });
    if (activeVariation) {
      renderMotionVariationBackgroundTexture(ctx, activeVariation, width, height, t);
      renderMotionVariationTemplateAndProps(ctx, activeVariation, width, height, t);
      renderMotionVariationTransition(ctx, activeVariation, width, height, t);
    }
    if (isVisible('grain_vignette')) {
      const effectiveGrain = clamp((scene.filmGrain ?? 0.025) * grainBoost * 0.55, 0, 0.14);
      if (effectiveGrain > 0.004) {
        const tile = getGrainTileCanvas(scene.seed);
        if (tile) {
          const pattern = ctx.createPattern(tile, 'repeat');
          if (pattern) {
            ctx.save();
            ctx.globalAlpha = effectiveGrain;
            ctx.globalCompositeOperation = 'overlay';
            const shiftX = Math.floor(Math.sin(phase * 7 + (scene.seed % 19)) * 107);
            const shiftY = Math.floor(Math.cos(phase * 5 + (scene.seed % 23)) * 97);
            ctx.translate(shiftX, shiftY);
            ctx.fillStyle = pattern;
            ctx.fillRect(-shiftX, -shiftY, width, height);
            ctx.restore();
          }
        }
      }
      if (vigOpacity > 0.01) {
        const vigBase = scene.vectorScene.bgColors[0] || scene.palette[0] || '#020610';
        const vig = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          Math.min(width, height) * 0.36,
          width * 0.5,
          height * 0.5,
          Math.hypot(width, height) * 0.62
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, hexToRgba(vigBase, Math.min(0.45, vigOpacity)));
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
      }
    }
    ctx.restore();
    return;
  }

  // 1. Background gradient (or Cinema Exact-Match animated reference image)
  if (isVisible('background')) {
    if (referenceImage && visualMatch === 'exact') {
      const zoom = 1.07 + Math.sin(phase) * (scene.cameraZoom * 1.15) * zoomBoost;
      const microTilt = Math.sin(phase) * 0.011 * zoomBoost;
      const panX = Math.cos(phase) * scene.cameraPanX * width * 1.15 * zoomBoost;
      const panY = Math.sin(phase) * scene.cameraPanY * height * 1.1 * zoomBoost;

      const imgRatio = referenceImage.naturalWidth / Math.max(1, referenceImage.naturalHeight);
      const canvasRatio = width / Math.max(1, height);
      let drawW = width;
      let drawH = height;
      if (imgRatio > canvasRatio) {
        drawH = height * zoom * 1.03;
        drawW = drawH * imgRatio;
      } else {
        drawW = width * zoom * 1.03;
        drawH = drawW / imgRatio;
      }
      ctx.save();
      ctx.translate(width * 0.5 + panX, height * 0.5 + panY);
      ctx.rotate(microTilt);
      ctx.drawImage(referenceImage, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      ctx.restore();

      const accentHex = scene.palette[scene.palette.length - 1] || '#fde68a';
      const midHex = scene.palette[Math.min(1, scene.palette.length - 1)] || '#38bdf8';
      const darkHex = scene.palette[0] || '#020617';

      // Breathing atmospheric depth haze matched to image palette
      const tint = ctx.createRadialGradient(
        width * ((scene.focalX ?? 50) / 100 + 0.1 * Math.cos(phase)),
        height * ((scene.focalY ?? 46) / 100 + 0.08 * Math.sin(phase)),
        width * 0.04,
        width * 0.5,
        height * 0.5,
        width * 0.78
      );
      tint.addColorStop(0, hexToRgba(accentHex, clamp(0.11 * glowBoost, 0, 0.28)));
      tint.addColorStop(0.55, hexToRgba(midHex, 0.04));
      tint.addColorStop(1, hexToRgba(darkHex, 0.2));
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);

      // Volumetric diagonal cinema light-leak sweep (never static!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sweepPos = -0.35 + ((t * 1.0) % 1) * 1.7;
      const sweepPulse = Math.sin(t * Math.PI);
      const sx = width * sweepPos;
      const sweepGrad = ctx.createLinearGradient(sx - width * 0.22, 0, sx + width * 0.22, height);
      sweepGrad.addColorStop(0, 'rgba(0,0,0,0)');
      sweepGrad.addColorStop(0.45, hexToRgba(accentHex, clamp(0.11 * sweepPulse * glowBoost, 0, 0.24)));
      sweepGrad.addColorStop(0.55, hexToRgba(midHex, clamp(0.08 * sweepPulse * glowBoost, 0, 0.18)));
      sweepGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      const rad = ((scene.backgroundAngleDeg + Math.sin(phase) * 7) * Math.PI) / 180;
      const dx = Math.cos(rad) * width * 0.65;
      const dy = Math.sin(rad) * height * 0.65;
      const grad = ctx.createLinearGradient(width * 0.5 - dx, height * 0.5 - dy, width * 0.5 + dx, height * 0.5 + dy);
      const colors = scene.palette.length >= 2 ? scene.palette : ['#0b1220', '#0099e5'];
      colors.forEach((c, i) => {
        grad.addColorStop(i / Math.max(1, colors.length - 1), c);
      });
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle cinema horizon roll & breathing scale for unique spatial framing
      const rollDeg = clamp(scene.cameraRollDeg ?? 0, -14, 14);
      if (Math.abs(rollDeg) > 0.25 && scene.archetype !== 'landscape' && scene.archetype !== 'matrix_grid') {
        const rollRad = ((rollDeg * 0.45 + Math.sin(phase) * 0.9) * Math.PI) / 180;
        const safeScale = 1 + Math.abs(Math.sin(rollRad)) * 0.72 + Math.max(0, scene.cameraZoom * 0.35);
        ctx.translate(width * 0.5, height * 0.5);
        ctx.rotate(rollRad);
        ctx.scale(safeScale, safeScale);
        ctx.translate(-width * 0.5, -height * 0.5);
      }

      if (scene.meshBlobs.length > 0 && scene.archetype !== 'tunnel' && scene.archetype !== 'mandala') {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const b of scene.meshBlobs) {
          const bp = phase * b.cycles + b.phase * TWO_PI;
          const bx = ((b.x + Math.sin(bp) * b.orbitX) / 100) * width;
          const by = ((b.y + Math.cos(bp) * b.orbitY) / 100) * height;
          const br = (b.radiusPercent / 100) * Math.max(width, height) * (0.94 + 0.08 * Math.sin(bp));
          const mg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
          mg.addColorStop(0, hexToRgba(b.color, clamp(b.opacity * glowBoost, 0, 0.9)));
          mg.addColorStop(0.5, hexToRgba(b.color, clamp(b.opacity * 0.32 * glowBoost, 0, 0.6)));
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }

      // Skip flat background light washes on tunnel scenes so deep obsidian contrast pops crisply
      if (scene.archetype !== 'tunnel') {
        const bgVariant = Math.abs(scene.layoutVariant ?? scene.seed) % 8;
        const hiHex = scene.palette[scene.palette.length - 1] || '#ffffff';
        const midHex = scene.palette[Math.floor(scene.palette.length / 2)] || hiHex;
        const fx = clamp((scene.focalX ?? 50) / 100, 0.18, 0.82) * width;
        const fy = clamp((scene.focalY ?? 48) / 100, 0.22, 0.78) * height;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        // Studio key-light halo behind focal zone for instant executive depth
        const keyHalo = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.max(width, height) * 0.44);
        keyHalo.addColorStop(0, hexToRgba(hiHex, clamp(0.14 * glowBoost, 0, 0.3)));
        keyHalo.addColorStop(0.45, hexToRgba(midHex, clamp(0.06 * glowBoost, 0, 0.16)));
        keyHalo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = keyHalo;
        ctx.fillRect(0, 0, width, height);

        if (bgVariant % 3 === 0) {
          // Subtle animated diagonal glass-light sweep
          const sx = width * (0.18 + ((t * 1.0) % 1) * 0.64);
          const sweep = ctx.createLinearGradient(sx - width * 0.26, 0, sx + width * 0.26, height);
          sweep.addColorStop(0, 'rgba(0,0,0,0)');
          sweep.addColorStop(0.48, hexToRgba(hiHex, clamp(0.075 * Math.sin(t * Math.PI) * glowBoost, 0, 0.18)));
          sweep.addColorStop(0.52, hexToRgba('#ffffff', clamp(0.045 * Math.sin(t * Math.PI) * glowBoost, 0, 0.12)));
          sweep.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sweep;
          ctx.fillRect(0, 0, width, height);
        } else if (bgVariant % 3 === 1 && scene.archetype !== 'landscape') {
          // Clean anamorphic horizontal lens gleam
          const gleamY = fy + Math.sin(phase) * height * 0.03;
          const gleamH = Math.max(18, height * 0.045);
          const gg = ctx.createLinearGradient(0, gleamY, width, gleamY);
          gg.addColorStop(0, 'rgba(0,0,0,0)');
          gg.addColorStop(0.35, hexToRgba(midHex, clamp(0.08 * glowBoost, 0, 0.2)));
          gg.addColorStop(0.5, hexToRgba('#ffffff', clamp(0.14 * glowBoost, 0, 0.28)));
          gg.addColorStop(0.65, hexToRgba(hiHex, clamp(0.08 * glowBoost, 0, 0.2)));
          gg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gg;
          ctx.fillRect(0, gleamY - gleamH * 0.5, width, gleamH);
        } else if (bgVariant % 3 === 2) {
          // Subtle architectural framing light arc
          ctx.strokeStyle = hexToRgba(hiHex, clamp(0.09 * glowBoost, 0, 0.22));
          ctx.lineWidth = Math.max(1, 1.6 * scale);
          const arcR = Math.min(width, height) * (0.48 + (bgVariant % 4) * 0.08);
          ctx.beginPath();
          ctx.arc(fx, fy, arcR, phase * 0.5, phase * 0.5 + Math.PI * 0.85);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  } else if (!referenceImage || visualMatch !== 'exact') {
    // Keep camera roll framing consistent even if background layer is hidden for compositing
    const rollDeg = clamp(scene.cameraRollDeg ?? 0, -14, 14);
    if (Math.abs(rollDeg) > 0.25 && scene.archetype !== 'landscape' && scene.archetype !== 'matrix_grid') {
      const rollRad = ((rollDeg * 0.45 + Math.sin(phase) * 0.9) * Math.PI) / 180;
      const safeScale = 1 + Math.abs(Math.sin(rollRad)) * 0.72 + Math.max(0, scene.cameraZoom * 0.35);
      ctx.translate(width * 0.5, height * 0.5);
      ctx.rotate(rollRad);
      ctx.scale(safeScale, safeScale);
      ctx.translate(-width * 0.5, -height * 0.5);
    }
  }

  // 2. Stars (for aurora, fireworks, night scenes; skipped on pure-black LED particle tunnels for crisp depth)
  if (scene.stars && isVisible('stars') && !(scene.archetype === 'tunnel' && isParticleFrameTunnelScene(scene))) {
    const sf = scene.stars;
    const rand = seededRand(sf.seed);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < sf.count; i++) {
      const sx = rand() * width;
      const sy = rand() * height * 0.92;
      const r = (0.7 + rand() * 2.2) * scale;
      const off = rand();
      const tw = 0.35 + 0.65 * Math.sin(phase * (i % 2 === 0 ? 1 : 2) + off * TWO_PI);
      const a = clamp(sf.opacity * tw * glowBoost, 0, 1);
      ctx.fillStyle = hexToRgba(sf.color, a);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TWO_PI);
      ctx.fill();
      if (i < sf.flareCount) {
        const fl = r * 7.5;
        ctx.strokeStyle = hexToRgba(sf.color, a * 0.55);
        ctx.lineWidth = Math.max(1, 1.1 * scale);
        ctx.beginPath();
        ctx.moveTo(sx - fl, sy);
        ctx.lineTo(sx + fl, sy);
        ctx.moveTo(sx, sy - fl);
        ctx.lineTo(sx, sy + fl);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Dedicated Hero Archetype Layer (unmistakably distinct visuals!)
  if (isVisible('hero_artwork') && (!referenceImage || visualMatch !== 'exact')) {
    if (scene.archetype === 'tunnel') {
      renderTunnelArchetype(ctx, scene, width, height, t, phase, scale, glowBoost);
    } else if (scene.archetype === 'rain') {
      renderRainArchetype(ctx, scene, width, height, t, scale, glowBoost);
    } else if (scene.archetype === 'mandala') {
      renderMandalaArchetype(ctx, scene, width, height, phase, scale, glowBoost);
    } else if (scene.archetype === 'dna') {
      renderDnaArchetype(ctx, scene, width, height, phase, scale, glowBoost);
    } else if (scene.archetype === 'ocean') {
      renderOceanArchetype(ctx, scene, width, height, t, phase, scale, glowBoost);
    } else if (scene.archetype === 'aurora') {
      renderAuroraArchetype(ctx, scene, width, height, phase, scale, glowBoost);
    } else if (scene.archetype === 'fireworks') {
      renderFireworksArchetype(ctx, scene, width, height, t, scale, glowBoost);
    } else if (scene.archetype === 'leaves_petals') {
      renderLeavesPetalsArchetype(ctx, scene, width, height, t, phase, scale, glowBoost);
    } else if (scene.archetype === 'geometric') {
      renderGeometricArchetype(ctx, scene, width, height, phase, scale, glowBoost);
    }
  }

  // 4. Optional Supporting Layers (used by landscape, matrix_grid, liquid_silk, and exact-match overlays)
  if (isVisible('orb') && scene.orb && (!referenceImage || visualMatch !== 'exact') && !['tunnel', 'rain', 'dna', 'fireworks', 'ocean'].includes(scene.archetype)) {
    const o = scene.orb;
    const ox = (o.x / 100) * width + Math.sin(phase) * o.driftX * 0.01 * width;
    const oy = (o.y / 100) * height + Math.cos(phase) * o.driftY * 0.01 * height;
    const r = (o.radiusPercent / 100) * Math.min(width, height) * (1 + Math.sin(phase) * o.pulseAmount);
    const halo = ctx.createRadialGradient(ox, oy, r * 0.2, ox, oy, r * 3.8);
    halo.addColorStop(0, hexToRgba(o.glowColor, clamp(o.opacity * 0.72 * glowBoost, 0, 1)));
    halo.addColorStop(0.42, hexToRgba(o.glowColor, clamp(o.opacity * 0.22 * glowBoost, 0, 0.85)));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 3.8, 0, TWO_PI);
    ctx.fill();
    // Multi-stop volumetric solar/lunar sphere instead of a flat solid disc
    const sphereGrad = ctx.createRadialGradient(ox - r * 0.22, oy - r * 0.22, r * 0.06, ox, oy, r);
    sphereGrad.addColorStop(0, hexToRgba('#ffffff', clamp(o.opacity, 0, 1)));
    sphereGrad.addColorStop(0.42, hexToRgba(o.color, clamp(o.opacity * 0.96, 0, 1)));
    sphereGrad.addColorStop(0.88, hexToRgba(o.glowColor, clamp(o.opacity * 0.85, 0, 1)));
    sphereGrad.addColorStop(1, hexToRgba(o.glowColor, 0));
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 1.06, 0, TWO_PI);
    ctx.fill();
  }

  if (isVisible('clouds') && scene.clouds.length > 0 && (!referenceImage || visualMatch !== 'exact') && ['landscape', 'aurora', 'liquid_silk'].includes(scene.archetype)) {
    ctx.save();
    for (const c of scene.clouds) {
      const rand = seededRand(c.seed);
      const baseY = (c.yPercent / 100) * height;
      for (let i = 0; i < c.count; i++) {
        const px = (((rand() + t * c.driftCycles) % 1) + 1) % 1;
        const cx = px * (width * 1.4) - width * 0.2;
        const cy = baseY + (rand() - 0.5) * 80 * scale;
        const rx = (180 + rand() * 190) * c.scale * scale;
        const ry = rx * 0.34;
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
        cg.addColorStop(0, hexToRgba(c.color, clamp(c.opacity * glowBoost, 0, 0.7)));
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  if (isVisible('grid') && scene.grid && (scene.archetype === 'matrix_grid' || scene.grid.opacity > 0.3)) {
    const g = scene.grid;
    const horizon = (g.horizonY / 100) * height;
    const accentHex = scene.palette[scene.palette.length - 1] || g.color;
    ctx.save();
    // Soft glowing horizon bloom
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const hBloom = ctx.createRadialGradient(
      width * 0.5,
      horizon,
      height * 0.01,
      width * 0.5,
      horizon,
      width * 0.48
    );
    hBloom.addColorStop(0, hexToRgba(accentHex, clamp(0.32 * glowBoost, 0, 0.72)));
    hBloom.addColorStop(0.38, hexToRgba(g.color, clamp(0.14 * glowBoost, 0, 0.4)));
    hBloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hBloom;
    ctx.fillRect(0, Math.max(0, horizon - height * 0.28), width, height * 0.56);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(g.color, clamp(g.opacity * glowBoost, 0, 0.92));
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    const vpX = width * (0.5 + Math.sin(phase) * 0.028);
    for (let i = -18; i <= 18; i++) {
      ctx.beginPath();
      ctx.moveTo(vpX, horizon);
      ctx.lineTo(vpX + i * g.spacing * 2.2 * scale, height);
      ctx.stroke();
    }
    const pulseP = (t * 2) % 1;
    for (let r = 0; r < 16; r++) {
      const p = (r + t) / 16;
      const y = horizon + Math.pow(p, 2.15) * (height - horizon);
      const nearPulse = Math.max(0, 1 - Math.abs(p - pulseP) * 7.5);
      ctx.strokeStyle = hexToRgba(
        nearPulse > 0.15 ? '#ffffff' : g.color,
        clamp((g.opacity * (0.55 + p * 0.45) + nearPulse * 0.48) * glowBoost, 0, 0.96)
      );
      ctx.lineWidth = Math.max(1, (1.2 + nearPulse * 2.2) * scale);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Crisp executive glowing horizon laser line + subtle vanishing-point core
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const hl = ctx.createLinearGradient(0, horizon, width, horizon);
    hl.addColorStop(0, 'rgba(0,0,0,0)');
    hl.addColorStop(0.28, hexToRgba(g.color, clamp(0.45 * glowBoost, 0, 0.85)));
    hl.addColorStop(0.5, hexToRgba('#ffffff', clamp(0.72 * glowBoost, 0, 0.98)));
    hl.addColorStop(0.72, hexToRgba(accentHex, clamp(0.45 * glowBoost, 0, 0.85)));
    hl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = hl;
    ctx.lineWidth = Math.max(1.5, 2.8 * scale);
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(width, horizon);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  if (isVisible('constellation') && scene.constellation && (scene.archetype === 'matrix_grid' || scene.archetype === 'dna')) {
    const cn = scene.constellation;
    const rand = seededRand(cn.seed);
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < cn.count; i++) {
      pts.push({
        x: rand() * width + Math.sin(phase + rand() * TWO_PI) * 0.03 * width,
        y: rand() * height + Math.cos(phase + rand() * TWO_PI) * 0.03 * height,
      });
    }
    const maxDist = (cn.connectDistPercent / 100) * Math.min(width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (d < maxDist) {
          ctx.strokeStyle = hexToRgba(cn.lineColor, clamp((1 - d / maxDist) * cn.opacity * 0.55 * glowBoost, 0, 0.9));
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }
    for (const pt of pts) {
      ctx.fillStyle = hexToRgba(cn.color, clamp(cn.opacity * glowBoost, 0, 1));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.2 * scale, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  if (isVisible('light_rays') && scene.lightRays && (['landscape', 'liquid_silk', 'leaves_petals'].includes(scene.archetype) || (referenceImage && visualMatch === 'exact'))) {
    const lr = scene.lightRays;
    const ox = (lr.originX / 100) * width;
    const oy = (lr.originY / 100) * height;
    const rayLen = Math.hypot(width, height) * 1.45;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < lr.count; i++) {
      const frac = lr.count === 1 ? 0.5 : i / (lr.count - 1);
      const sway = Math.sin(phase + i * 1.15) * lr.swayDeg;
      const ang = ((lr.angleDeg - lr.spreadDeg * 0.5 + frac * lr.spreadDeg + sway) * Math.PI) / 180;
      const halfSpread = lr.widthRatio * 0.26 * (0.75 + 0.25 * Math.cos(phase + i));
      const pulse = (0.58 + 0.42 * Math.sin(phase + i * 1.7)) * glowBoost;
      const rg = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * rayLen, oy + Math.sin(ang) * rayLen);
      rg.addColorStop(0, hexToRgba(lr.color, clamp(lr.opacity * pulse, 0, 0.8)));
      rg.addColorStop(0.55, hexToRgba(lr.color, clamp(lr.opacity * pulse * 0.32, 0, 0.5)));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(ang - halfSpread) * rayLen, oy + Math.sin(ang - halfSpread) * rayLen);
      ctx.lineTo(ox + Math.cos(ang + halfSpread) * rayLen, oy + Math.sin(ang + halfSpread) * rayLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (isVisible('rings') && scene.rings.length > 0 && ['matrix_grid', 'geometric', 'mandala'].includes(scene.archetype)) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const rg of scene.rings) {
      const cx = (rg.x / 100) * width;
      const cy = (rg.y / 100) * height;
      const arcRad = (rg.arcDegrees * Math.PI) / 180;
      ctx.strokeStyle = hexToRgba(rg.color, clamp(rg.opacity * glowBoost, 0, 0.95));
      ctx.lineWidth = Math.max(1, rg.thickness * scale);
      ctx.lineCap = 'round';
      for (let i = 0; i < rg.count; i++) {
        const radius =
          ((rg.baseRadiusPercent + i * rg.spacingPercent) / 100) *
          Math.min(width, height) *
          (1 + Math.sin(phase + i * 0.7) * rg.pulseAmount);
        const startAng = phase * rg.rotationCycles * (i % 2 === 0 ? 1 : -1) + i * 0.9;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, startAng, startAng + arcRad);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (isVisible('speed_burst') && scene.speedBurst && scene.archetype !== 'mandala' && scene.archetype !== 'rain' && !(scene.archetype === 'tunnel' && isParticleFrameTunnelScene(scene))) {
    const sb = scene.speedBurst;
    const rand = seededRand(sb.seed);
    const cx = (sb.centerX / 100) * width;
    const cy = (sb.centerY / 100) * height;
    const maxR = Math.hypot(width, height) * 0.72;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 0; i < sb.count; i++) {
      const ang = rand() * TWO_PI;
      const offset = (t + rand()) % 1;
      const innerR = Math.pow(offset, 1.35) * maxR * 0.85;
      const len = (0.08 + rand() * 0.22) * maxR * (0.4 + 0.6 * offset);
      const alpha = clamp(Math.sin(offset * Math.PI) * sb.opacity * glowBoost, 0, 1);
      if (alpha <= 0.01) continue;
      ctx.strokeStyle = hexToRgba(sb.color, alpha);
      ctx.lineWidth = Math.max(1, sb.thickness * (0.5 + rand()) * scale * (0.4 + offset));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
      ctx.lineTo(cx + Math.cos(ang) * (innerR + len), cy + Math.sin(ang) * (innerR + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  if (isVisible('mountains') && (!referenceImage || visualMatch !== 'exact') && ['landscape', 'aurora'].includes(scene.archetype)) {
    const rimAccent = scene.palette[scene.palette.length - 1] || '#fde68a';
    for (let mIdx = 0; mIdx < scene.mountains.length; mIdx++) {
      const m = scene.mountains[mIdx];
      const rand = seededRand(m.seed);
      const baseY = (m.yPercent / 100) * height;
      const h = (m.heightPercent / 100) * height;
      const swayX = Math.sin(phase) * m.driftX * 0.01 * width;
      ctx.save();
      const segs = m.peaks * 6;
      const spanW = width * 1.3;
      const offsets: number[] = [];
      const ridgePts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= segs; i++) offsets.push(rand());
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = -width * 0.15 + swayX + u * spanW;
        const ridge =
          Math.abs(Math.sin(u * Math.PI * m.peaks + m.seed)) * 0.72 +
          Math.sin(u * Math.PI * m.peaks * 2.1 + m.seed * 0.4) * 0.16 +
          offsets[i] * 0.12;
        ridgePts.push({ x, y: baseY - ridge * h });
      }

      // Aerial-perspective mist haze between mountain layers
      const mistGrad = ctx.createLinearGradient(0, baseY - h * 1.35, 0, baseY + h * 0.55);
      mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
      mistGrad.addColorStop(0.6, hexToRgba(rimAccent, clamp((0.12 - mIdx * 0.02) * glowBoost, 0.03, 0.2)));
      mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, Math.max(0, baseY - h * 1.35), width, h * 1.9);

      const mFill = ctx.createLinearGradient(0, baseY - h, 0, height);
      mFill.addColorStop(0, m.color);
      mFill.addColorStop(1, scene.palette[0] || m.color);
      ctx.fillStyle = mFill;
      ctx.beginPath();
      ctx.moveTo(-width * 0.15 + swayX, height);
      for (const pt of ridgePts) ctx.lineTo(pt.x, pt.y);
      ctx.lineTo(width * 1.2 + swayX, height);
      ctx.closePath();
      ctx.fill();

      // Subtle glowing rim light along mountain ridge crest
      ctx.strokeStyle = hexToRgba(rimAccent, clamp((0.26 - mIdx * 0.04) * glowBoost, 0.08, 0.42));
      ctx.lineWidth = Math.max(1, (2.1 - mIdx * 0.3) * scale);
      ctx.beginPath();
      ridgePts.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      if (m.trees) {
        ctx.fillStyle = scene.palette[0] || m.color;
        for (let i = 0; i < 28; i++) {
          const u = i / 28 + (rand() - 0.5) * 0.02;
          const tx = -width * 0.1 + swayX + u * (width * 1.2);
          const ridge =
            Math.abs(Math.sin(u * Math.PI * m.peaks + m.seed)) * 0.72 +
            Math.sin(u * Math.PI * m.peaks * 2.1 + m.seed * 0.4) * 0.16;
          const ty = baseY - ridge * h;
          const th = (18 + rand() * 34) * scale;
          const tw = th * 0.42;
          ctx.beginPath();
          ctx.moveTo(tx, ty - th);
          ctx.lineTo(tx - tw, ty + th * 0.18);
          ctx.lineTo(tx + tw, ty + th * 0.18);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  if (isVisible('waves') && scene.waves.length > 0 && ['liquid_silk', 'landscape', 'ocean'].includes(scene.archetype)) {
    const sheenColor = scene.palette[scene.palette.length - 1] || '#ffffff';
    for (const w of scene.waves) {
      const baseY = (w.yPercent / 100) * height;
      const amp = (w.amplitude / 100) * height;
      const step = Math.max(8, Math.round(width / 104));
      const pts: Array<{ x: number; y: number }> = [];
      for (let x = 0; x <= width + step; x += step) {
        const nx = x / width;
        const y =
          baseY +
          Math.sin(nx * TWO_PI * w.frequency + phase * w.cycles + w.phase * TWO_PI) * amp +
          Math.cos(nx * TWO_PI * (w.frequency * 0.5) - phase * w.cycles) * amp * 0.35;
        pts.push({ x, y });
      }
      ctx.save();
      ctx.beginPath();
      pts.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      if (w.fillToBottom) {
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        // Fast soft crest elevation shadow band for 3D silk separation
        if (scene.archetype === 'liquid_silk') {
          ctx.save();
          ctx.beginPath();
          pts.forEach((pt, i) => {
            const sy = pt.y - 6 * scale;
            if (i === 0) ctx.moveTo(pt.x, sy);
            else ctx.lineTo(pt.x, sy);
          });
          ctx.strokeStyle = hexToRgba(scene.palette[0] || '#020617', 0.28);
          ctx.lineWidth = Math.max(8, 22 * scale);
          ctx.stroke();
          ctx.restore();
        }
        const wg = ctx.createLinearGradient(0, baseY - amp, 0, Math.min(height, baseY + height * 0.44));
        const op = w.opacity * (referenceImage && visualMatch === 'exact' ? 0.32 : 1);
        wg.addColorStop(0, hexToRgba(w.color, clamp(op * 1.08, 0, 0.96)));
        wg.addColorStop(0.32, hexToRgba(w.color, clamp(op * 0.88, 0, 0.94)));
        wg.addColorStop(1, hexToRgba(scene.palette[0] || w.color, clamp(op * 0.78, 0, 0.94)));
        ctx.fillStyle = wg;
        ctx.fill();

        // Glossy metallic/satin silk crest specular highlights
        if (scene.archetype === 'liquid_silk') {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.beginPath();
          pts.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          // Soft outer satin glow band
          const bandGrad = ctx.createLinearGradient(0, 0, width, 0);
          bandGrad.addColorStop(0, 'rgba(255,255,255,0)');
          bandGrad.addColorStop(0.28, hexToRgba(sheenColor, clamp(0.22 * glowBoost, 0, 0.45)));
          bandGrad.addColorStop(0.55, hexToRgba('#ffffff', clamp(0.2 * glowBoost, 0, 0.4)));
          bandGrad.addColorStop(0.82, hexToRgba(sheenColor, clamp(0.16 * glowBoost, 0, 0.34)));
          bandGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = bandGrad;
          ctx.lineWidth = Math.max(4, 14 * scale);
          ctx.stroke();

          // Crisp rim specular filament
          const hg = ctx.createLinearGradient(0, 0, width, 0);
          hg.addColorStop(0, 'rgba(255,255,255,0)');
          hg.addColorStop(0.32, hexToRgba(sheenColor, clamp(0.58 * glowBoost, 0, 0.88)));
          hg.addColorStop(0.52, hexToRgba('#ffffff', clamp(0.52 * glowBoost, 0, 0.82)));
          hg.addColorStop(0.76, hexToRgba(sheenColor, clamp(0.35 * glowBoost, 0, 0.66)));
          hg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = hg;
          ctx.lineWidth = Math.max(1.2, 2.6 * scale);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = hexToRgba(w.color, clamp(w.opacity * glowBoost, 0, 1));
        ctx.lineWidth = Math.max(1, (w.strokeWidth ?? 3) * scale);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (isVisible('ribbons') && scene.ribbons.length > 0 && ['liquid_silk', 'matrix_grid'].includes(scene.archetype)) {
    for (const r of scene.ribbons) {
      const baseY = (r.yPercent / 100) * height;
      const amp = (r.amplitude / 100) * height;
      const step = Math.max(8, Math.round(width / 104));
      const rg = ctx.createLinearGradient(0, baseY - amp, width, baseY + amp);
      rg.addColorStop(0, hexToRgba(r.colorA, clamp(r.opacity * glowBoost, 0, 1)));
      rg.addColorStop(0.5, hexToRgba(r.colorB, clamp(r.opacity * glowBoost, 0, 1)));
      rg.addColorStop(1, hexToRgba(r.colorA, clamp(r.opacity * glowBoost, 0, 1)));
      const pts: Array<{ x: number; y: number }> = [];
      for (let x = 0; x <= width + step; x += step) {
        const nx = x / width;
        const y =
          baseY +
          Math.sin(nx * TWO_PI * r.frequency - phase + r.phase * TWO_PI) * amp +
          Math.sin(nx * TWO_PI * r.frequency * 2 + phase) * amp * 0.25;
        pts.push({ x, y });
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      if (r.glow) {
        ctx.globalCompositeOperation = 'screen';
        // Fast soft outer glow under-stroke instead of expensive 4K Gaussian blur
        ctx.strokeStyle = hexToRgba(r.colorB, clamp(r.opacity * 0.24 * glowBoost, 0, 0.5));
        ctx.lineWidth = Math.max(6, r.thickness * 3.1 * scale);
        ctx.stroke();
      }
      ctx.strokeStyle = rg;
      ctx.lineWidth = Math.max(1.5, r.thickness * scale);
      ctx.stroke();

      // Thin crisp core specular filament for 3D silk sheen
      if (r.thickness >= 2.2) {
        ctx.strokeStyle = hexToRgba('#ffffff', clamp(r.opacity * 0.36 * glowBoost, 0, 0.55));
        ctx.lineWidth = Math.max(0.8, r.thickness * 0.26 * scale);
        ctx.beginPath();
        pts.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y - r.thickness * 0.14 * scale);
          else ctx.lineTo(pt.x, pt.y - r.thickness * 0.14 * scale);
        });
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (isVisible('particles')) for (const ps of scene.particles) {
    const rand = seededRand(ps.seed);
    ctx.save();
    if (ps.kind === 'bokeh' || ps.kind === 'sparkle' || ps.kind === 'ember') {
      ctx.globalCompositeOperation = 'lighter';
    }
    for (let i = 0; i < ps.count; i++) {
      const x0 = rand();
      const y0 = rand();
      const sz = (ps.minSize + rand() * (ps.maxSize - ps.minSize)) * scale;
      const pOffset = rand();
      const twinkle = 0.48 + 0.52 * Math.sin(phase + pOffset * TWO_PI * 2);
      const px = (((x0 + t * ps.driftX + Math.sin(phase + pOffset * TWO_PI) * 0.02) % 1) + 1) % 1;
      const py = (((y0 + t * ps.driftY + Math.cos(phase + pOffset * TWO_PI) * 0.015) % 1) + 1) % 1;
      const cx = px * width;
      const cy = py * height;
      const alpha = clamp(ps.opacity * twinkle * glowBoost, 0, 1);

      if (ps.kind === 'bokeh') {
        const spriteKind: OpticalSpriteKind = i % 3 === 0 ? 'bokeh_ring' : 'bulb';
        drawOpticalSprite(ctx, ps.color, spriteKind, cx, cy, sz * (spriteKind === 'bokeh_ring' ? 1.15 : 1.0), alpha * (spriteKind === 'bokeh_ring' ? 0.65 : 0.85));
      } else if (ps.kind === 'sparkle') {
        drawOpticalSprite(ctx, ps.color, 'flare', cx, cy, sz * 1.45, alpha);
      } else if (ps.kind === 'ember') {
        drawOpticalSprite(ctx, ps.color, 'bulb', cx, cy, sz * 1.35, alpha);
      } else {
        ctx.fillStyle = hexToRgba(ps.color, alpha);
        ctx.beginPath();
        ctx.arc(cx, cy, sz * 0.5, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 5. Optional Safe Hero Focal Subject (boosts prompt alignment dramatically)
  if (isVisible('hero_subject') && scene.heroSubject && scene.heroSubject !== 'none' && (!referenceImage || visualMatch !== 'exact')) {
    renderHeroSubject(ctx, scene, width, height, t, phase, scale, glowBoost);
  }

  // 6. Clean Copy-Space Soft Dimming (when buyer needs text space on Left / Right / Center)
  if (isVisible('copy_space') && scene.copySpaceSide && scene.copySpaceSide !== 'none' && (!referenceImage || visualMatch !== 'exact')) {
    const bgHex = scene.palette[0] || '#020617';
    ctx.save();
    if (scene.copySpaceSide === 'left') {
      const cg = ctx.createLinearGradient(0, 0, width * 0.56, 0);
      cg.addColorStop(0, hexToRgba(bgHex, 0.72));
      cg.addColorStop(0.65, hexToRgba(bgHex, 0.34));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, width * 0.6, height);
    } else if (scene.copySpaceSide === 'right') {
      const cg = ctx.createLinearGradient(width, 0, width * 0.44, 0);
      cg.addColorStop(0, hexToRgba(bgHex, 0.72));
      cg.addColorStop(0.65, hexToRgba(bgHex, 0.34));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(width * 0.4, 0, width * 0.6, height);
    } else if (scene.copySpaceSide === 'center') {
      const cg = ctx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.min(width, height) * 0.46);
      cg.addColorStop(0, hexToRgba(bgHex, 0.56));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Anti-banding 4K Cinema Film Grain (varied per scene.seed so exports never share static grain)
  if (isVisible('grain_vignette')) {
    const effectiveGrain = clamp(scene.filmGrain * grainBoost, 0, 0.22);
    if (effectiveGrain > 0.004) {
      const tile = getGrainTileCanvas(scene.seed);
      if (tile) {
        const pattern = ctx.createPattern(tile, 'repeat');
        if (pattern) {
          ctx.save();
          ctx.globalAlpha = effectiveGrain;
          ctx.globalCompositeOperation = 'overlay';
          const shiftX = Math.floor(Math.sin(phase * 7 + (scene.seed % 19)) * 107);
          const shiftY = Math.floor(Math.cos(phase * 5 + (scene.seed % 23)) * 97);
          ctx.translate(shiftX, shiftY);
          ctx.fillStyle = pattern;
          ctx.fillRect(-shiftX, -shiftY, width, height);
          ctx.restore();
        }
      }
    }

    if (vigOpacity > 0.01) {
      const vigBase = scene.palette[0] || '#020610';
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.3,
        width * 0.5,
        height * 0.5,
        Math.hypot(width, height) * 0.58
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, hexToRgba(vigBase, vigOpacity));
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.restore();
}

export function renderMotionThumbnailDataUrl(
  scene: MotionScene,
  width = 320,
  height = 180,
  referenceImage?: HTMLImageElement | null,
  visualMatch: MotionVisualMatch = 'remix'
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  renderMotionFrame(ctx, scene, width, height, 0.25, referenceImage, visualMatch);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export const STARTER_MOTION_SCENES: Array<{ id: string; scene: MotionScene; prompt: string }> = [
  {
    id: 'starter-golden-valley',
    prompt: 'Golden hour misty mountain valley with warm glowing sun, drifting clouds and pines',
    scene: sanitizeMotionScene({
      title: 'Golden Hour Misty Valley',
      archetype: 'landscape',
      description: 'Warm sunset sky over layered mountain silhouettes with drifting mist and clouds.',
      style: 'parallax',
      palette: ['#2e1065', '#c2410c', '#fbbf24'],
      orb: { color: '#fef08a', glowColor: '#fb923c', x: 52, y: 42, radiusPercent: 13, pulseAmount: 0.08, driftX: 1, driftY: 0.6, opacity: 0.95 },
      clouds: [{ color: '#fed7aa', yPercent: 34, count: 6, scale: 1.2, opacity: 0.18, driftCycles: 1, seed: 22 }],
      lightRays: { color: '#fde68a', opacity: 0.18, count: 8, originX: 52, originY: 42, spreadDeg: 112, angleDeg: -26, swayDeg: 5, widthRatio: 0.085 },
      mountains: [
        { color: '#7c2d12', yPercent: 68, heightPercent: 20, peaks: 5, seed: 12, driftX: 0.7 },
        { color: '#431407', yPercent: 78, heightPercent: 17, peaks: 6, seed: 31, driftX: 1.4, trees: true },
        { color: '#1c0a04', yPercent: 88, heightPercent: 12, peaks: 7, seed: 55, driftX: 2.2, trees: true },
      ],
      particles: [{ kind: 'dust', color: '#fef3c7', count: 40, minSize: 2, maxSize: 7, opacity: 0.6, driftX: 1, driftY: -1, seed: 19 }],
    }),
  },
  {
    id: 'starter-neon-tunnel',
    prompt: 'Infinite 3D glowing neon hexagon portal tunnel rushing forward in hyperspace',
    scene: sanitizeMotionScene({
      title: 'Neon Hex Portal Tunnel',
      archetype: 'tunnel',
      polygonSides: 6,
      description: 'Hypnotic 3D zooming hexagonal portal tunnel with cyan and violet neon glow.',
      style: 'pulse',
      palette: ['#030712', '#a855f7', '#22d3ee'],
      vignetteOpacity: 0.48,
    }),
  },
  {
    id: 'starter-sacred-mandala',
    prompt: 'Rotating golden sacred geometry lotus mandala for Ramadan and luxury intros',
    scene: sanitizeMotionScene({
      title: 'Golden Sacred Mandala',
      archetype: 'mandala',
      polygonSides: 8,
      description: 'Symmetrical golden rotating lotus geometry with luminous ambient glow.',
      style: 'ambient',
      palette: ['#140802', '#b45309', '#fde047'],
      vignetteOpacity: 0.5,
      particles: [{ kind: 'sparkle', color: '#fef9c3', count: 28, minSize: 2, maxSize: 8, opacity: 0.7, driftX: 0, driftY: -1, seed: 44 }],
    }),
  },
  {
    id: 'starter-dna-helix',
    prompt: 'Medical 3D rotating glowing cyan DNA double helix strand for science backgrounds',
    scene: sanitizeMotionScene({
      title: '3D Glowing DNA Helix',
      archetype: 'dna',
      description: 'Rotating futuristic molecular DNA strand with connected base pairs and nodes.',
      style: 'smooth',
      palette: ['#020617', '#0284c7', '#2dd4bf'],
      constellation: { color: '#e0f2fe', lineColor: '#38bdf8', count: 22, connectDistPercent: 18, opacity: 0.35, seed: 91 },
    }),
  },
  {
    id: 'starter-ocean-caustics',
    prompt: 'Deep underwater turquoise ocean sunlight caustics with rising crystal bubbles',
    scene: sanitizeMotionScene({
      title: 'Ocean Sun Caustics',
      archetype: 'ocean',
      description: 'Sunlit underwater light rays with rippling surface caustics and rising bubbles.',
      style: 'smooth',
      palette: ['#041c2c', '#0e7490', '#67e8f9'],
      vignetteOpacity: 0.32,
    }),
  },
  {
    id: 'starter-aurora-night',
    prompt: 'Northern lights emerald aurora borealis curtains over snowy mountain night sky',
    scene: sanitizeMotionScene({
      title: 'Aurora Borealis Night',
      archetype: 'aurora',
      description: 'Shimmering vertical emerald and cyan aurora curtains under twinkling stars.',
      style: 'ambient',
      palette: ['#020617', '#0ea5e9', '#34d399'],
      stars: { color: '#f0f9ff', count: 130, opacity: 0.9, flareCount: 10, seed: 317 },
      mountains: [
        { color: '#0f172a', yPercent: 78, heightPercent: 14, peaks: 5, seed: 91, driftX: 0.6 },
        { color: '#020617', yPercent: 88, heightPercent: 10, peaks: 7, seed: 47, driftX: 1.2 },
      ],
      particles: [{ kind: 'snow', color: '#e0f2fe', count: 44, minSize: 2, maxSize: 6, opacity: 0.55, driftX: 1, driftY: 1, seed: 112 }],
    }),
  },
];

export const GOLD_LED_TUNNEL_PRESET: { id: string; scene: MotionScene; prompt: string } = {
  id: 'preset-gold-led-tunnel',
  prompt: 'Golden glowing LED particle bokeh rectangular frame tunnel zooming infinitely on pure black background for luxury awards stage',
  scene: sanitizeMotionScene({
    title: 'Golden LED Bokeh Particle Frame Tunnel',
    archetype: 'tunnel',
    layoutVariant: 0,
    polygonSides: 4,
    description:
      'Infinite 3D rectangular glowing golden LED bulb frame tunnel on pure black obsidian backdrop with soft f/1.4 bokeh rings for luxury awards stage.',
    style: 'smooth',
    palette: ['#000000', '#92400e', '#f59e0b', '#ffd966'],
    vignetteOpacity: 0.56,
    filmGrain: 0.015,
    cameraZoom: 0.02,
    cameraPanX: 0,
    cameraPanY: 0,
  }),
};

const LOCAL_PALETTE_KEYWORDS: Array<{ re: RegExp; colors: [string, string, string] }> = [
  { re: /\b(emerald|ramadan|eid|islamic|jade)\b|রমজান|ঈদ|সবুজ/i, colors: ['#022c22', '#047857', '#fbbf24'] },
  { re: /\b(gold|golden|luxury|champagne|amber|honey|brass|royal)\b|সোনালী|সোনালি/i, colors: ['#120a02', '#92400e', '#fde68a'] },
  { re: /\b(red|crimson|ruby|scarlet|valentine|love|blood|vermilion)\b|লাল/i, colors: ['#1f0409', '#be123c', '#fda4af'] },
  { re: /\b(pink|rose|magenta|sakura|cherry|blossom|pastel|peony|blush)\b|গোলাপি|গোলাপী|বসন্ত/i, colors: ['#23071d', '#db2777', '#fbcfe8'] },
  { re: /\b(purple|violet|lavender|indigo|synthwave|vaporwave|retrowave|amethyst|lilac)\b|বেগুনি/i, colors: ['#0c0524', '#6d28d9', '#e879f9'] },
  { re: /\b(aurora|northern lights|polar|nebula|milky way)\b/i, colors: ['#030b1c', '#0f766e', '#5eead4'] },
  { re: /\b(cyan|aqua|turquoise|teal|ocean|underwater|ice|winter|glacier|snow|frost|lagoon)\b|সমুদ্র|সাগর|তুষার|শীত/i, colors: ['#02131d', '#0284c7', '#67e8f9'] },
  { re: /\b(green|forest|rainforest|jungle|nature|leaf|leaves|botanical|mint|lime|meadow|sage)\b|জঙ্গল|বন/i, colors: ['#04170c', '#15803d', '#86efac'] },
  { re: /\b(orange|sunset|sunrise|golden hour|dawn|dusk|twilight|autumn|fire|flame|lava|warm|desert|dune)\b|সূর্যাস্ত|সূর্যোদয়|কমলা|শরৎ|আগুন|মরুভূমি/i, colors: ['#1c0b04', '#ea580c', '#fde047'] },
  { re: /\b(rain|rainy|monsoon|storm|drizzle|wet street|cyberpunk)\b|বৃষ্টি|বর্ষা/i, colors: ['#070b18', '#1e3a5f', '#38bdf8'] },
  { re: /\b(blue|navy|midnight|cosmos|galaxy|space|night|cyber|sapphire)\b|নীল|রাত|মহাকাশ/i, colors: ['#020617', '#1d4ed8', '#38bdf8'] },
  { re: /\b(white|silver|minimal|minimalist|pearl|marble|clean|cream|ivory|medical|hospital|daylight)\b|সাদা|রূপালী|সকাল/i, colors: ['#1e293b', '#64748b', '#f8fafc'] },
  { re: /\b(black|obsidian|monochrome|noir|dark|shadow)\b|কালো/i, colors: ['#020617', '#334155', '#e2e8f0'] },
  { re: /\b(copper|bronze|terracotta|rust|cinnamon|coffee|espresso)\b|বাদামী|তামাটে/i, colors: ['#180b06', '#9a3412', '#fdba74'] },
  { re: /\b(yellow|sun|solar|bright|lemon|citrine|sunny|saffron)\b|হলুদ|উজ্জ্বল/i, colors: ['#171303', '#ca8a04', '#fef08a'] },
  { re: /\b(coral|peach|salmon|tropical|flamingo|reef)\b/i, colors: ['#200b0c', '#e11d48', '#fdba74'] },
];

export interface LuxuryCommercialPalette {
  key: string;
  label: string;
  colors: [string, string, string, string];
  tags: string[];
}

export const LUXURY_COMMERCIAL_PALETTES: LuxuryCommercialPalette[] = [
  { key: 'obsidian-champagne', label: 'Obsidian & Champagne Gold', colors: ['#07080d', '#2b2419', '#a68246', '#f7e5b7'], tags: ['gold', 'luxury', 'black', 'corporate', 'elegant'] },
  { key: 'sovereign-navy-platinum', label: 'Sovereign Navy & Platinum', colors: ['#040d1e', '#102a56', '#3b82f6', '#dbeafe'], tags: ['blue', 'navy', 'corporate', 'business', 'finance'] },
  { key: 'private-emerald-brass', label: 'Emerald Bank & Warm Brass', colors: ['#021c17', '#065244', '#10b981', '#fde68a'], tags: ['emerald', 'green', 'gold', 'ramadan', 'wealth'] },
  { key: 'fintech-midnight-ice', label: 'Fintech Midnight & Ice Cyan', colors: ['#030816', '#0c2340', '#06b6d4', '#cffafe'], tags: ['cyan', 'tech', 'ai', 'fintech', 'blue'] },
  { key: 'velvet-plum-rosegold', label: 'Velvet Plum & Rose Gold', colors: ['#160918', '#4a1d4f', '#be185d', '#fecdd3'], tags: ['pink', 'rose', 'purple', 'beauty', 'luxury'] },
  { key: 'nordic-slate-copper', label: 'Nordic Slate & Brushed Copper', colors: ['#0d131a', '#263544', '#b45309', '#fed7aa'], tags: ['copper', 'bronze', 'slate', 'minimal', 'architecture'] },
  { key: 'royal-sapphire-aqua', label: 'Royal Sapphire & Electric Aqua', colors: ['#050b24', '#1d3b8b', '#0ea5e9', '#67e8f9'], tags: ['blue', 'sapphire', 'aqua', 'tech', 'modern'] },
  { key: 'titanium-amber', label: 'Titanium Graphite & Warm Amber', colors: ['#0c0d10', '#27272a', '#d97706', '#fef08a'], tags: ['amber', 'gold', 'industrial', 'black', 'energy'] },
  { key: 'burgundy-silk-gold', label: 'Burgundy Silk & Soft Gold', colors: ['#1a050b', '#6b122b', '#e11d48', '#fde68a'], tags: ['red', 'burgundy', 'gold', 'event', 'luxury'] },
  { key: 'deep-teal-coral', label: 'Deep Teal & Editorial Coral', colors: ['#041b20', '#0f5c66', '#f43f5e', '#fecdd3'], tags: ['teal', 'coral', 'creative', 'editorial', 'modern'] },
  { key: 'midnight-indigo-lilac', label: 'Midnight Indigo & Soft Lilac', colors: ['#0a071d', '#2e1f6e', '#7c3aed', '#e9d5ff'], tags: ['indigo', 'violet', 'purple', 'saas', 'future'] },
  { key: 'forest-sage-gold', label: 'Forest Moss & Sunlit Gold', colors: ['#061611', '#1b4332', '#52b788', '#fef3c7'], tags: ['green', 'forest', 'nature', 'eco', 'organic'] },
  { key: 'pearl-alabaster-slate', label: 'Pearl Alabaster & Cool Slate', colors: ['#eef2f6', '#cbd5e1', '#64748b', '#0f172a'], tags: ['white', 'minimal', 'clean', 'medical', 'business'] },
  { key: 'editorial-cream-sage', label: 'Editorial Cream & Sage', colors: ['#f5f1e8', '#d6d1be', '#6b8c73', '#2d4739'], tags: ['cream', 'beige', 'sage', 'minimal', 'wellness'] },
  { key: 'espresso-bronze-sand', label: 'Espresso Bronze & Warm Sand', colors: ['#140b07', '#4a2511', '#c27b48', '#f5dec9'], tags: ['brown', 'bronze', 'coffee', 'warm', 'craft'] },
  { key: 'glacier-steel-silver', label: 'Glacier Steel & Liquid Silver', colors: ['#0b1220', '#334155', '#94a3b8', '#f8fafc'], tags: ['silver', 'steel', 'corporate', 'minimal', 'tech'] },
  { key: 'crimson-obsidian', label: 'Crimson Pulse & Obsidian', colors: ['#130407', '#5c0c1c', '#dc2626', '#fca5a5'], tags: ['red', 'crimson', 'bold', 'promo', 'energy'] },
  { key: 'terracotta-sunset', label: 'Terracotta Dusk & Peach Glow', colors: ['#1d0b08', '#7c2d12', '#ea580c', '#ffedd5'], tags: ['orange', 'sunset', 'terracotta', 'warm', 'travel'] },
  { key: 'cobalt-electric-mint', label: 'Cobalt Executive & Mint', colors: ['#061029', '#1e40af', '#14b8a6', '#ccfbf1'], tags: ['cobalt', 'blue', 'mint', 'health', 'science'] },
  { key: 'amethyst-pearl', label: 'Smoked Amethyst & Pearl', colors: ['#12081c', '#4c1d95', '#a855f7', '#fae8ff'], tags: ['purple', 'amethyst', 'luxury', 'beauty', 'ai'] },
  { key: 'arctic-ocean-sky', label: 'Arctic Ocean & Luminous Sky', colors: ['#021324', '#0369a1', '#38bdf8', '#e0f2fe'], tags: ['ocean', 'water', 'blue', 'sky', 'calm'] },
  { key: 'charcoal-jade', label: 'Charcoal Executive & Jade', colors: ['#090f0e', '#1f3a36', '#059669', '#a7f3d0'], tags: ['jade', 'green', 'fintech', 'crypto', 'modern'] },
  { key: 'dusk-magenta-cyan', label: 'Dusk Magenta & Neon Cyan', colors: ['#12051f', '#831843', '#2563eb', '#67e8f9'], tags: ['neon', 'cyber', 'magenta', 'synthwave', 'night'] },
  { key: 'ivory-rosegold', label: 'Ivory Silk & Soft Rose Gold', colors: ['#faf4f0', '#e8d5cc', '#c98a7a', '#6b4238'], tags: ['white', 'pink', 'rose', 'wedding', 'minimal'] },
  { key: 'solar-marigold-cream', label: 'Solar Marigold & Warm Cream', colors: ['#fff7e6', '#fde1a3', '#ea580c', '#7c2d12'], tags: ['yellow', 'orange', 'sunny', 'warm', 'editorial'] },
  { key: 'sky-cerulean-pearl', label: 'Sky Cerulean & Pearl Mist', colors: ['#eaf6ff', '#b6e0fe', '#0284c7', '#0c4a6e'], tags: ['sky', 'blue', 'daylight', 'cloud', 'clean'] },
  { key: 'botanical-matcha-linen', label: 'Botanical Matcha & Linen', colors: ['#f2f5ec', '#cfe1b9', '#588157', '#263a29'], tags: ['green', 'matcha', 'organic', 'nature', 'fresh'] },
  { key: 'blush-peony-champagne', label: 'Blush Peony & Champagne', colors: ['#fff1f4', '#f7cbd6', '#db2777', '#6d1b3f'], tags: ['pink', 'pastel', 'beauty', 'floral', 'soft'] },
  { key: 'cobalt-tangerine-pop', label: 'Cobalt Pop & Tangerine', colors: ['#1025a1', '#2563eb', '#f97316', '#fff7ed'], tags: ['cobalt', 'orange', 'vibrant', 'creative', 'bold'] },
  { key: 'lavender-mist-indigo', label: 'Lavender Mist & Soft Indigo', colors: ['#f3effd', '#d8cbfc', '#7c3aed', '#2e1065'], tags: ['lavender', 'purple', 'pastel', 'saas', 'dreamy'] },
  { key: 'mediterranean-clay-teal', label: 'Mediterranean Clay & Teal', colors: ['#f6ede4', '#e07a5f', '#2a9d8f', '#1d3557'], tags: ['terracotta', 'teal', 'travel', 'editorial', 'summer'] },
  { key: 'glacial-mint-silver', label: 'Glacial Mint & Clean Silver', colors: ['#ebfbf7', '#99f6e4', '#0d9488', '#134e4a'], tags: ['mint', 'medical', 'clean', 'wellness', 'fresh'] },
  { key: 'saffron-sand-espresso', label: 'Saffron Glow & Warm Sand', colors: ['#f7e8d0', '#e9a23b', '#9a3412', '#2f1810'], tags: ['saffron', 'amber', 'sand', 'desert', 'warm'] },
  { key: 'aurora-lime-violet', label: 'Electric Lime & Vivid Violet', colors: ['#1e1b4b', '#6d28d9', '#84cc16', '#ecfccb'], tags: ['lime', 'violet', 'neon', 'energy', 'future'] },
  { key: 'crimson-ivory-gallery', label: 'Gallery Ivory & Vermilion', colors: ['#faf7f2', '#e5dfd3', '#dc2626', '#1c1917'], tags: ['red', 'ivory', 'gallery', 'fashion', 'minimal'] },
  { key: 'ocean-turquoise-coral', label: 'Lagoon Turquoise & Coral', colors: ['#064e63', '#06b6d4', '#fb7185', '#fff1f2'], tags: ['turquoise', 'coral', 'ocean', 'summer', 'vibrant'] },
];

export function paletteFamilyKey(palette: string[]): string {
  return palette
    .slice(0, 4)
    .map((h) => h.trim().toLowerCase())
    .join('|');
}

export function pickLuxuryCommercialPalette(
  prompt: string,
  seed: number,
  avoidPaletteKeys: string[] = []
): [string, string, string, string] {
  const rand = seededRand(seed + 4129);
  const lower = prompt.toLowerCase();
  const blocked = new Set(avoidPaletteKeys.map((k) => k.toLowerCase()));

  // Check explicit user color keywords first so prompt fidelity remains high
  const hits = LOCAL_PALETTE_KEYWORDS.filter((entry) => entry.re.test(prompt));
  if (hits.length > 0) {
    // Also check curated luxury palettes matching those color tags
    const matchingLuxury = LUXURY_COMMERCIAL_PALETTES.filter(
      (p) =>
        !blocked.has(p.key) &&
        !blocked.has(paletteFamilyKey(p.colors)) &&
        p.tags.some((tag) => lower.includes(tag))
    );
    if (matchingLuxury.length > 0 && rand() > 0.32) {
      const picked = matchingLuxury[Math.floor(rand() * matchingLuxury.length)];
      const j = (rand() - 0.5) * 34;
      const a = (rand() - 0.5) * 42;
      const s = (rand() - 0.5) * 0.14;
      return [
        shiftHexColor(picked.colors[0], j * 0.35, s * 0.4, (rand() - 0.5) * 0.04),
        shiftHexColor(picked.colors[1], j * 0.8, s, (rand() - 0.5) * 0.06),
        shiftHexColor(picked.colors[2], a, s * 0.7, (rand() - 0.5) * 0.06),
        shiftHexColor(picked.colors[3], a * 0.55, s * 0.4, (rand() - 0.5) * 0.04),
      ];
    }

    const base = hits[0].colors;
    const secondary = hits.length > 1 ? hits[1].colors : null;
    // Wide golden-angle inspired nuance so two "gold" or "blue" prompts feel unmistakably distinct
    const hueJitter = (rand() - 0.5) * 62;
    const accentShift = ((seed % 7) - 3) * 26 + (rand() - 0.5) * 34;
    const satShift = (rand() - 0.5) * 0.2;
    const lumShift = (rand() - 0.5) * 0.09;

    const c0 = shiftHexColor(base[0], hueJitter * 0.45, satShift * 0.5, lumShift * 0.4);
    const c1 = shiftHexColor(base[1], hueJitter, satShift, lumShift);
    const c2 = secondary
      ? shiftHexColor(secondary[1], accentShift * 0.65, satShift * 0.6, 0.04)
      : shiftHexColor(base[1], 48 + accentShift, Math.max(-0.08, satShift), 0.14);
    const c3 = secondary
      ? shiftHexColor(secondary[2], accentShift * 0.5, 0.04, 0)
      : shiftHexColor(base[2], hueJitter * 0.65 + accentShift * 0.45, satShift * 0.4, lumShift * 0.4);
    return [c0, c1, c2, c3];
  }

  // Extract blocked hues/luminances from any hex-based paletteFamilyKey entries
  const blockedHues: Array<{ midH: number; accH: number; baseL: number }> = [];
  for (const rawKey of avoidPaletteKeys) {
    if (!rawKey.includes('|')) continue;
    const parts = rawKey.split('|').map((s) => (s.length === 5 ? `${s}88` : s));
    if (parts.length >= 4 && parts.every((p) => /^#[0-9a-f]{6}$/i.test(p))) {
      const midHsl = hexToHsl(parts[1]);
      const accHsl = hexToHsl(parts[2]);
      const baseHsl = hexToHsl(parts[0]);
      blockedHues.push({ midH: midHsl.h, accH: accHsl.h, baseL: baseHsl.l });
    }
  }
  const hueDist = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const lastBaseL = blockedHues.length > 0 ? blockedHues[0].baseL : null;
  const polarityBucket = (l: number): 'dark' | 'mid' | 'light' =>
    l < 0.28 ? 'dark' : l > 0.72 ? 'light' : 'mid';
  const lastPolarity = lastBaseL !== null ? polarityBucket(lastBaseL) : null;

  const minDistanceToBlocked = (colors: [string, string, string, string]): number => {
    if (blockedHues.length === 0) return 999;
    const m = hexToHsl(colors[1]);
    const a = hexToHsl(colors[2]);
    const b = hexToHsl(colors[0]);
    let worst = 999;
    for (let idx = 0; idx < blockedHues.length; idx++) {
      const bh = blockedHues[idx];
      const mh = hueDist(m.h, bh.midH);
      const ah = hueDist(a.h, bh.accH);
      let d =
        (mh / 180) * 0.55 +
        (ah / 180) * 0.4 +
        Math.abs(b.l - bh.baseL) * 0.48;
      // Avoid repeating the same hue family (e.g. dark blue followed by sky blue)
      if (mh < 38) d *= 0.45;
      if (d < worst) worst = d;
    }
    // Reward alternating brightness polarity (dark vs midtone vs light)
    if (lastPolarity && polarityBucket(b.l) === lastPolarity) {
      worst *= 0.8;
    }
    return worst;
  };

  // No explicit color in prompt: use farthest-point selection across ALL 36 palettes
  // (dark cinema, bright daylight, pastel editorial, vivid color-blocking) so consecutive
  // prompts NEVER collapse into the same dark navy/obsidian look!
  const keyFree = LUXURY_COMMERCIAL_PALETTES.filter(
    (p) => !blocked.has(p.key) && !blocked.has(paletteFamilyKey(p.colors))
  );
  const candidates = keyFree.length > 0 ? keyFree : LUXURY_COMMERCIAL_PALETTES;
  const picked =
    blockedHues.length === 0
      ? candidates[Math.abs(seed + Math.floor(rand() * candidates.length)) % candidates.length]
      : candidates
          .map((p) => ({ p, d: minDistanceToBlocked(p.colors) }))
          .sort((x, y) => y.d - x.d)
          .slice(0, Math.min(4, candidates.length))[Math.abs(seed) % Math.min(4, candidates.length)].p;
  const hueNuance = (rand() - 0.5) * 26;
  const secNuance = (rand() - 0.5) * 34;
  const satNuance = (rand() - 0.5) * 0.1;
  return [
    shiftHexColor(picked.colors[0], hueNuance * 0.4, satNuance * 0.4, (rand() - 0.5) * 0.04),
    shiftHexColor(picked.colors[1], hueNuance, satNuance, (rand() - 0.5) * 0.06),
    shiftHexColor(picked.colors[2], secNuance, satNuance * 0.6, (rand() - 0.5) * 0.06),
    shiftHexColor(picked.colors[3], secNuance * 0.5, satNuance * 0.3, (rand() - 0.5) * 0.04),
  ];
}

export function mixUserEntropySeed(prompt: string, entropySalt = '', nonce?: number): number {
  const combined = `${prompt.trim().toLowerCase()}|${entropySalt}|${nonce ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < combined.length; i++) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  if (typeof nonce === 'number' && Number.isFinite(nonce)) {
    h ^= Math.floor(nonce);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
  }
  return (Math.abs(h) % 900_000) + 1000;
}

function deriveUniquePaletteFromPrompt(
  prompt: string,
  seed: number,
  avoidPaletteKeys: string[] = []
): string[] {
  return pickLuxuryCommercialPalette(prompt, seed, avoidPaletteKeys);
}

export interface MotionImageCue {
  focalX?: number;
  focalY?: number;
  orientationFlow?: 'horizontal' | 'vertical' | 'radial' | 'diagonal';
  horizonRatio?: number;
  brightnessMood?: string;
  saturationMood?: string;
  colorTemp?: string;
  edgeDensity?: 'low' | 'medium' | 'high';
  suggestedArchetype?: MotionArchetype;
  suggestedCopySpace?: CopySpaceSide;
  motionEnergy?: 'calm' | 'balanced' | 'dynamic';
}

export function buildLocalMotionSceneFromPrompt(params: {
  prompt: string;
  motionStyle: MotionStyle;
  archetypePreference?: MotionArchetype | 'auto';
  heroSubjectPreference?: MotionHeroSubject | 'auto';
  copySpaceSide?: CopySpaceSide | 'auto';
  avoidArchetypes?: MotionArchetype[];
  avoidPaletteKeys?: string[];
  avoidLayoutVariants?: number[];
  nonce?: number;
  entropySalt?: string;
  customPalette?: string[];
  imageCue?: MotionImageCue;
  isExactImageMatch?: boolean;
}): MotionScene {
  const cleanPrompt = params.prompt.trim();
  const seed = mixUserEntropySeed(cleanPrompt, params.entropySalt || '', params.nonce);
  const rand = seededRand(seed + 137);
  const cue = params.imageCue;

  const hasExplicitPrompt = hasExplicitPromptArchetype(cleanPrompt);
  const lockedByPreference = Boolean(params.archetypePreference && params.archetypePreference !== 'auto');

  let archetype: MotionArchetype = lockedByPreference
    ? (params.archetypePreference as MotionArchetype)
    : hasExplicitPrompt
      ? detectArchetypeFromText(cleanPrompt, seed)
      : cue?.suggestedArchetype
        ? cue.suggestedArchetype
        : detectArchetypeFromText(cleanPrompt, seed);

  // Strict anti-similar rotation: NEVER allow two consecutive or recent prompts to collapse
  // onto the same archetype unless the user explicitly locked an archetype in the dropdown
  // or named an exact hero subject (and even then layout/camera/palette rotate strictly).
  const blockedArchSet = new Set<MotionArchetype>(params.avoidArchetypes || []);
  const freeArchetypes = ALL_MOTION_ARCHETYPES.filter((a) => !blockedArchSet.has(a));
  if (!lockedByPreference && !cue?.suggestedArchetype && !hasExplicitPrompt) {
    if (blockedArchSet.has(archetype) && freeArchetypes.length > 0) {
      archetype = freeArchetypes[Math.abs(seed + Math.floor(rand() * freeArchetypes.length)) % freeArchetypes.length];
    } else if (freeArchetypes.length > 0 && rand() > 0.15) {
      archetype = freeArchetypes[Math.abs(seed + Math.floor(rand() * freeArchetypes.length)) % freeArchetypes.length];
    }
  }

  const heroSubject: MotionHeroSubject =
    params.isExactImageMatch
      ? 'none'
      : params.heroSubjectPreference && params.heroSubjectPreference !== 'auto'
        ? params.heroSubjectPreference
        : detectHeroSubjectFromText(cleanPrompt);

  const detectedCopySpace = detectCopySpaceFromText(cleanPrompt);
  const copySpaceSide: CopySpaceSide =
    params.copySpaceSide && params.copySpaceSide !== 'auto'
      ? params.copySpaceSide
      : detectedCopySpace !== 'none'
        ? detectedCopySpace
        : cue?.suggestedCopySpace && cue.suggestedCopySpace !== 'none'
          ? cue.suggestedCopySpace
          : 'none';

  const palette =
    params.customPalette && params.customPalette.length >= 2
      ? params.customPalette.slice(0, 4).map((hex, idx) =>
          shiftHexColor(
            hex,
            (rand() - 0.5) * (idx === 0 ? 12 : 24),
            (rand() - 0.5) * 0.08,
            idx === params.customPalette!.length - 1 ? 0.05 : 0
          )
        )
      : deriveUniquePaletteFromPrompt(cleanPrompt, seed, params.avoidPaletteKeys);

  // Ensure rich 4-stop palette even if reference image had only 2–3 dominant colors
  while (palette.length < 4) {
    palette.push(
      shiftHexColor(
        palette[palette.length - 1] || '#38bdf8',
        26 * palette.length,
        0.06,
        palette.length === 3 ? 0.14 : -0.06
      )
    );
  }

  const blockedVariants = new Set(params.avoidLayoutVariants || []);
  const freeVariants = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => !blockedVariants.has(v));
  const layoutVariant =
    freeVariants.length > 0
      ? freeVariants[Math.abs(seed + Math.floor(rand() * freeVariants.length)) % freeVariants.length]
      : Math.floor(rand() * 8) % 8;
  const rollMagnitude = cue?.motionEnergy === 'calm' ? 6 : cue?.motionEnergy === 'dynamic' ? 14 : 11;
  const cameraRollDeg = (rand() - 0.5) * rollMagnitude;
  const secondaryHueShiftDeg = (rand() - 0.5) * (cue ? 36 : 56);
  const depthLayers = cue?.edgeDensity === 'high' ? 4 : cue?.edgeDensity === 'low' ? 2 : 2 + (Math.floor(rand() * 3) % 3);
  const accent = palette[palette.length - 1] || '#38bdf8';
  const mid = palette[Math.floor(palette.length / 2)] || '#1e40af';
  const midAlt = palette[1] || mid;

  const words = cleanPrompt
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  const titleBase =
    words.length > 0
      ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
      : ARCHETYPE_LABELS[archetype];
  const title = titleBase.slice(0, 48);

  const matchedElements: string[] = [ARCHETYPE_LABELS[archetype]];
  if (heroSubject !== 'none') matchedElements.push(HERO_SUBJECT_LABELS[heroSubject]);
  if (copySpaceSide !== 'none') matchedElements.push(COPY_SPACE_LABELS[copySpaceSide]);
  matchedElements.push('Unique Seed', 'Seamless 4K Loop');

  const blobCount = 2 + Math.floor(rand() * 4);
  const meshBlobs: MotionMeshBlob[] = Array.from({ length: blobCount }, (_, idx) => ({
    color: palette[(idx + 1) % palette.length],
    x: 10 + rand() * 80,
    y: 12 + rand() * 76,
    radiusPercent: 22 + rand() * 38,
    opacity: 0.2 + rand() * 0.34,
    orbitX: 5 + rand() * 16,
    orbitY: 4 + rand() * 14,
    phase: rand(),
    cycles: rand() > 0.65 ? 2 : 1,
  }));

  const particleKinds: MotionParticleSystem['kind'][] =
    archetype === 'fireworks'
      ? ['sparkle', 'ember']
      : archetype === 'ocean'
        ? ['bokeh', 'dust']
        : archetype === 'leaves_petals'
          ? ['dust', 'bokeh']
          : archetype === 'aurora'
            ? ['snow', 'sparkle', 'dust']
            : archetype === 'liquid_silk'
              ? ['bokeh', 'sparkle', 'dust']
              : ['dust', 'bokeh', 'sparkle', 'ember'];
  const pKind = particleKinds[Math.floor(rand() * particleKinds.length)];
  const particles: MotionParticleSystem[] = [
    {
      kind: pKind,
      color: rand() > 0.45 ? accent : mid,
      count: 22 + Math.floor(rand() * 60),
      minSize: pKind === 'bokeh' ? 5 + rand() * 10 : 1.5 + rand() * 2.5,
      maxSize: pKind === 'bokeh' ? 24 + rand() * 52 : 5 + rand() * 10,
      opacity: 0.25 + rand() * 0.45,
      driftX: Math.round((rand() - 0.5) * 4) || 1,
      driftY: pKind === 'snow' ? 1 : rand() > 0.4 ? -1 : 1,
      seed: seed + 307 + Math.floor(rand() * 997),
    },
  ];
  if (depthLayers >= 3) {
    particles.push({
      kind: pKind === 'dust' ? 'sparkle' : 'dust',
      color: palette[palette.length - 1],
      count: 14 + Math.floor(rand() * 34),
      minSize: 1.5 + rand() * 2,
      maxSize: 4 + rand() * 6,
      opacity: 0.2 + rand() * 0.35,
      driftX: -particles[0].driftX,
      driftY: particles[0].driftY,
      seed: seed + 911 + Math.floor(rand() * 997),
    });
  }

  const waves: MotionWaveLayer[] = [];
  const ribbons: MotionRibbonLayer[] = [];
  const mountains: MotionMountainLayer[] = [];
  const clouds: MotionCloudLayer[] = [];
  const rings: MotionRingLayer[] = [];
  let orb: MotionOrb | null = null;
  let stars: MotionStarfield | null = null;
  let lightRays: MotionLightRay | null = null;
  let grid: MotionGrid | null = null;
  let constellation: MotionConstellation | null = null;
  let speedBurst: MotionSpeedBurst | null = null;

  if (archetype === 'landscape') {
    const mLayers = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < mLayers; i++) {
      mountains.push({
        color: i === mLayers - 1 ? palette[0] : palette[Math.min(i + 1, palette.length - 1)],
        yPercent: 56 + i * (28 / Math.max(1, mLayers)) + (rand() - 0.5) * 6,
        heightPercent: 12 + (mLayers - i) * 5 + rand() * 7,
        peaks: 3 + Math.floor(rand() * 7),
        seed: seed + 41 + i * 97,
        driftX: 0.5 + i * 0.9 + rand() * 0.6,
        trees: i === mLayers - 1 && rand() > 0.35,
      });
    }
    orb = {
      color: shiftHexColor(accent, (rand() - 0.5) * 20, 0, 0.14),
      glowColor: accent,
      x: 18 + rand() * 64,
      y: 22 + rand() * 28,
      radiusPercent: 7 + rand() * 11,
      pulseAmount: 0.04 + rand() * 0.09,
      driftX: (rand() - 0.5) * 3,
      driftY: (rand() - 0.5) * 2,
      opacity: 0.8 + rand() * 0.18,
    };
    clouds.push({
      color: accent,
      yPercent: 20 + rand() * 30,
      count: 3 + Math.floor(rand() * 7),
      scale: 0.75 + rand() * 1.15,
      opacity: 0.1 + rand() * 0.22,
      driftCycles: rand() > 0.5 ? 1 : -1,
      seed: seed + 173,
    });
    if (rand() > 0.25) {
      lightRays = {
        color: accent,
        opacity: 0.14 + rand() * 0.22,
        count: 4 + Math.floor(rand() * 9),
        originX: orb.x,
        originY: Math.max(-5, orb.y - 12),
        spreadDeg: 45 + rand() * 85,
        angleDeg: 55 + rand() * 70,
        swayDeg: 3 + rand() * 12,
        widthRatio: 0.04 + rand() * 0.09,
      };
    }
  } else if (archetype === 'matrix_grid') {
    grid = {
      color: accent,
      opacity: 0.32 + rand() * 0.3,
      horizonY: 42 + rand() * 28,
      perspective: true,
      spacing: 38 + rand() * 64,
    };
    constellation = {
      color: shiftHexColor(accent, 20, 0, 0.2),
      lineColor: mid,
      count: 16 + Math.floor(rand() * 30),
      connectDistPercent: 12 + rand() * 14,
      opacity: 0.28 + rand() * 0.42,
      seed: seed + 521,
    };
    if (rand() > 0.45) {
      ribbons.push({
        colorA: mid,
        colorB: accent,
        opacity: 0.35 + rand() * 0.35,
        yPercent: 28 + rand() * 24,
        amplitude: 5 + rand() * 12,
        thickness: 2 + rand() * 5,
        frequency: 1 + rand() * 2.5,
        phase: rand(),
        glow: true,
      });
    }
    if (rand() > 0.5) {
      rings.push({
        color: accent,
        x: 24 + rand() * 52,
        y: grid.horizonY - 6 + rand() * 10,
        count: 2 + Math.floor(rand() * 5),
        baseRadiusPercent: 8 + rand() * 12,
        spacingPercent: 4 + rand() * 6,
        thickness: 1.5 + rand() * 3,
        opacity: 0.22 + rand() * 0.32,
        arcDegrees: 140 + rand() * 210,
        pulseAmount: 0.03 + rand() * 0.08,
        rotationCycles: rand() > 0.5 ? 1 : -1,
      });
    }
  } else if (archetype === 'liquid_silk') {
    const waveCount = 2 + Math.floor(rand() * 4);
    for (let i = 0; i < waveCount; i++) {
      waves.push({
        color: palette[(i + 1) % palette.length],
        opacity: 0.26 + rand() * 0.42,
        yPercent: 24 + i * (58 / waveCount) + (rand() - 0.5) * 10,
        amplitude: 4 + rand() * 13,
        frequency: 0.8 + rand() * 2.6,
        phase: rand(),
        cycles: rand() > 0.72 ? 2 : 1,
        fillToBottom: i >= Math.floor(waveCount / 2) || rand() > 0.35,
        strokeWidth: 2 + rand() * 6,
      });
    }
    const ribbonCount = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < ribbonCount; i++) {
      ribbons.push({
        colorA: midAlt,
        colorB: accent,
        opacity: 0.38 + rand() * 0.44,
        yPercent: 18 + rand() * 64,
        amplitude: 6 + rand() * 18,
        thickness: 2.5 + rand() * 10,
        frequency: 0.9 + rand() * 2.2,
        phase: rand(),
        glow: true,
      });
    }
    if (rand() > 0.35) {
      lightRays = {
        color: accent,
        opacity: 0.12 + rand() * 0.2,
        count: 4 + Math.floor(rand() * 7),
        originX: rand() > 0.5 ? -5 + rand() * 35 : 70 + rand() * 35,
        originY: -12 + rand() * 25,
        spreadDeg: 40 + rand() * 80,
        angleDeg: 35 + rand() * 110,
        swayDeg: 4 + rand() * 12,
        widthRatio: 0.04 + rand() * 0.09,
      };
    }
  } else if (archetype === 'aurora') {
    stars = {
      color: shiftHexColor(accent, 0, -0.35, 0.2),
      count: 65 + Math.floor(rand() * 110),
      opacity: 0.65 + rand() * 0.3,
      flareCount: 3 + Math.floor(rand() * 12),
      seed: seed + 61,
    };
    if (rand() > 0.4) {
      mountains.push({
        color: palette[0],
        yPercent: 78 + rand() * 12,
        heightPercent: 10 + rand() * 14,
        peaks: 3 + Math.floor(rand() * 6),
        seed: seed + 257,
        driftX: 0.8 + rand() * 1.1,
        trees: rand() > 0.45,
      });
    }
  } else if (archetype === 'fireworks') {
    stars = {
      color: shiftHexColor(accent, 15, -0.25, 0.18),
      count: 40 + Math.floor(rand() * 75),
      opacity: 0.45 + rand() * 0.4,
      flareCount: 2 + Math.floor(rand() * 7),
      seed: seed + 83,
    };
  } else if (archetype === 'tunnel' && rand() > 0.55) {
    speedBurst = {
      color: accent,
      count: 18 + Math.floor(rand() * 34),
      centerX: 32 + rand() * 36,
      centerY: 32 + rand() * 36,
      opacity: 0.22 + rand() * 0.36,
      thickness: 1.5 + rand() * 3.5,
      seed: seed + 443,
    };
  } else if (archetype === 'geometric' && rand() > 0.4) {
    rings.push({
      color: accent,
      x: 22 + rand() * 56,
      y: 22 + rand() * 56,
      count: 2 + Math.floor(rand() * 5),
      baseRadiusPercent: 10 + rand() * 18,
      spacingPercent: 4 + rand() * 8,
      thickness: 1.4 + rand() * 3.2,
      opacity: 0.18 + rand() * 0.34,
      arcDegrees: 110 + rand() * 230,
      pulseAmount: 0.03 + rand() * 0.09,
      rotationCycles: rand() > 0.5 ? 1 : -1,
    });
  } else if (archetype === 'leaves_petals' && rand() > 0.4) {
    lightRays = {
      color: accent,
      opacity: 0.1 + rand() * 0.18,
      count: 4 + Math.floor(rand() * 6),
      originX: rand() > 0.5 ? 10 + rand() * 25 : 65 + rand() * 25,
      originY: -10,
      spreadDeg: 45 + rand() * 70,
      angleDeg: 55 + rand() * 70,
      swayDeg: 4 + rand() * 10,
      widthRatio: 0.04 + rand() * 0.08,
    };
  } else if (archetype === 'ocean' && rand() > 0.45) {
    waves.push({
      color: mid,
      opacity: 0.2 + rand() * 0.28,
      yPercent: 78 + rand() * 14,
      amplitude: 2.5 + rand() * 6,
      frequency: 1.2 + rand() * 2.2,
      phase: rand(),
      cycles: 1,
      fillToBottom: true,
    });
  } else if (archetype === 'dna' && rand() > 0.4) {
    constellation = {
      color: accent,
      lineColor: mid,
      count: 14 + Math.floor(rand() * 20),
      connectDistPercent: 12 + rand() * 12,
      opacity: 0.2 + rand() * 0.28,
      seed: seed + 733,
    };
  }

  // Guarantee cinematic light rays & depth bokeh for Exact Match reference photos
  if (params.isExactImageMatch && !lightRays) {
    lightRays = {
      color: accent,
      opacity: 0.14 + rand() * 0.12,
      count: 4 + Math.floor(rand() * 4),
      originX: cue?.focalX ?? 20 + rand() * 60,
      originY: Math.max(-8, (cue?.focalY ?? 15) - 24),
      spreadDeg: 52 + rand() * 42,
      angleDeg: 62 + rand() * 54,
      swayDeg: 6 + rand() * 8,
      widthRatio: 0.05 + rand() * 0.06,
    };
  }

  const focalXBase =
    typeof cue?.focalX === 'number' && Number.isFinite(cue.focalX)
      ? clamp(cue.focalX + (rand() - 0.5) * 12, 16, 84)
      : 24 + rand() * 52;
  const focalYBase =
    typeof cue?.focalY === 'number' && Number.isFinite(cue.focalY)
      ? clamp(cue.focalY + (rand() - 0.5) * 10, 18, 82)
      : 28 + rand() * 44;

  const fidelityScore =
    lockedByPreference || hasExplicitPrompt
      ? 91 + (seed % 7)
      : cue?.suggestedArchetype
        ? 88 + (seed % 8)
        : 84 + (seed % 9);

  if (cue?.suggestedArchetype) {
    matchedElements.splice(1, 0, 'Image Structure Match');
  }

  const rawScene = sanitizeMotionScene(
    {
      title,
      description: cue
        ? `Stock-safe unique 4K motion remix inspired by reference image structure (${cue.orientationFlow || 'balanced'}) and palette.`
        : `Seamless 4K looping motion scene generated uniquely for: ${cleanPrompt.slice(0, 120)}.`,
      archetype,
      heroSubject,
      copySpaceSide,
      focalX: computeFocalXForCopySpace(copySpaceSide, focalXBase),
      focalY: focalYBase,
      focalScale: 0.78 + rand() * 0.54,
      promptMatchScore: fidelityScore,
      matchedElements: matchedElements.slice(0, 5),
      seed,
      layoutVariant,
      cameraRollDeg,
      secondaryHueShiftDeg,
      depthLayers,
      polygonSides: 3 + (Math.floor(rand() * 9) % 9),
      directionAngleDeg: Math.floor(rand() * 360) - 180,
      backgroundAngleDeg:
        cue?.orientationFlow === 'horizontal'
          ? (rand() > 0.5 ? 90 : 270) + Math.floor((rand() - 0.5) * 32)
          : cue?.orientationFlow === 'vertical'
            ? (rand() > 0.5 ? 0 : 180) + Math.floor((rand() - 0.5) * 32)
            : Math.floor(rand() * 360),
      style: params.motionStyle,
      palette,
      vignetteOpacity:
        cue?.brightnessMood === 'bright airy'
          ? 0.14 + rand() * 0.14
          : cue?.brightnessMood === 'moody dark'
            ? 0.34 + rand() * 0.2
            : 0.22 + rand() * 0.22,
      filmGrain: 0.048 + rand() * 0.032,
      cameraZoom: cue?.motionEnergy === 'calm' ? 0.02 + rand() * 0.025 : 0.03 + rand() * 0.05,
      cameraPanX: (rand() - 0.5) * 0.055,
      cameraPanY: (rand() - 0.5) * 0.042,
      orb,
      stars,
      lightRays,
      grid,
      constellation,
      speedBurst,
      meshBlobs,
      clouds,
      rings,
      mountains,
      waves,
      ribbons,
      particles,
    },
    params.motionStyle
  );

  return enrichMotionSceneFromPrompt(
    rawScene,
    params.archetypePreference && params.archetypePreference !== 'auto' ? '' : cleanPrompt,
    false
  );
}

