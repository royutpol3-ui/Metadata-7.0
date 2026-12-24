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
}

export interface MotionRenderOverrides {
  glowBoost?: number;
  grainBoost?: number;
  vignetteOverride?: number | null;
  zoomBoost?: number;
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
    bitrate: 50_000_000,
    h264Codec: 'avc1.640033',
  },
  '1080p': {
    width: 1920,
    height: 1080,
    label: 'Full HD (1920×1080)',
    bitrate: 25_000_000,
    h264Codec: 'avc1.64002a',
  },
  '720p': {
    width: 1280,
    height: 720,
    label: 'HD (1280×720)',
    bitrate: 12_000_000,
    h264Codec: 'avc1.640020',
  },
};

export const QUALITY_PRESET_MAP: Record<
  MotionQualityPreset,
  { label: string; shortLabel: string; bitrates: Record<MotionResolution, number>; desc: string }
> = {
  standard: {
    label: 'Standard (25 Mbps 4K)',
    shortLabel: '25 Mbps',
    bitrates: { '4k': 25_000_000, '1080p': 14_000_000, '720p': 7_000_000 },
    desc: 'দ্রুত এক্সপোর্ট ও মাঝারি ফাইল সাইজ',
  },
  stock_pro: {
    label: 'Adobe Stock Pro (50 Mbps 4K)',
    shortLabel: '50 Mbps PRO',
    bitrates: { '4k': 50_000_000, '1080p': 25_000_000, '720p': 12_000_000 },
    desc: 'স্টক সাইটে আপলোডের জন্য সেরা কোয়ালিটি',
  },
  cinema_master: {
    label: 'Cinema Master (80 Mbps 4K)',
    shortLabel: '80 Mbps MAX',
    bitrates: { '4k': 80_000_000, '1080p': 38_000_000, '720p': 18_000_000 },
    desc: 'সর্বোচ্চ ডিটেইল ও বড় মাস্টার ফাইল',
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

export function detectArchetypeFromText(text: string, seed = 0): MotionArchetype {
  const p = text.toLowerCase();
  if (/mandala|lotus|sacred|kaleido|ornament|ramadan|eid|islamic|arabesque|pattern|zen|chakra|floral ring/.test(p)) {
    return 'mandala';
  }
  if (/dna|helix|gene|medical|bio|science|molecule|atom|virus|health|protein|pharma/.test(p)) {
    return 'dna';
  }
  if (/tunnel|vortex|portal|wormhole|hyperspace|corridor|zoom|hexagon|infinite|warp/.test(p)) {
    return 'tunnel';
  }
  if (/firework|burst|celebrat|new year|diwali|spark fountain|festival|confetti|party/.test(p)) {
    return 'fireworks';
  }
  if (/rain|matrix|code|storm|meteor|shower|drop|drizzle|falling line|stream|waterfall/.test(p)) {
    return 'rain';
  }
  if (/petal|leaf|leaves|autumn|cherry|blossom|sakura|flower|feather|botanical|spring|fall/.test(p)) {
    return 'leaves_petals';
  }
  if (/ocean|water|underwater|sea|bubble|caustic|aqua|coral|pool|deep blue|ripple|marine/.test(p)) {
    return 'ocean';
  }
  if (/aurora|northern light|polar|night sky|galaxy|nebula|cosmos|space|star|milky way|midnight/.test(p)) {
    return 'aurora';
  }
  if (/grid|synthwave|retrowave|vaporwave|cyber|blockchain|network|circuit|ai |data|tech|hud|digital/.test(p)) {
    return 'matrix_grid';
  }
  if (/mountain|valley|forest|pine|sunset|sunrise|golden hour|desert|dune|hill|nature|landscape|horizon/.test(p)) {
    return 'landscape';
  }
  if (/triangle|prism|crystal|shard|polygon|geometric|cube|glass|diamond|low poly|abstract shape|minimalist/.test(p)) {
    return 'geometric';
  }
  if (/silk|gold|luxury|champagne|liquid|satin|ribbon|velvet|cream|wedding|elegance/.test(p)) {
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

export function countActiveSceneLayers(scene: MotionScene): Array<{ label: string; count?: number }> {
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

let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainTileCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  const rand = seededRand(90210);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  cachedGrainCanvas = c;
  return c;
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

  // Ensure crisp cinema grain >= 0.045 for anti-banding & true 4K bitrate retention
  if (scene.filmGrain < 0.045) scene.filmGrain = 0.055;

  // Give each archetype distinct, clean hero composition (NO cookie-cutter copy-paste!)
  switch (scene.archetype) {
    case 'landscape':
      if (scene.mountains.length === 0) {
        scene.mountains = [
          { color: mid, yPercent: 68, heightPercent: 21, peaks: 4 + (pSeed % 4), seed: pSeed + 5, driftX: 0.7 },
          { color: scene.palette[0], yPercent: 81, heightPercent: 16, peaks: 5 + (pSeed % 4), seed: pSeed + 19, driftX: 1.5, trees: true },
        ];
      }
      if (!scene.orb) {
        scene.orb = {
          color: '#fef08a',
          glowColor: accent,
          x: 28 + (pSeed % 44),
          y: 34 + (pSeed % 16),
          radiusPercent: 11,
          pulseAmount: 0.07,
          driftX: 1,
          driftY: 0.5,
          opacity: 0.92,
        };
      }
      if (scene.clouds.length === 0) {
        scene.clouds.push({ color: accent, yPercent: 32, count: 5, scale: 1.2, opacity: 0.18, driftCycles: 1, seed: pSeed + 29 });
      }
      break;
    case 'matrix_grid':
      if (!scene.grid) {
        scene.grid = { color: accent, opacity: 0.42, horizonY: 54 + (pSeed % 12), perspective: true, spacing: 56 + (pSeed % 28) };
      }
      if (!scene.constellation) {
        scene.constellation = { color: '#f8fafc', lineColor: accent, count: 24, connectDistPercent: 18, opacity: 0.42, seed: pSeed + 41 };
      }
      break;
    case 'aurora':
      if (!scene.stars) {
        scene.stars = { color: '#f0f9ff', count: 130, opacity: 0.9, flareCount: 10, seed: pSeed + 7 };
      }
      break;
    case 'fireworks':
      if (!scene.stars) {
        scene.stars = { color: '#fef9c3', count: 70, opacity: 0.65, flareCount: 4, seed: pSeed + 13 };
      }
      break;
    case 'liquid_silk':
      if (scene.ribbons.length === 0 && scene.waves.length === 0) {
        scene.waves = [
          { color: mid, opacity: 0.48, yPercent: 56, amplitude: 8, frequency: 1.4, phase: 0.1, cycles: 1, fillToBottom: true },
          { color: accent, opacity: 0.35, yPercent: 72, amplitude: 6, frequency: 2.0, phase: 0.5, cycles: 1, fillToBottom: true },
        ];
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
  const sides = clamp(scene.polygonSides ?? (4 + (scene.seed % 5)), 3, 10);
  const cx = width * (0.5 + Math.sin(phase) * 0.045);
  const cy = height * (0.5 + Math.cos(phase) * 0.035);
  const maxR = Math.hypot(width, height) * 0.72;
  const count = 20;
  const primary = scene.palette[scene.palette.length - 1] || '#22d3ee';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#a855f7';

  // Radial tunnel depth glow
  const core = ctx.createRadialGradient(cx, cy, 4 * scale, cx, cy, maxR * 0.65);
  core.addColorStop(0, hexToRgba(primary, clamp(0.55 * glowBoost, 0, 0.9)));
  core.addColorStop(0.28, hexToRgba(secondary, clamp(0.22 * glowBoost, 0, 0.6)));
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const p = (i + t) / count;
    const depth = Math.pow(p, 2.35);
    const radius = Math.max(8 * scale, depth * maxR);
    const rot = phase * 0.5 + p * 0.95 * (scene.seed % 2 === 0 ? 1 : -1);
    const alpha = clamp(Math.sin(p * Math.PI) * 0.9 * glowBoost, 0, 1);
    const color = i % 2 === 0 ? primary : secondary;
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = Math.max(1.5, (2 + depth * 12) * scale);
    ctx.shadowColor = color;
    ctx.shadowBlur = (8 + depth * 22) * scale * glowBoost;
    drawPolygonPath(ctx, cx, cy, radius, sides, rot);
    ctx.stroke();
  }
  // Corner perspective rails
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.strokeStyle = hexToRgba(primary, clamp(0.28 * glowBoost, 0, 0.6));
  for (let k = 0; k < sides; k++) {
    const a = phase * 0.5 + (k * TWO_PI) / sides;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 10 * scale, cy + Math.sin(a) * 10 * scale);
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
  const angleDeg = clamp(scene.directionAngleDeg ?? (82 + (scene.seed % 24)), 68, 112);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const primary = scene.palette[scene.palette.length - 1] || '#38bdf8';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#22c55e';
  const streakCount = 135;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  for (let i = 0; i < streakCount; i++) {
    const x0 = rand();
    const y0 = rand();
    const speedCycles = 1 + Math.floor(rand() * 2); // integer for exact seamless loop
    const len = (55 + rand() * 190) * scale;
    const thick = (1.2 + rand() * 3.4) * scale;
    const alpha = clamp((0.18 + rand() * 0.62) * glowBoost, 0, 0.95);
    const col = i % 3 === 0 ? secondary : primary;

    const py = ((y0 + t * speedCycles) % 1) * (height + len * 2) - len;
    const px = ((x0 + t * speedCycles * (dx / Math.max(0.25, dy)) * (height / width)) % 1 + 1) % 1 * (width + 160 * scale) - 80 * scale;

    const grad = ctx.createLinearGradient(px - dx * len, py - dy * len, px, py);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.75, hexToRgba(col, alpha * 0.65));
    grad.addColorStop(1, hexToRgba('#ffffff', alpha));
    ctx.strokeStyle = grad;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(px - dx * len, py - dy * len);
    ctx.lineTo(px, py);
    ctx.stroke();
  }

  // Soft ground ripple ellipses at bottom
  const ripples = 14;
  for (let r = 0; r < ripples; r++) {
    const rx = rand() * width;
    const ry = height * (0.78 + rand() * 0.19);
    const rp = (t + rand()) % 1;
    const radX = (14 + rp * 82) * scale;
    const radY = radX * 0.24;
    ctx.strokeStyle = hexToRgba(primary, clamp((1 - rp) * 0.4 * glowBoost, 0, 0.8));
    ctx.lineWidth = Math.max(1, 1.8 * scale);
    ctx.beginPath();
    ctx.ellipse(rx, ry, radX, radY, 0, 0, TWO_PI);
    ctx.stroke();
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
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);
  const petals = clamp(scene.polygonSides ?? 8, 6, 12);
  const primary = scene.palette[scene.palette.length - 1] || '#fbbf24';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#f97316';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'screen';

  // Soft radial sacred glow
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, minDim * 0.55);
  g.addColorStop(0, hexToRgba(primary, clamp(0.45 * glowBoost, 0, 0.9)));
  g.addColorStop(0.5, hexToRgba(secondary, clamp(0.16 * glowBoost, 0, 0.5)));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, minDim * 0.55, 0, TWO_PI);
  ctx.fill();

  const layers = [
    { r: 0.14, p: petals, dir: 1, col: primary, w: 3 },
    { r: 0.24, p: petals * 2, dir: -1, col: secondary, w: 2.2 },
    { r: 0.34, p: petals, dir: 1, col: primary, w: 2.8 },
    { r: 0.44, p: petals * 2, dir: -1, col: secondary, w: 2 },
  ];

  for (const ly of layers) {
    const baseR = minDim * ly.r * (0.96 + 0.06 * Math.sin(phase * 2));
    ctx.save();
    ctx.rotate((phase * ly.dir) / 2);
    ctx.strokeStyle = hexToRgba(ly.col, clamp(0.72 * glowBoost, 0, 0.95));
    ctx.fillStyle = hexToRgba(ly.col, clamp(0.08 * glowBoost, 0, 0.25));
    ctx.lineWidth = Math.max(1.2, ly.w * scale);
    ctx.shadowColor = ly.col;
    ctx.shadowBlur = 14 * scale * glowBoost;

    for (let i = 0; i < ly.p; i++) {
      ctx.save();
      ctx.rotate((i * TWO_PI) / ly.p);
      ctx.beginPath();
      ctx.moveTo(0, -baseR * 0.45);
      ctx.quadraticCurveTo(baseR * 0.34, -baseR * 0.85, 0, -baseR * 1.15);
      ctx.quadraticCurveTo(-baseR * 0.34, -baseR * 0.85, 0, -baseR * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.92, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  // Center jewel
  ctx.fillStyle = hexToRgba('#fffbeb', clamp(0.85 * glowBoost, 0, 1));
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
  const primary = scene.palette[scene.palette.length - 1] || '#22d3ee';
  const secondary = scene.palette[Math.floor(scene.palette.length / 2)] || '#38bdf8';
  const rungs = 34;
  const amp = height * 0.24;
  const tilt = -0.26 + Math.sin(phase) * 0.05;

  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  ctx.rotate(tilt);
  ctx.globalCompositeOperation = 'screen';

  for (let i = 0; i < rungs; i++) {
    const u = i / (rungs - 1);
    const x = (u - 0.5) * width * 1.08;
    const ang = u * TWO_PI * 2.2 - phase * 2;
    const y1 = Math.sin(ang) * amp;
    const y2 = Math.sin(ang + Math.PI) * amp;
    const z1 = Math.cos(ang);
    const z2 = -z1;

    // Connecting base-pair rung
    ctx.strokeStyle = hexToRgba('#e0f2fe', clamp(0.28 * glowBoost, 0, 0.7));
    ctx.lineWidth = Math.max(1.5, 2.8 * scale);
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.stroke();

    // Strand A node
    const r1 = (7 + (z1 + 1) * 7.5) * scale;
    const a1 = clamp((0.35 + (z1 + 1) * 0.34) * glowBoost, 0, 1);
    ctx.fillStyle = hexToRgba(primary, a1);
    ctx.shadowColor = primary;
    ctx.shadowBlur = 18 * scale * glowBoost;
    ctx.beginPath();
    ctx.arc(x, y1, r1, 0, TWO_PI);
    ctx.fill();

    // Strand B node
    const r2 = (7 + (z2 + 1) * 7.5) * scale;
    const a2 = clamp((0.35 + (z2 + 1) * 0.34) * glowBoost, 0, 1);
    ctx.fillStyle = hexToRgba(secondary, a2);
    ctx.shadowColor = secondary;
    ctx.shadowBlur = 18 * scale * glowBoost;
    ctx.beginPath();
    ctx.arc(x, y2, r2, 0, TWO_PI);
    ctx.fill();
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
  const accent = scene.palette[scene.palette.length - 1] || '#67e8f9';
  const rand = seededRand(scene.seed + 503);

  // Shimmering diagonal sunlit underwater caustic shafts
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 10; i++) {
    const xTop = width * (0.05 + i * 0.1 + Math.sin(phase + i * 0.9) * 0.04);
    const sway = Math.sin(phase + i * 1.4) * 140 * scale;
    const w = (70 + (i % 3) * 55) * scale;
    const rg = ctx.createLinearGradient(xTop, 0, xTop + sway, height * 0.95);
    rg.addColorStop(0, hexToRgba('#e0f2fe', clamp(0.28 * glowBoost, 0, 0.7)));
    rg.addColorStop(0.55, hexToRgba(accent, clamp(0.11 * glowBoost, 0, 0.45)));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(xTop - w * 0.5, 0);
    ctx.lineTo(xTop + w * 0.5, 0);
    ctx.lineTo(xTop + sway + w * 1.45, height);
    ctx.lineTo(xTop + sway - w * 1.45, height);
    ctx.closePath();
    ctx.fill();
  }

  // Animated caustic surface wave rings
  for (let w = 0; w < 14; w++) {
    const cx = rand() * width;
    const cy = height * (0.08 + rand() * 0.32);
    const rx = (90 + rand() * 210) * scale * (0.9 + 0.14 * Math.sin(phase + w));
    ctx.strokeStyle = hexToRgba('#bae6fd', clamp(0.14 * glowBoost, 0, 0.45));
    ctx.lineWidth = Math.max(1.2, 2.6 * scale);
    ctx.beginPath();
    ctx.ellipse(cx + Math.sin(phase + w) * 35 * scale, cy, rx, rx * 0.2, 0, 0, TWO_PI);
    ctx.stroke();
  }

  // Rising luminous water bubbles
  for (let b = 0; b < 58; b++) {
    const x0 = rand();
    const y0 = rand();
    const r = (4 + rand() * 22) * scale;
    const py = (((y0 - t * (1 + (b % 2))) % 1) + 1) % 1;
    const px = x0 + Math.sin(phase * 2 + b) * 0.018;
    const bx = px * width;
    const by = py * height;
    ctx.strokeStyle = hexToRgba('#e0f2fe', clamp(0.42 * glowBoost, 0, 0.85));
    ctx.lineWidth = Math.max(1, 1.8 * scale);
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TWO_PI);
    ctx.stroke();
    ctx.fillStyle = hexToRgba('#ffffff', 0.45);
    ctx.beginPath();
    ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.22, 0, TWO_PI);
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
  const c1 = scene.palette[scene.palette.length - 1] || '#34d399';
  const c2 = scene.palette[Math.floor(scene.palette.length / 2)] || '#38bdf8';
  const curtains = 42;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < curtains; i++) {
    const u = i / (curtains - 1);
    const x = u * width * 1.1 - width * 0.05;
    const sway = Math.sin(u * TWO_PI * 1.6 + phase) * height * 0.09 + Math.cos(u * TWO_PI * 3.1 - phase) * height * 0.03;
    const topY = height * 0.08 + sway;
    const botY = height * (0.58 + 0.14 * Math.sin(u * TWO_PI * 2 + phase));
    const col = i % 3 === 0 ? c2 : c1;
    const w = (width / curtains) * 2.4;

    const ag = ctx.createLinearGradient(x, topY, x, botY);
    ag.addColorStop(0, 'rgba(0,0,0,0)');
    ag.addColorStop(0.28, hexToRgba(col, clamp(0.22 * glowBoost, 0, 0.6)));
    ag.addColorStop(0.7, hexToRgba(c2, clamp(0.16 * glowBoost, 0, 0.5)));
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.fillRect(x - w * 0.5, topY, w, botY - topY);
  }
  ctx.restore();
  void scale;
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
  const bursts = 6;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';

  for (let b = 0; b < bursts; b++) {
    const bx = width * (0.14 + rand() * 0.72);
    const by = height * (0.16 + rand() * 0.44);
    const bp = (t + b / bursts) % 1;
    const color = scene.palette[(b + 1) % scene.palette.length] || '#fde047';
    const maxR = (140 + rand() * 220) * scale;
    const rays = 28;
    const fade = Math.max(0, 1 - Math.pow(bp, 1.35));
    const rOuter = Math.pow(bp, 0.62) * maxR;
    const rInner = Math.max(0, rOuter - (55 + rand() * 45) * scale * fade);
    const gravity = bp * bp * 95 * scale;

    for (let k = 0; k < rays; k++) {
      const a = (k * TWO_PI) / rays + (b * 0.25);
      const sx1 = bx + Math.cos(a) * rInner;
      const sy1 = by + Math.sin(a) * rInner + gravity * 0.4;
      const sx2 = bx + Math.cos(a) * rOuter;
      const sy2 = by + Math.sin(a) * rOuter + gravity;

      ctx.strokeStyle = hexToRgba(color, clamp(fade * 0.92 * glowBoost, 0, 1));
      ctx.lineWidth = Math.max(1.2, 3.2 * scale * fade);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();

      ctx.fillStyle = hexToRgba('#fffbeb', clamp(fade * glowBoost, 0, 1));
      ctx.beginPath();
      ctx.arc(sx2, sy2, Math.max(1.2, 4 * scale * fade), 0, TWO_PI);
      ctx.fill();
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
  const count = 48;
  for (let i = 0; i < count; i++) {
    const x0 = rand();
    const y0 = rand();
    const speedY = 1 + (i % 2);
    const driftX = (i % 3) - 1;
    const py = ((y0 + t * speedY) % 1) * (height + 120 * scale) - 60 * scale;
    const px = (((x0 + t * driftX * 0.2 + Math.sin(phase + i) * 0.04) % 1) + 1) % 1 * (width + 80 * scale) - 40 * scale;
    const sz = (14 + rand() * 34) * scale;
    const rot = phase * (i % 2 === 0 ? 1 : -1) + rand() * TWO_PI;
    const flip = Math.cos(phase * 2 + i * 0.8);
    const col = scene.palette[(i % (scene.palette.length - 1)) + 1] || scene.palette[0];

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.scale(1, Math.max(0.22, Math.abs(flip)));
    ctx.fillStyle = hexToRgba(col, clamp((0.55 + rand() * 0.4) * glowBoost, 0, 0.96));
    ctx.beginPath();
    ctx.moveTo(0, -sz);
    ctx.bezierCurveTo(sz * 0.85, -sz * 0.4, sz * 0.72, sz * 0.65, 0, sz);
    ctx.bezierCurveTo(-sz * 0.72, sz * 0.65, -sz * 0.85, -sz * 0.4, 0, -sz);
    ctx.closePath();
    ctx.fill();

    // Central highlight vein
    ctx.strokeStyle = hexToRgba('#ffffff', 0.32);
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(0, -sz * 0.75);
    ctx.lineTo(0, sz * 0.75);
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
  const sides = clamp(scene.polygonSides ?? 3 + (scene.seed % 4), 3, 6);
  const count = 26;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const cx = rand() * width + Math.sin(phase + i) * 48 * scale;
    const cy = rand() * height + Math.cos(phase + i * 1.1) * 38 * scale;
    const r = (45 + rand() * 145) * scale;
    const rot = phase * (i % 2 === 0 ? 1 : -1) * (i % 3 === 0 ? 0.5 : 1) + rand() * TWO_PI;
    const col = scene.palette[i % scene.palette.length];
    const alpha = clamp((0.12 + rand() * 0.24) * glowBoost, 0, 0.6);

    ctx.fillStyle = hexToRgba(col, alpha);
    ctx.strokeStyle = hexToRgba('#ffffff', clamp(0.28 * glowBoost, 0, 0.75));
    ctx.lineWidth = Math.max(1, 2.2 * scale);
    drawPolygonPath(ctx, cx, cy, r, sides, rot);
    ctx.fill();
    ctx.stroke();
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
  const t = ((tInput % 1) + 1) % 1;
  const phase = t * TWO_PI;
  const scale = height / 1080;
  const glowBoost = clamp(overrides?.glowBoost ?? 1, 0.35, 2.0);
  const grainBoost = clamp(overrides?.grainBoost ?? 1, 0, 2.8);
  const zoomBoost = clamp(overrides?.zoomBoost ?? 1, 0, 2.2);
  const vigOpacity =
    overrides?.vignetteOverride !== undefined && overrides.vignetteOverride !== null
      ? clamp(overrides.vignetteOverride, 0, 0.9)
      : scene.vignetteOpacity;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Background gradient (or Exact-Match user image)
  if (referenceImage && visualMatch === 'exact') {
    const zoom = 1.05 + Math.sin(phase) * scene.cameraZoom * zoomBoost;
    const panX = Math.cos(phase) * scene.cameraPanX * width * zoomBoost;
    const panY = Math.sin(phase) * scene.cameraPanY * height * zoomBoost;

    const imgRatio = referenceImage.naturalWidth / Math.max(1, referenceImage.naturalHeight);
    const canvasRatio = width / Math.max(1, height);
    let drawW = width;
    let drawH = height;
    if (imgRatio > canvasRatio) {
      drawH = height * zoom;
      drawW = drawH * imgRatio;
    } else {
      drawW = width * zoom;
      drawH = drawW / imgRatio;
    }
    ctx.drawImage(referenceImage, (width - drawW) * 0.5 + panX, (height - drawH) * 0.5 + panY, drawW, drawH);

    const tint = ctx.createRadialGradient(
      width * (0.5 + 0.08 * Math.cos(phase)),
      height * (0.45 + 0.06 * Math.sin(phase)),
      width * 0.05,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    tint.addColorStop(0, hexToRgba(scene.palette[scene.palette.length - 1], 0.07 * glowBoost));
    tint.addColorStop(1, hexToRgba(scene.palette[0], 0.16));
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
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
  }

  // 2. Stars (for aurora, fireworks, night scenes)
  if (scene.stars) {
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
  if (!referenceImage || visualMatch !== 'exact') {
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
  if (scene.orb && (!referenceImage || visualMatch !== 'exact') && !['tunnel', 'rain', 'dna', 'fireworks', 'ocean'].includes(scene.archetype)) {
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
    ctx.fillStyle = hexToRgba(o.color, o.opacity);
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, TWO_PI);
    ctx.fill();
  }

  if (scene.clouds.length > 0 && (!referenceImage || visualMatch !== 'exact') && ['landscape', 'aurora', 'liquid_silk'].includes(scene.archetype)) {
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

  if (scene.grid && (scene.archetype === 'matrix_grid' || scene.grid.opacity > 0.3)) {
    const g = scene.grid;
    const horizon = (g.horizonY / 100) * height;
    ctx.save();
    ctx.strokeStyle = hexToRgba(g.color, clamp(g.opacity * glowBoost, 0, 0.9));
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    const vpX = width * (0.5 + Math.sin(phase) * 0.025);
    for (let i = -18; i <= 18; i++) {
      ctx.beginPath();
      ctx.moveTo(vpX, horizon);
      ctx.lineTo(vpX + i * g.spacing * 2.2 * scale, height);
      ctx.stroke();
    }
    for (let r = 0; r < 15; r++) {
      const p = (r + t) / 15;
      const y = horizon + Math.pow(p, 2.15) * (height - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (scene.constellation && (scene.archetype === 'matrix_grid' || scene.archetype === 'dna')) {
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

  if (scene.lightRays && (['landscape', 'liquid_silk', 'leaves_petals'].includes(scene.archetype) || (referenceImage && visualMatch === 'exact'))) {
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

  if (scene.rings.length > 0 && ['matrix_grid', 'geometric', 'mandala'].includes(scene.archetype)) {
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

  if (scene.speedBurst && scene.archetype !== 'mandala' && scene.archetype !== 'rain') {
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

  if ((!referenceImage || visualMatch !== 'exact') && ['landscape', 'aurora'].includes(scene.archetype)) {
    for (const m of scene.mountains) {
      const rand = seededRand(m.seed);
      const baseY = (m.yPercent / 100) * height;
      const h = (m.heightPercent / 100) * height;
      const swayX = Math.sin(phase) * m.driftX * 0.01 * width;
      ctx.save();
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(-width * 0.15 + swayX, height);
      const segs = m.peaks * 6;
      const spanW = width * 1.3;
      const offsets: number[] = [];
      for (let i = 0; i <= segs; i++) offsets.push(rand());
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = -width * 0.15 + swayX + u * spanW;
        const ridge =
          Math.abs(Math.sin(u * Math.PI * m.peaks + m.seed)) * 0.72 +
          Math.sin(u * Math.PI * m.peaks * 2.1 + m.seed * 0.4) * 0.16 +
          offsets[i] * 0.12;
        ctx.lineTo(x, baseY - ridge * h);
      }
      ctx.lineTo(width * 1.2 + swayX, height);
      ctx.closePath();
      ctx.fill();
      if (m.trees) {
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

  if (scene.waves.length > 0 && ['liquid_silk', 'landscape', 'ocean'].includes(scene.archetype)) {
    for (const w of scene.waves) {
      const baseY = (w.yPercent / 100) * height;
      const amp = (w.amplitude / 100) * height;
      const step = Math.max(8, Math.round(width / 96));
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= width + step; x += step) {
        const nx = x / width;
        const y =
          baseY +
          Math.sin(nx * TWO_PI * w.frequency + phase * w.cycles + w.phase * TWO_PI) * amp +
          Math.cos(nx * TWO_PI * (w.frequency * 0.5) - phase * w.cycles) * amp * 0.35;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (w.fillToBottom) {
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fillStyle = hexToRgba(w.color, w.opacity * (referenceImage && visualMatch === 'exact' ? 0.32 : 1));
        ctx.fill();
      } else {
        ctx.strokeStyle = hexToRgba(w.color, clamp(w.opacity * glowBoost, 0, 1));
        ctx.lineWidth = Math.max(1, (w.strokeWidth ?? 3) * scale);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (scene.ribbons.length > 0 && ['liquid_silk', 'matrix_grid'].includes(scene.archetype)) {
    for (const r of scene.ribbons) {
      const baseY = (r.yPercent / 100) * height;
      const amp = (r.amplitude / 100) * height;
      const step = Math.max(8, Math.round(width / 96));
      const rg = ctx.createLinearGradient(0, baseY - amp, width, baseY + amp);
      rg.addColorStop(0, hexToRgba(r.colorA, clamp(r.opacity * glowBoost, 0, 1)));
      rg.addColorStop(0.5, hexToRgba(r.colorB, clamp(r.opacity * glowBoost, 0, 1)));
      rg.addColorStop(1, hexToRgba(r.colorA, clamp(r.opacity * glowBoost, 0, 1)));
      ctx.save();
      if (r.glow) {
        ctx.globalCompositeOperation = 'screen';
        ctx.shadowColor = r.colorB;
        ctx.shadowBlur = 26 * scale * glowBoost;
      }
      ctx.strokeStyle = rg;
      ctx.lineWidth = Math.max(1.5, r.thickness * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= width + step; x += step) {
        const nx = x / width;
        const y =
          baseY +
          Math.sin(nx * TWO_PI * r.frequency - phase + r.phase * TWO_PI) * amp +
          Math.sin(nx * TWO_PI * r.frequency * 2 + phase) * amp * 0.25;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const ps of scene.particles) {
    const rand = seededRand(ps.seed);
    ctx.save();
    if (ps.kind === 'bokeh' || ps.kind === 'sparkle' || ps.kind === 'ember') {
      ctx.globalCompositeOperation = 'screen';
    }
    for (let i = 0; i < ps.count; i++) {
      const x0 = rand();
      const y0 = rand();
      const sz = (ps.minSize + rand() * (ps.maxSize - ps.minSize)) * scale;
      const pOffset = rand();
      const twinkle = 0.45 + 0.55 * Math.sin(phase + pOffset * TWO_PI * 2);
      const px = (((x0 + t * ps.driftX + Math.sin(phase + pOffset * TWO_PI) * 0.02) % 1) + 1) % 1;
      const py = (((y0 + t * ps.driftY + Math.cos(phase + pOffset * TWO_PI) * 0.015) % 1) + 1) % 1;
      const cx = px * width;
      const cy = py * height;
      const alpha = clamp(ps.opacity * twinkle * glowBoost, 0, 1);

      if (ps.kind === 'bokeh') {
        const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, sz);
        bg.addColorStop(0, hexToRgba(ps.color, alpha * 0.72));
        bg.addColorStop(0.65, hexToRgba(ps.color, alpha * 0.22));
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, sz, 0, TWO_PI);
        ctx.fill();
      } else if (ps.kind === 'sparkle') {
        ctx.fillStyle = hexToRgba(ps.color, alpha);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = (k * Math.PI) / 4;
          const dist = k % 2 === 0 ? sz : sz * 0.22;
          if (k === 0) ctx.moveTo(cx + Math.cos(rad) * dist, cy + Math.sin(rad) * dist);
          else ctx.lineTo(cx + Math.cos(rad) * dist, cy + Math.sin(rad) * dist);
        }
        ctx.closePath();
        ctx.fill();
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
  if (scene.heroSubject && scene.heroSubject !== 'none' && (!referenceImage || visualMatch !== 'exact')) {
    renderHeroSubject(ctx, scene, width, height, t, phase, scale, glowBoost);
  }

  // 6. Clean Copy-Space Soft Dimming (when buyer needs text space on Left / Right / Center)
  if (scene.copySpaceSide && scene.copySpaceSide !== 'none' && (!referenceImage || visualMatch !== 'exact')) {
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

  // Anti-banding 4K Cinema Film Grain
  const effectiveGrain = clamp(scene.filmGrain * grainBoost, 0, 0.22);
  if (effectiveGrain > 0.004) {
    const tile = getGrainTileCanvas();
    if (tile) {
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = effectiveGrain;
        ctx.globalCompositeOperation = 'overlay';
        const shiftX = Math.floor(Math.sin(phase * 7) * 97);
        const shiftY = Math.floor(Math.cos(phase * 5) * 89);
        ctx.translate(shiftX, shiftY);
        ctx.fillStyle = pattern;
        ctx.fillRect(-shiftX, -shiftY, width, height);
        ctx.restore();
      }
    }
  }

  if (vigOpacity > 0.01) {
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.28,
      width * 0.5,
      height * 0.5,
      Math.hypot(width, height) * 0.55
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 6, 16, ${vigOpacity.toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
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

const LOCAL_PALETTE_KEYWORDS: Array<{ re: RegExp; colors: [string, string, string] }> = [
  { re: /\b(emerald|ramadan|eid|islamic|jade)\b/i, colors: ['#022c22', '#047857', '#fbbf24'] },
  { re: /\b(gold|golden|luxury|champagne|amber|honey|brass)\b/i, colors: ['#120a02', '#92400e', '#fde68a'] },
  { re: /\b(red|crimson|ruby|scarlet|valentine|love|blood)\b/i, colors: ['#1f0409', '#be123c', '#fda4af'] },
  { re: /\b(pink|rose|magenta|sakura|cherry|blossom|pastel)\b/i, colors: ['#23071d', '#db2777', '#f9a8d4'] },
  { re: /\b(purple|violet|lavender|indigo|synthwave|vaporwave)\b/i, colors: ['#0c0524', '#6d28d9', '#e879f9'] },
  { re: /\b(cyan|aqua|turquoise|teal|ocean|underwater|ice|winter)\b/i, colors: ['#02131d', '#0284c7', '#5eead4'] },
  { re: /\b(green|forest|nature|leaf|leaves|botanical|mint|lime)\b/i, colors: ['#04170c', '#15803d', '#86efac'] },
  { re: /\b(orange|sunset|sunrise|autumn|fire|flame|warm|desert)\b/i, colors: ['#1c0b04', '#ea580c', '#fde047'] },
  { re: /\b(blue|navy|midnight|cosmos|galaxy|space|night|cyber)\b/i, colors: ['#020617', '#1d4ed8', '#38bdf8'] },
  { re: /\b(white|silver|minimal|minimalist|pearl|marble|clean|cream)\b/i, colors: ['#1e293b', '#64748b', '#f8fafc'] },
  { re: /\b(black|obsidian|monochrome|noir|dark|shadow)\b/i, colors: ['#020617', '#334155', '#e2e8f0'] },
];

const LOCAL_FALLBACK_PALETTES: Array<[string, string, string]> = [
  ['#020617', '#1d4ed8', '#38bdf8'],
  ['#0f051d', '#7c3aed', '#f472b6'],
  ['#021c1e', '#0d9488', '#fde68a'],
  ['#180904', '#c2410c', '#fef08a'],
  ['#041322', '#0369a1', '#67e8f9'],
  ['#17071e', '#a21caf', '#fb923c'],
];

function extractPaletteFromPromptText(prompt: string, seed: number): string[] {
  const matched: string[] = [];
  for (const entry of LOCAL_PALETTE_KEYWORDS) {
    if (entry.re.test(prompt)) {
      if (matched.length === 0) {
        matched.push(entry.colors[0], entry.colors[1], entry.colors[2]);
      } else {
        matched[2] = entry.colors[2];
        break;
      }
    }
  }
  if (matched.length === 3) return matched;
  return [...LOCAL_FALLBACK_PALETTES[Math.abs(seed) % LOCAL_FALLBACK_PALETTES.length]];
}

export function buildLocalMotionSceneFromPrompt(params: {
  prompt: string;
  motionStyle: MotionStyle;
  archetypePreference?: MotionArchetype | 'auto';
  heroSubjectPreference?: MotionHeroSubject | 'auto';
  copySpaceSide?: CopySpaceSide | 'auto';
  avoidArchetypes?: MotionArchetype[];
  nonce?: number;
  customPalette?: string[];
}): MotionScene {
  const cleanPrompt = params.prompt.trim();
  const seed = Math.abs(Math.floor(params.nonce ?? hashPromptSeed(cleanPrompt))) || 4242;

  let archetype: MotionArchetype =
    params.archetypePreference && params.archetypePreference !== 'auto'
      ? params.archetypePreference
      : detectArchetypeFromText(cleanPrompt, seed);

  if (
    (!params.archetypePreference || params.archetypePreference === 'auto') &&
    params.avoidArchetypes?.includes(archetype) &&
    !/mandala|dna|tunnel|firework|rain|matrix|petal|leaf|ocean|aurora|grid|mountain|crystal|prism|ramadan|eid/.test(
      cleanPrompt.toLowerCase()
    )
  ) {
    const candidates = ALL_MOTION_ARCHETYPES.filter((a) => !params.avoidArchetypes?.includes(a));
    if (candidates.length > 0) {
      archetype = candidates[seed % candidates.length];
    }
  }

  const heroSubject: MotionHeroSubject =
    params.heroSubjectPreference && params.heroSubjectPreference !== 'auto'
      ? params.heroSubjectPreference
      : detectHeroSubjectFromText(cleanPrompt);

  const copySpaceSide: CopySpaceSide =
    params.copySpaceSide && params.copySpaceSide !== 'auto'
      ? params.copySpaceSide
      : detectCopySpaceFromText(cleanPrompt);

  const palette =
    params.customPalette && params.customPalette.length >= 2
      ? params.customPalette.slice(0, 3)
      : extractPaletteFromPromptText(cleanPrompt, seed);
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
  matchedElements.push('Color Matched', 'Seamless 4K Loop');

  const rawScene = sanitizeMotionScene(
    {
      title,
      description: `Seamless 4K looping motion scene generated directly from your prompt: ${cleanPrompt.slice(0, 120)}.`,
      archetype,
      heroSubject,
      copySpaceSide,
      focalX: computeFocalXForCopySpace(copySpaceSide, 44 + (seed % 13)),
      focalY: 46 + (seed % 9),
      focalScale: 0.92 + ((seed % 25) / 100),
      promptMatchScore: 86 + (seed % 9),
      matchedElements: matchedElements.slice(0, 5),
      seed,
      polygonSides: 4 + (seed % 5),
      directionAngleDeg: seed % 360,
      backgroundAngleDeg: (seed * 7) % 360,
      style: params.motionStyle,
      palette,
      vignetteOpacity: 0.34,
      filmGrain: 0.055,
      cameraZoom: 0.04,
    },
    params.motionStyle
  );

  return enrichMotionSceneFromPrompt(
    rawScene,
    params.archetypePreference && params.archetypePreference !== 'auto' ? '' : cleanPrompt,
    false
  );
}

