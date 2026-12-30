/**
 * Modular Motion Video Variation System
 * Ensures every generated video is genuinely distinct across:
 * 1. Dynamic Layout Templates (never repeating two consecutive videos)
 * 2. Motion & Easing Curves (Spring, Elastic, Overshoot, Staggered Mask Reveal, Parallax Drift, Whip Pan)
 * 3. Subtle 2.5D/3D Camera & Parallax Depth Movement
 * 4. High-Contrast Color Palettes & Surface Textures
 * 5. Script-Aware Procedural Vector Props (charts, counters, orbits, waves) & Transitions
 * 6. Natural Timing & Pacing Randomization
 * 7. Deterministic Seed + Anti-Repeat History
 */

export type MotionLayoutTemplate =
  | 'split_screen'
  | 'bento_grid'
  | 'kinetic_typography'
  | 'floating_cards'
  | 'center_hero'
  | 'editorial_magazine';

export type MotionEasingPreset =
  | 'spring'
  | 'elastic'
  | 'overshoot'
  | 'staggered_mask_reveal'
  | 'parallax_drift'
  | 'whip_pan';

export type MotionCameraPreset =
  | 'zoom_in'
  | 'zoom_out'
  | 'dolly_pan'
  | 'dutch_tilt'
  | 'dof_parallax';

export type MotionTextureKind =
  | 'grain'
  | 'mesh_gradient'
  | 'subtle_grid'
  | 'glassmorphism'
  | 'paper_noise';

export type MotionTransitionKind = 'luma_wipe' | 'shape_morph' | 'motion_blur';

export type MotionPropKind =
  | 'animated_chart'
  | 'kpi_counter'
  | 'orbit_badge'
  | 'wave_bars'
  | 'spark_rings'
  | 'blueprint_frame';

export interface MotionColorSurface {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  surface: string;
  textColor: string;
  mutedTextColor: string;
  isDark: boolean;
  contrastRatio: number;
}

export interface MotionPacingProfile {
  beatCount: number; // 2..5 visual rhythm beats per loop
  introDuration: number; // 0.14..0.28 fraction of loop
  holdRatio: number; // 0.28..0.52 fraction of loop held clearly
  staggerDelay: number; // 0.04..0.11 fraction offset per element
  transitionDuration: number; // 0.09..0.17 fraction at transition beat
  tempoSkew: number; // 0.86..1.18 subtle organic timing warp
}

export interface MotionVariationConfig {
  seed: number;
  layout: MotionLayoutTemplate;
  motionPreset: MotionEasingPreset;
  cameraPreset: MotionCameraPreset;
  texture: MotionTextureKind;
  transition: MotionTransitionKind;
  propKind: MotionPropKind;
  palette: MotionColorSurface;
  pacing: MotionPacingProfile;
  headlineText: string;
  subtitleText: string;
  metricLabel: string;
  metricTarget: number;
  showTextOverlay: boolean;
  cameraIntensity: number; // 0.5..1.4
  depthBlurPx: number; // 0..6 subtle DOF
}

export interface MotionVariationHistoryEntry {
  seed: number;
  layout: MotionLayoutTemplate;
  paletteId: string;
  motionPreset: MotionEasingPreset;
  texture: MotionTextureKind;
  cameraPreset: MotionCameraPreset;
  transition: MotionTransitionKind;
  createdAt: string;
}

export const ALL_LAYOUT_TEMPLATES: MotionLayoutTemplate[] = [
  'split_screen',
  'bento_grid',
  'kinetic_typography',
  'floating_cards',
  'center_hero',
  'editorial_magazine',
];

export const ALL_EASING_PRESETS: MotionEasingPreset[] = [
  'spring',
  'elastic',
  'overshoot',
  'staggered_mask_reveal',
  'parallax_drift',
  'whip_pan',
];

export const ALL_CAMERA_PRESETS: MotionCameraPreset[] = [
  'zoom_in',
  'zoom_out',
  'dolly_pan',
  'dutch_tilt',
  'dof_parallax',
];

export const ALL_TEXTURE_KINDS: MotionTextureKind[] = [
  'grain',
  'mesh_gradient',
  'subtle_grid',
  'glassmorphism',
  'paper_noise',
];

export const ALL_TRANSITION_KINDS: MotionTransitionKind[] = [
  'luma_wipe',
  'shape_morph',
  'motion_blur',
];

export const ALL_PROP_KINDS: MotionPropKind[] = [
  'animated_chart',
  'kpi_counter',
  'orbit_badge',
  'wave_bars',
  'spark_rings',
  'blueprint_frame',
];

export const LAYOUT_LABELS: Record<MotionLayoutTemplate, string> = {
  split_screen: 'Split Screen',
  bento_grid: 'Bento Grid',
  kinetic_typography: 'Kinetic Type',
  floating_cards: 'Floating Cards',
  center_hero: 'Center Hero',
  editorial_magazine: 'Editorial Mag',
};

export const EASING_LABELS: Record<MotionEasingPreset, string> = {
  spring: 'Spring',
  elastic: 'Elastic',
  overshoot: 'Overshoot',
  staggered_mask_reveal: 'Mask Reveal',
  parallax_drift: 'Parallax Drift',
  whip_pan: 'Whip Pan',
};

export const TEXTURE_LABELS: Record<MotionTextureKind, string> = {
  grain: 'Film Grain',
  mesh_gradient: 'Mesh Gradient',
  subtle_grid: 'Subtle Grid',
  glassmorphism: 'Glassmorphism',
  paper_noise: 'Paper Noise',
};

export const CAMERA_LABELS: Record<MotionCameraPreset, string> = {
  zoom_in: 'Zoom In',
  zoom_out: 'Zoom Out',
  dolly_pan: 'Dolly Pan',
  dutch_tilt: 'Dutch Tilt',
  dof_parallax: 'DOF Parallax',
};

export const TRANSITION_LABELS: Record<MotionTransitionKind, string> = {
  luma_wipe: 'Luma Wipe',
  shape_morph: 'Shape Morph',
  motion_blur: 'Motion Blur',
};

const SAFE_HEX_RE = /^#([0-9a-fA-F]{6})$/;
const MOTION_VARIATION_HISTORY_KEY = 'roy-metadata-pro:motion-variation-history:v1';
const MAX_VARIATION_HISTORY = 24;
const TWO_PI = Math.PI * 2;
const FONT_STACK = "'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createSeededRng(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 1337;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createUniqueVariationSeed(extraEntropy = 0): number {
  let cryptoPart = 0;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      cryptoPart = buf[0] ?? 0;
    }
  } catch {
    cryptoPart = 0;
  }
  const timePart = Math.floor(Date.now() % 1_000_000_000);
  const mathPart = Math.floor(Math.random() * 1_000_000);
  const mixed = (cryptoPart ^ (timePart * 2654435761) ^ mathPart ^ Math.floor(extraEntropy * 7919)) >>> 0;
  return (mixed % 2_147_483_646) + 1;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = SAFE_HEX_RE.test(hex) ? hex.slice(1) : '0f172a';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function buildSurfacePalette(
  id: string,
  name: string,
  primary: string,
  secondary: string,
  accent: string,
  surface: string
): MotionColorSurface {
  const whiteRatio = getContrastRatio(surface, '#f8fafc');
  const darkRatio = getContrastRatio(surface, '#0f172a');
  const pickLight = whiteRatio >= darkRatio;
  const textColor = pickLight ? '#f8fafc' : '#0f172a';
  const mutedTextColor = pickLight ? '#cbd5e1' : '#334155';
  const contrastRatio = Math.max(whiteRatio, darkRatio);
  return {
    id,
    name,
    primary,
    secondary,
    accent,
    surface,
    textColor,
    mutedTextColor,
    isDark: pickLight,
    contrastRatio: Math.round(contrastRatio * 100) / 100,
  };
}

export const CURATED_COLOR_SURFACES: MotionColorSurface[] = [
  buildSurfacePalette('midnight_emerald', 'Midnight Emerald', '#065f46', '#0ea5e9', '#34d399', '#051513'),
  buildSurfacePalette('royal_indigo_gold', 'Royal Indigo Gold', '#3730a3', '#6366f1', '#f59e0b', '#0d102b'),
  buildSurfacePalette('terracotta_cream', 'Terracotta Cream', '#c2410c', '#ea580c', '#0f766e', '#fbf4eb'),
  buildSurfacePalette('arctic_cyan_slate', 'Arctic Cyan Slate', '#0284c7', '#06b6d4', '#38bdf8', '#071426'),
  buildSurfacePalette('obsidian_coral', 'Obsidian Coral', '#e11d48', '#fb7185', '#facc15', '#130c14'),
  buildSurfacePalette('botanical_sage', 'Botanical Sage', '#166534', '#15803d', '#b45309', '#f2f6ef'),
  buildSurfacePalette('sunset_plum_amber', 'Sunset Plum Amber', '#7e22ce', '#db2777', '#fbbf24', '#170a24'),
  buildSurfacePalette('graphite_cobalt', 'Graphite Cobalt', '#1d4ed8', '#3b82f6', '#22d3ee', '#0b1120'),
  buildSurfacePalette('espresso_champagne', 'Espresso Champagne', '#92400e', '#d97706', '#fde68a', '#1b120c'),
  buildSurfacePalette('porcelain_teal', 'Porcelain Teal', '#0f766e', '#0891b2', '#e11d48', '#f4f8f8'),
  buildSurfacePalette('crimson_ivory', 'Crimson Ivory', '#9f1239', '#be123c', '#0369a1', '#faf6f0'),
  buildSurfacePalette('nordic_sand', 'Nordic Sand', '#1e3a5f', '#2563eb', '#c2410c', '#f5f1ea'),
];

function pickAvoidingRecent<T>(
  pool: readonly T[],
  recent: readonly T[],
  rng: () => number,
  forbidLastOnly = false
): T {
  if (pool.length === 1) return pool[0];
  const last = recent[0];
  if (forbidLastOnly) {
    const filtered = pool.filter((item) => item !== last);
    return filtered[Math.floor(rng() * filtered.length)] ?? pool[0];
  }
  const blocked = new Set(recent.slice(0, Math.max(1, pool.length - 1)));
  let candidates = pool.filter((item) => !blocked.has(item));
  if (candidates.length === 0) {
    candidates = pool.filter((item) => item !== last);
  }
  if (candidates.length === 0) return pool[0];
  return candidates[Math.floor(rng() * candidates.length)] ?? pool[0];
}

/**
 * Context-aware dynamic template selector that respects prompt semantics
 * while strictly prohibiting repeating the previous video's layout template.
 */
export function selectContextLayoutTemplate(
  prompt: string,
  recentLayouts: readonly MotionLayoutTemplate[],
  rng: () => number
): MotionLayoutTemplate {
  const lower = (prompt || '').toLowerCase();
  const scores = new Map<MotionLayoutTemplate, number>();
  for (const l of ALL_LAYOUT_TEMPLATES) scores.set(l, 1);

  if (/(split|compare|versus|vs|dual|two side|before|after|পাশাপাশি|তুলনা|দুই)/.test(lower)) {
    scores.set('split_screen', (scores.get('split_screen') ?? 1) + 5);
  }
  if (/(bento|dashboard|grid|analytics|chart|saas|fintech|metric|kpi|data|ড্যাশবোর্ড|চার্ট|গ্রিড|ব্যবসা)/.test(lower)) {
    scores.set('bento_grid', (scores.get('bento_grid') ?? 1) + 5);
  }
  if (/(title|text|quote|typography|sale|offer|discount|promo|headline|টাইটেল|টেক্সট|অফার|সেল|প্রমো)/.test(lower)) {
    scores.set('kinetic_typography', (scores.get('kinetic_typography') ?? 1) + 5);
  }
  if (/(card|ui|app|product|feature|social|glass|কার্ড|অ্যাপ|প্রোডাক্ট)/.test(lower)) {
    scores.set('floating_cards', (scores.get('floating_cards') ?? 1) + 5);
  }
  if (/(hero|logo|minimal|center|spotlight|focus|luxury|luxury|লোগো|মিনিমাল|হিরো)/.test(lower)) {
    scores.set('center_hero', (scores.get('center_hero') ?? 1) + 5);
  }
  if (/(editorial|magazine|fashion|story|news|article|blog|travel|ম্যাগাজিন|স্টোরি|ফ্যাশন|নিউজ)/.test(lower)) {
    scores.set('editorial_magazine', (scores.get('editorial_magazine') ?? 1) + 5);
  }

  const lastLayout = recentLayouts[0];
  const recentSet = new Set(recentLayouts.slice(0, 3));

  // Strictly eliminate the immediately preceding layout so consecutive videos NEVER repeat it
  const eligible = ALL_LAYOUT_TEMPLATES.filter((l) => l !== lastLayout);
  const weighted: Array<{ item: MotionLayoutTemplate; weight: number }> = eligible.map((item) => {
    const semantic = scores.get(item) ?? 1;
    const recencyPenalty = recentSet.has(item) ? 0.35 : 1;
    return { item, weight: Math.max(0.2, semantic * recencyPenalty) };
  });

  const totalWeight = weighted.reduce((acc, w) => acc + w.weight, 0);
  let pick = rng() * totalWeight;
  for (const w of weighted) {
    pick -= w.weight;
    if (pick <= 0) return w.item;
  }
  return eligible[Math.floor(rng() * eligible.length)] ?? 'center_hero';
}

function selectPropKindForContext(
  prompt: string,
  layout: MotionLayoutTemplate,
  rng: () => number
): MotionPropKind {
  const lower = (prompt || '').toLowerCase();
  if (/(chart|graph|growth|revenue|sales|stock|crypto|analytics|চার্ট|বিক্রি|গ্রোথ)/.test(lower)) {
    return rng() > 0.35 ? 'animated_chart' : 'kpi_counter';
  }
  if (/(music|audio|podcast|sound|beat|radio|মিউজিক|গান|সাউন্ড)/.test(lower)) {
    return 'wave_bars';
  }
  if (/(tech|ai|blueprint|architect|code|grid|engineering|টেক|আর্কিটেকচার)/.test(lower)) {
    return rng() > 0.4 ? 'blueprint_frame' : 'orbit_badge';
  }
  if (layout === 'bento_grid') return rng() > 0.5 ? 'animated_chart' : 'kpi_counter';
  if (layout === 'floating_cards') return rng() > 0.5 ? 'kpi_counter' : 'spark_rings';
  if (layout === 'split_screen') return rng() > 0.5 ? 'wave_bars' : 'animated_chart';
  if (layout === 'editorial_magazine') return rng() > 0.5 ? 'blueprint_frame' : 'orbit_badge';
  return ALL_PROP_KINDS[Math.floor(rng() * ALL_PROP_KINDS.length)] ?? 'orbit_badge';
}

function extractHeadlineAndSubtitle(prompt: string, fallbackTitle: string): {
  headlineText: string;
  subtitleText: string;
  metricLabel: string;
} {
  const clean = (prompt || fallbackTitle || 'Motion Studio')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').filter(Boolean);
  const headlineText = words.slice(0, Math.min(4, words.length)).join(' ').slice(0, 38) || 'Creative Motion';
  const rest = words.slice(4, 12).join(' ').slice(0, 56);
  const subtitleText = rest || 'Seamless 4K Studio Edition';
  const isBn = /[\u0980-\u09FF]/.test(clean);
  const metricLabel = isBn ? 'গ্রোথ স্কোর' : 'INDEX';
  return { headlineText, subtitleText, metricLabel };
}

export function selectUniqueMotionVariation(params: {
  prompt: string;
  fallbackTitle?: string;
  seed?: number;
  history?: readonly MotionVariationHistoryEntry[];
  showTextOverlay?: boolean;
}): MotionVariationConfig {
  const history = params.history ?? [];
  const seed = params.seed && params.seed > 0 ? Math.floor(params.seed) : createUniqueVariationSeed(history.length + 1);
  const rng = createSeededRng(seed);

  const recentLayouts = history.map((h) => h.layout);
  const recentPalettes = history.map((h) => h.paletteId);
  const recentEasings = history.map((h) => h.motionPreset);
  const recentTextures = history.map((h) => h.texture);
  const recentCameras = history.map((h) => h.cameraPreset);
  const recentTransitions = history.map((h) => h.transition);

  const layout = selectContextLayoutTemplate(params.prompt, recentLayouts, rng);
  const motionPreset = pickAvoidingRecent(ALL_EASING_PRESETS, recentEasings, rng);
  const cameraPreset = pickAvoidingRecent(ALL_CAMERA_PRESETS, recentCameras, rng);
  const texture = pickAvoidingRecent(ALL_TEXTURE_KINDS, recentTextures, rng);
  const transition = pickAvoidingRecent(ALL_TRANSITION_KINDS, recentTransitions, rng);

  const paletteIds = CURATED_COLOR_SURFACES.map((p) => p.id);
  const chosenPaletteId = pickAvoidingRecent(paletteIds, recentPalettes, rng);
  const palette =
    CURATED_COLOR_SURFACES.find((p) => p.id === chosenPaletteId) ?? CURATED_COLOR_SURFACES[0];

  const propKind = selectPropKindForContext(params.prompt, layout, rng);
  const { headlineText, subtitleText, metricLabel } = extractHeadlineAndSubtitle(
    params.prompt,
    params.fallbackTitle || 'Creative Motion'
  );

  const pacing: MotionPacingProfile = {
    beatCount: 2 + Math.floor(rng() * 4), // 2..5
    introDuration: Math.round((0.14 + rng() * 0.14) * 1000) / 1000,
    holdRatio: Math.round((0.3 + rng() * 0.2) * 1000) / 1000,
    staggerDelay: Math.round((0.04 + rng() * 0.065) * 1000) / 1000,
    transitionDuration: Math.round((0.09 + rng() * 0.08) * 1000) / 1000,
    tempoSkew: Math.round((0.86 + rng() * 0.32) * 1000) / 1000,
  };

  const metricTarget = 42 + Math.floor(rng() * 57); // 42..98
  const cameraIntensity = Math.round((0.65 + rng() * 0.65) * 100) / 100;
  const depthBlurPx =
    cameraPreset === 'dof_parallax'
      ? Math.round((1.5 + rng() * 3.0) * 10) / 10
      : Math.round((rng() * 1.4) * 10) / 10;

  return {
    seed,
    layout,
    motionPreset,
    cameraPreset,
    texture,
    transition,
    propKind,
    palette,
    pacing,
    headlineText,
    subtitleText,
    metricLabel,
    metricTarget,
    showTextOverlay: params.showTextOverlay ?? true,
    cameraIntensity,
    depthBlurPx,
  };
}

export function sanitizeMotionVariationConfig(raw: unknown): MotionVariationConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const layout = ALL_LAYOUT_TEMPLATES.includes(obj.layout as MotionLayoutTemplate)
    ? (obj.layout as MotionLayoutTemplate)
    : null;
  const motionPreset = ALL_EASING_PRESETS.includes(obj.motionPreset as MotionEasingPreset)
    ? (obj.motionPreset as MotionEasingPreset)
    : null;
  const cameraPreset = ALL_CAMERA_PRESETS.includes(obj.cameraPreset as MotionCameraPreset)
    ? (obj.cameraPreset as MotionCameraPreset)
    : null;
  const texture = ALL_TEXTURE_KINDS.includes(obj.texture as MotionTextureKind)
    ? (obj.texture as MotionTextureKind)
    : null;
  const transition = ALL_TRANSITION_KINDS.includes(obj.transition as MotionTransitionKind)
    ? (obj.transition as MotionTransitionKind)
    : null;
  const propKind = ALL_PROP_KINDS.includes(obj.propKind as MotionPropKind)
    ? (obj.propKind as MotionPropKind)
    : 'orbit_badge';

  if (!layout || !motionPreset || !cameraPreset || !texture || !transition) return null;

  const rawPal = (obj.palette || {}) as Record<string, unknown>;
  const primary = SAFE_HEX_RE.test(String(rawPal.primary || '')) ? String(rawPal.primary) : '#065f46';
  const secondary = SAFE_HEX_RE.test(String(rawPal.secondary || '')) ? String(rawPal.secondary) : '#0ea5e9';
  const accent = SAFE_HEX_RE.test(String(rawPal.accent || '')) ? String(rawPal.accent) : '#34d399';
  const surface = SAFE_HEX_RE.test(String(rawPal.surface || '')) ? String(rawPal.surface) : '#051513';
  const palette = buildSurfacePalette(
    typeof rawPal.id === 'string' && rawPal.id.length <= 48 ? rawPal.id : 'custom_surface',
    typeof rawPal.name === 'string' && rawPal.name.length <= 48 ? rawPal.name : 'Custom Surface',
    primary,
    secondary,
    accent,
    surface
  );

  const rawPacing = (obj.pacing || {}) as Record<string, unknown>;
  const pacing: MotionPacingProfile = {
    beatCount: Math.round(clamp(Number(rawPacing.beatCount ?? 3), 2, 5)),
    introDuration: clamp(Number(rawPacing.introDuration ?? 0.2), 0.12, 0.3),
    holdRatio: clamp(Number(rawPacing.holdRatio ?? 0.4), 0.25, 0.56),
    staggerDelay: clamp(Number(rawPacing.staggerDelay ?? 0.06), 0.02, 0.14),
    transitionDuration: clamp(Number(rawPacing.transitionDuration ?? 0.12), 0.08, 0.2),
    tempoSkew: clamp(Number(rawPacing.tempoSkew ?? 1), 0.8, 1.25),
  };

  return {
    seed: Math.max(1, Math.floor(Math.abs(Number(obj.seed ?? 1001))) || 1001),
    layout,
    motionPreset,
    cameraPreset,
    texture,
    transition,
    propKind,
    palette,
    pacing,
    headlineText: String(obj.headlineText ?? 'Creative Motion').slice(0, 48),
    subtitleText: String(obj.subtitleText ?? '').slice(0, 72),
    metricLabel: String(obj.metricLabel ?? 'INDEX').slice(0, 20),
    metricTarget: Math.round(clamp(Number(obj.metricTarget ?? 84), 10, 999)),
    showTextOverlay: obj.showTextOverlay !== false,
    cameraIntensity: clamp(Number(obj.cameraIntensity ?? 1), 0.4, 1.5),
    depthBlurPx: clamp(Number(obj.depthBlurPx ?? 0), 0, 6),
  };
}

export function loadMotionVariationHistory(): MotionVariationHistoryEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(MOTION_VARIATION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_VARIATION_HISTORY)
      .filter((e): e is MotionVariationHistoryEntry => Boolean(e && typeof e.layout === 'string' && typeof e.paletteId === 'string'));
  } catch {
    return [];
  }
}

export function saveMotionVariationHistory(config: MotionVariationConfig): MotionVariationHistoryEntry[] {
  const entry: MotionVariationHistoryEntry = {
    seed: config.seed,
    layout: config.layout,
    paletteId: config.palette.id,
    motionPreset: config.motionPreset,
    texture: config.texture,
    cameraPreset: config.cameraPreset,
    transition: config.transition,
    createdAt: new Date().toISOString(),
  };
  const prev = loadMotionVariationHistory().filter((h) => h.seed !== config.seed);
  const next = [entry, ...prev].slice(0, MAX_VARIATION_HISTORY);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MOTION_VARIATION_HISTORY_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

/**
 * Distinct mathematical easing curves (never generic linear or single fade-in).
 */
export function evalMotionEasing(preset: MotionEasingPreset, rawP: number): number {
  const x = clamp(rawP, 0, 1);
  if (x === 0 || x === 1) return x;
  switch (preset) {
    case 'spring': {
      // Under-damped spring settle
      return 1 - Math.cos(x * Math.PI * 3.5) * Math.exp(-x * 5.2);
    }
    case 'elastic': {
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -9 * x) * Math.sin((x * 9 - 0.75) * c4) + 1;
    }
    case 'overshoot': {
      const c1 = 1.95;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    case 'staggered_mask_reveal': {
      // Crisp expo-out editorial wipe
      return 1 - Math.pow(2, -10 * x);
    }
    case 'parallax_drift': {
      // Smooth sine-quint hybrid glide
      const s = 0.5 - Math.cos(x * Math.PI) * 0.5;
      return s * 0.7 + (1 - Math.pow(1 - x, 3)) * 0.3;
    }
    case 'whip_pan': {
      // Fast snap-in & long crisp settle
      return x < 0.35
        ? (x / 0.35) * (x / 0.35) * 0.85
        : 0.85 + 0.15 * (1 - Math.pow(1 - (x - 0.35) / 0.65, 4));
    }
  }
}

/**
 * Returns a seamless looping element progress [0..1] with natural intro, hold, and exit rhythm.
 */
function getStaggeredElementProgress(
  t: number,
  index: number,
  pacing: MotionPacingProfile
): { enter: number; active: number; exit: number } {
  const skewedT = ((t + Math.sin(t * TWO_PI) * (pacing.tempoSkew - 1) * 0.04) % 1 + 1) % 1;
  const start = clamp(index * pacing.staggerDelay, 0, 0.42);
  const introEnd = Math.min(0.62, start + pacing.introDuration);
  const exitStart = Math.max(introEnd + 0.14, 1 - pacing.transitionDuration - index * 0.015);
  const exitEnd = Math.min(0.995, exitStart + pacing.transitionDuration);

  let enter = 1;
  if (skewedT < start) enter = 0;
  else if (skewedT < introEnd) enter = (skewedT - start) / Math.max(0.01, introEnd - start);

  let exit = 0;
  if (skewedT >= exitStart) {
    exit = clamp((skewedT - exitStart) / Math.max(0.01, exitEnd - exitStart), 0, 1);
  }

  return {
    enter: clamp(enter, 0, 1),
    active: clamp(enter * (1 - exit * 0.15), 0, 1),
    exit,
  };
}

export interface VariationCameraState {
  scale: number;
  panX: number;
  panY: number;
  rollRad: number;
  dofBlurPx: number;
  bgParallax: number;
  midParallax: number;
  fgParallax: number;
}

export function computeVariationCameraState(
  config: MotionVariationConfig,
  t: number,
  width: number,
  height: number
): VariationCameraState {
  const phase = t * TWO_PI;
  const amp = config.cameraIntensity;
  const wave = Math.sin(phase);
  const cosWave = Math.cos(phase);

  let scale = 1;
  let panX = 0;
  let panY = 0;
  let rollRad = 0;
  let dofBlurPx = 0;

  switch (config.cameraPreset) {
    case 'zoom_in':
      scale = 1.035 + 0.035 * amp * (0.5 - 0.5 * cosWave);
      panX = wave * width * 0.008 * amp;
      panY = Math.sin(phase * 0.5) * height * 0.004 * amp;
      break;
    case 'zoom_out':
      scale = 1.04 + 0.038 * amp * (0.5 + 0.5 * cosWave);
      panX = -wave * width * 0.007 * amp;
      panY = cosWave * height * 0.005 * amp;
      break;
    case 'dolly_pan':
      scale = 1.045 + 0.02 * amp * (0.5 - 0.5 * cosWave);
      panX = wave * width * 0.018 * amp;
      panY = Math.sin(phase * 2) * height * 0.006 * amp;
      break;
    case 'dutch_tilt':
      scale = 1.08 + 0.018 * amp * Math.abs(wave);
      rollRad = wave * 0.03 * amp; // subtle ~1.7 deg cinema Dutch tilt
      panX = cosWave * width * 0.009 * amp;
      panY = wave * height * 0.005 * amp;
      break;
    case 'dof_parallax':
      scale = 1.042 + 0.022 * amp * (0.5 - 0.5 * cosWave);
      panX = wave * width * 0.013 * amp;
      panY = cosWave * height * 0.008 * amp;
      dofBlurPx = config.depthBlurPx * (0.45 + 0.55 * Math.abs(wave));
      break;
  }

  return {
    scale,
    panX,
    panY,
    rollRad,
    dofBlurPx,
    bgParallax: 0.35,
    midParallax: 1.0,
    fgParallax: 1.75,
  };
}

let cachedNoiseTile: HTMLCanvasElement | null = null;
let cachedNoiseSeed = -1;

function getPaperNoiseTile(seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedNoiseTile && cachedNoiseSeed === seed) return cachedNoiseTile;
  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  const rng = createSeededRng(seed + 4219);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.floor(rng() * 140);
    const warm = Math.floor(rng() * 18);
    img.data[i] = Math.min(255, v + warm);
    img.data[i + 1] = Math.min(255, v + Math.floor(warm * 0.6));
    img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(rng() * 68);
  }
  g.putImageData(img, 0, 0);
  cachedNoiseTile = c;
  cachedNoiseSeed = seed;
  return c;
}

/**
 * Renders the selected surface texture layer (subtle, crisp, never muddy).
 */
export function renderMotionVariationBackgroundTexture(
  ctx: CanvasRenderingContext2D,
  config: MotionVariationConfig,
  width: number,
  height: number,
  t: number
): void {
  const phase = t * TWO_PI;
  const { palette, texture, seed } = config;
  ctx.save();

  if (texture === 'mesh_gradient') {
    const blobs = [
      { x: 0.22 + 0.08 * Math.cos(phase), y: 0.28 + 0.07 * Math.sin(phase), r: 0.56, col: palette.primary },
      { x: 0.78 + 0.07 * Math.sin(phase), y: 0.68 + 0.08 * Math.cos(phase), r: 0.52, col: palette.secondary },
      { x: 0.52 + 0.09 * Math.cos(phase + 1.4), y: 0.18 + 0.06 * Math.sin(phase + 1.4), r: 0.42, col: palette.accent },
    ];
    ctx.globalCompositeOperation = palette.isDark ? 'screen' : 'multiply';
    for (const b of blobs) {
      const grad = ctx.createRadialGradient(
        width * b.x,
        height * b.y,
        0,
        width * b.x,
        height * b.y,
        Math.max(width, height) * b.r
      );
      grad.addColorStop(0, rgba(b.col, palette.isDark ? 0.24 : 0.14));
      grad.addColorStop(1, rgba(b.col, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (texture === 'subtle_grid') {
    const step = Math.max(28, Math.round(Math.min(width, height) / 14));
    const offsetX = (Math.sin(phase) * step * 0.35);
    const offsetY = (Math.cos(phase) * step * 0.25);
    ctx.strokeStyle = rgba(palette.textColor, palette.isDark ? 0.07 : 0.06);
    ctx.lineWidth = Math.max(1, height / 1080);
    ctx.beginPath();
    for (let x = -step; x <= width + step; x += step) {
      ctx.moveTo(x + offsetX, 0);
      ctx.lineTo(x + offsetX, height);
    }
    for (let y = -step; y <= height + step; y += step) {
      ctx.moveTo(0, y + offsetY);
      ctx.lineTo(width, y + offsetY);
    }
    ctx.stroke();

    // Accent corner crosshair dots
    ctx.fillStyle = rgba(palette.accent, palette.isDark ? 0.24 : 0.28);
    for (let x = step; x < width; x += step * 3) {
      for (let y = step; y < height; y += step * 3) {
        ctx.beginPath();
        ctx.arc(x + offsetX, y + offsetY, Math.max(1.5, height / 420), 0, TWO_PI);
        ctx.fill();
      }
    }
  } else if (texture === 'glassmorphism') {
    const panes = [
      { x: 0.12 + 0.03 * Math.sin(phase), y: 0.15, w: 0.38, h: 0.62, rot: -0.07 },
      { x: 0.56 - 0.03 * Math.cos(phase), y: 0.24, w: 0.34, h: 0.54, rot: 0.06 },
    ];
    for (const p of panes) {
      ctx.save();
      ctx.translate(width * (p.x + p.w * 0.5), height * (p.y + p.h * 0.5));
      ctx.rotate(p.rot + Math.sin(phase) * 0.012);
      const rw = width * p.w;
      const rh = height * p.h;
      const r = Math.min(rw, rh) * 0.08;
      ctx.fillStyle = rgba(palette.isDark ? '#ffffff' : palette.primary, palette.isDark ? 0.05 : 0.045);
      ctx.strokeStyle = rgba(palette.textColor, palette.isDark ? 0.13 : 0.12);
      ctx.lineWidth = Math.max(1.2, height / 720);
      drawRoundedRectPath(ctx, -rw / 2, -rh / 2, rw, rh, r);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (texture === 'paper_noise' || texture === 'grain') {
    const tile = getPaperNoiseTile(seed + (texture === 'paper_noise' ? 91 : 0));
    if (tile) {
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern) {
        const sx = Math.floor(Math.sin(phase * 3) * 48);
        const sy = Math.floor(Math.cos(phase * 2) * 36);
        ctx.globalAlpha = texture === 'paper_noise' ? 0.38 : 0.26;
        ctx.translate(sx, sy);
        ctx.fillStyle = pattern;
        ctx.fillRect(-sx, -sy, width, height);
      }
    }
  }

  ctx.restore();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCardSurface(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  palette: MotionColorSurface,
  alpha = 0.86
): void {
  ctx.save();
  ctx.fillStyle = rgba(palette.surface, palette.isDark ? alpha * 0.72 : alpha * 0.86);
  ctx.strokeStyle = rgba(palette.isDark ? palette.accent : palette.primary, palette.isDark ? 0.36 : 0.24);
  ctx.lineWidth = Math.max(1.2, h * 0.008);
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.stroke();

  // Subtle top glossy highlight edge
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1);
  ctx.lineTo(x + w - r, y + 1);
  ctx.strokeStyle = rgba('#ffffff', palette.isDark ? 0.14 : 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawProceduralProp(
  ctx: CanvasRenderingContext2D,
  config: MotionVariationConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  animProgress: number
): void {
  const { palette, propKind, seed } = config;
  const phase = t * TWO_PI;
  const rng = createSeededRng(seed + 77);
  ctx.save();

  if (propKind === 'animated_chart') {
    const bars = 6;
    const padX = w * 0.12;
    const padY = h * 0.2;
    const innerW = w - padX * 2;
    const innerH = h - padY * 1.8;
    const gap = innerW * 0.08;
    const barW = (innerW - gap * (bars - 1)) / bars;

    for (let i = 0; i < bars; i++) {
      const baseH = 0.3 + rng() * 0.65;
      const pulse = 0.88 + 0.12 * Math.sin(phase * 2 + i * 0.9);
      const bh = innerH * clamp(baseH * animProgress * pulse, 0.05, 1);
      const bx = x + padX + i * (barW + gap);
      const by = y + h - padY * 0.75 - bh;
      const g = ctx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, i === bars - 1 ? palette.accent : palette.secondary);
      g.addColorStop(1, rgba(palette.primary, 0.45));
      ctx.fillStyle = g;
      drawRoundedRectPath(ctx, bx, by, barW, bh, barW * 0.32);
      ctx.fill();
    }
    // Trendline curve above bars
    ctx.beginPath();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(2, h * 0.022);
    for (let i = 0; i < bars; i++) {
      const px = x + padX + i * (barW + gap) + barW / 2;
      const py = y + padY + innerH * (0.62 - (i / Math.max(1, bars - 1)) * 0.42 + Math.sin(phase + i) * 0.04);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else if (propKind === 'kpi_counter') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.48;
    const r = Math.min(w, h) * 0.32;
    const pct = clamp(config.metricTarget / 100, 0.1, 0.99);
    const val = Math.round(config.metricTarget * clamp(animProgress, 0.1, 1) * (0.94 + 0.06 * Math.sin(phase)));

    // Track ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TWO_PI);
    ctx.strokeStyle = rgba(palette.textColor, 0.14);
    ctx.lineWidth = Math.max(4, r * 0.18);
    ctx.stroke();

    // Active progress arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TWO_PI * pct * clamp(animProgress, 0.08, 1));
    ctx.strokeStyle = palette.accent;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(4, r * 0.18);
    ctx.stroke();

    ctx.fillStyle = palette.textColor;
    ctx.font = `700 ${Math.max(16, Math.round(r * 0.62))}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${val}%`, cx, cy - r * 0.05);

    ctx.fillStyle = palette.mutedTextColor;
    ctx.font = `600 ${Math.max(9, Math.round(r * 0.25))}px ${FONT_STACK}`;
    ctx.fillText(config.metricLabel, cx, cy + r * 0.42);
  } else if (propKind === 'wave_bars') {
    const bars = 12;
    const padX = w * 0.1;
    const innerW = w - padX * 2;
    const gap = innerW * 0.04;
    const barW = (innerW - gap * (bars - 1)) / bars;
    const midY = y + h * 0.5;
    for (let i = 0; i < bars; i++) {
      const env = Math.sin(((i + 0.5) / bars) * Math.PI);
      const bh = h * 0.62 * env * (0.35 + 0.65 * Math.abs(Math.sin(phase * 2 + i * 0.55)));
      const bx = x + padX + i * (barW + gap);
      ctx.fillStyle = i % 2 === 0 ? palette.accent : palette.secondary;
      drawRoundedRectPath(ctx, bx, midY - bh / 2, barW, bh, barW * 0.48);
      ctx.fill();
    }
  } else if (propKind === 'orbit_badge') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const baseR = Math.min(w, h) * 0.34;
    for (let ring = 0; ring < 3; ring++) {
      const r = baseR * (0.52 + ring * 0.26);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * (ring === 1 ? 0.45 : 0.72), phase * (ring % 2 === 0 ? 1 : -1) * 0.5 + ring * 0.8, 0, TWO_PI);
      ctx.strokeStyle = rgba(ring === 0 ? palette.accent : palette.secondary, 0.75 - ring * 0.16);
      ctx.lineWidth = Math.max(1.5, baseR * 0.04);
      ctx.stroke();

      const dotA = phase * (ring + 1) + ring * 2.1;
      const dx = cx + Math.cos(dotA) * r;
      const dy = cy + Math.sin(dotA) * r * (ring === 1 ? 0.45 : 0.72);
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(3, baseR * 0.09), 0, TWO_PI);
      ctx.fillStyle = palette.accent;
      ctx.fill();
    }
  } else if (propKind === 'spark_rings') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const maxR = Math.min(w, h) * 0.42;
    for (let i = 0; i < 4; i++) {
      const p = (t + i / 4) % 1;
      const r = Math.max(4, p * maxR);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      ctx.strokeStyle = rgba(i % 2 === 0 ? palette.accent : palette.secondary, (1 - p) * 0.75);
      ctx.lineWidth = Math.max(1.8, (1 - p) * maxR * 0.06);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 0.18, 0, TWO_PI);
    ctx.fillStyle = palette.accent;
    ctx.fill();
  } else {
    // blueprint_frame
    const pad = Math.min(w, h) * 0.14;
    const bx = x + pad;
    const by = y + pad;
    const bw = w - pad * 2;
    const bh = h - pad * 2;
    ctx.strokeStyle = rgba(palette.accent, 0.7);
    ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.014);
    const arm = Math.min(bw, bh) * 0.22;
    // 4 crisp corner brackets
    const drawCorner = (px: number, py: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(px + dx * arm, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + dy * arm);
      ctx.stroke();
    };
    drawCorner(bx, by, 1, 1);
    drawCorner(bx + bw, by, -1, 1);
    drawCorner(bx, by + bh, 1, -1);
    drawCorner(bx + bw, by + bh, -1, -1);

    // Animated diagonal scan line
    const scanY = by + bh * (0.1 + 0.8 * (0.5 - 0.5 * Math.cos(phase)));
    ctx.beginPath();
    ctx.moveTo(bx + arm * 0.4, scanY);
    ctx.lineTo(bx + bw - arm * 0.4, scanY);
    ctx.strokeStyle = rgba(palette.secondary, 0.65);
    ctx.stroke();
  }

  ctx.restore();
}

function drawMotionTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  color: string,
  align: CanvasTextAlign,
  weight: 600 | 700 | 800,
  easedEnter: number,
  preset: MotionEasingPreset,
  directionSign = 1
): void {
  if (!text) return;
  ctx.save();
  let offsetX = 0;
  let offsetY = 0;
  let scale = 1;
  const inv = 1 - easedEnter;

  if (preset === 'whip_pan') {
    offsetX = inv * maxWidth * 0.36 * directionSign;
  } else if (preset === 'parallax_drift') {
    offsetY = inv * fontSize * 0.9;
    offsetX = inv * fontSize * 0.5 * directionSign;
  } else if (preset === 'spring' || preset === 'elastic' || preset === 'overshoot') {
    scale = 0.78 + 0.22 * easedEnter;
    offsetY = inv * fontSize * 0.55;
  } else if (preset === 'staggered_mask_reveal') {
    ctx.beginPath();
    ctx.rect(
      align === 'center' ? x - maxWidth * 0.6 : align === 'right' ? x - maxWidth : x - 8,
      y - fontSize * 1.15,
      maxWidth * 1.2,
      fontSize * 1.65 * clamp(easedEnter, 0, 1.05)
    );
    ctx.clip();
  }

  ctx.translate(x + offsetX, y + offsetY);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(easedEnter * 1.25, 0, 1);
  ctx.font = `${weight} ${Math.max(12, Math.round(fontSize))}px ${FONT_STACK}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}

/**
 * Renders the dynamic template layout, procedural visual props, and motion choreography.
 * Safely preserves Bengali & English rendering and keeps contrast readable.
 */
export function renderMotionVariationTemplateAndProps(
  ctx: CanvasRenderingContext2D,
  config: MotionVariationConfig,
  width: number,
  height: number,
  t: number
): void {
  const { layout, motionPreset, palette, pacing, showTextOverlay } = config;
  const cam = computeVariationCameraState(config, t, width, height);
  const phase = t * TWO_PI;

  const p0 = getStaggeredElementProgress(t, 0, pacing);
  const p1 = getStaggeredElementProgress(t, 1, pacing);
  const p2 = getStaggeredElementProgress(t, 2, pacing);

  const e0 = evalMotionEasing(motionPreset, p0.enter);
  const e1 = evalMotionEasing(motionPreset, p1.enter);
  const e2 = evalMotionEasing(motionPreset, p2.enter);

  const unit = Math.min(width, height);
  const pad = unit * 0.065;
  const r = unit * 0.028;

  ctx.save();
  // Subtle mid-ground parallax offset for layout elements
  ctx.translate(cam.panX * cam.midParallax * 0.4, cam.panY * cam.midParallax * 0.4);

  if (layout === 'split_screen') {
    const splitX = width * 0.52;
    // Left structural accent panel
    ctx.save();
    ctx.globalAlpha = 0.24 + 0.08 * e0;
    const panelGrad = ctx.createLinearGradient(0, 0, splitX, height);
    panelGrad.addColorStop(0, palette.primary);
    panelGrad.addColorStop(1, palette.secondary);
    ctx.fillStyle = panelGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(splitX + Math.sin(phase) * width * 0.02, 0);
    ctx.lineTo(splitX - width * 0.04 + Math.sin(phase) * width * 0.02, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Right prop glass card
    const cardW = width * 0.38;
    const cardH = height * 0.56;
    const cardX = width - pad - cardW;
    const cardY = (height - cardH) * 0.5 + (1 - e1) * height * 0.06;
    drawCardSurface(ctx, cardX, cardY, cardW, cardH, r, palette, 0.78);
    drawProceduralProp(ctx, config, cardX, cardY, cardW, cardH, t, Math.max(0.25, e2));

    if (showTextOverlay) {
      drawMotionTextBlock(ctx, config.headlineText, pad, height * 0.44, splitX - pad * 1.8, unit * 0.072, palette.textColor, 'left', 800, e0, motionPreset, -1);
      drawMotionTextBlock(ctx, config.subtitleText, pad, height * 0.56, splitX - pad * 1.8, unit * 0.032, palette.mutedTextColor, 'left', 600, e1, motionPreset, -1);
    }
  } else if (layout === 'bento_grid') {
    const gap = unit * 0.024;
    const usableW = width - pad * 2;
    const usableH = height - pad * 2;
    const col1W = usableW * 0.58;
    const col2W = usableW - col1W - gap;
    const topH = usableH * 0.58;
    const botH = usableH - topH - gap;

    // Hero bento card (top-left)
    const c1Y = pad + (1 - e0) * unit * 0.05;
    drawCardSurface(ctx, pad, c1Y, col1W, topH, r, palette, 0.72);
    if (showTextOverlay) {
      drawMotionTextBlock(ctx, config.headlineText, pad + unit * 0.04, c1Y + topH * 0.42, col1W - unit * 0.08, unit * 0.068, palette.textColor, 'left', 800, e0, motionPreset, -1);
      drawMotionTextBlock(ctx, config.subtitleText, pad + unit * 0.04, c1Y + topH * 0.62, col1W - unit * 0.08, unit * 0.029, palette.mutedTextColor, 'left', 600, e1, motionPreset, -1);
    }

    // Accent visual prop card (top-right)
    const c2X = pad + col1W + gap;
    drawCardSurface(ctx, c2X, pad + (1 - e1) * unit * 0.07, col2W, topH + gap + botH * 0.48, r, palette, 0.78);
    drawProceduralProp(ctx, config, c2X, pad + (1 - e1) * unit * 0.07, col2W, topH + gap + botH * 0.48, t, Math.max(0.2, e2));

    // Bottom metric strip cards
    const bY = pad + topH + gap + (1 - e2) * unit * 0.05;
    drawCardSurface(ctx, pad, bY, col1W * 0.48, botH, r * 0.85, palette, 0.68);
    drawCardSurface(ctx, pad + col1W * 0.5 + gap * 0.5, bY, col1W * 0.5 - gap * 0.5, botH, r * 0.85, palette, 0.68);

    // Animated accent bar inside bottom-left card
    const barMaxW = col1W * 0.36;
    ctx.fillStyle = palette.accent;
    drawRoundedRectPath(ctx, pad + unit * 0.03, bY + botH * 0.58, barMaxW * clamp(0.45 + 0.55 * e2, 0.1, 1), botH * 0.14, 8);
    ctx.fill();

    // Accent pulse dots inside bottom-right card
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const dx = pad + col1W * 0.5 + gap * 0.5 + unit * 0.05 + i * unit * 0.048;
      const dy = bY + botH * 0.5 + Math.sin(phase * 2 + i) * botH * 0.14;
      ctx.arc(dx, dy, unit * 0.012, 0, TWO_PI);
      ctx.fillStyle = i % 2 === 0 ? palette.secondary : palette.accent;
      ctx.fill();
    }
  } else if (layout === 'kinetic_typography') {
    // Diagonal kinetic accent ribbons
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate(-0.12 + Math.sin(phase) * 0.02);
    ctx.fillStyle = palette.primary;
    ctx.fillRect(-width, -height * 0.14, width * 2, height * 0.28);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-width, height * 0.16, width * 2, height * 0.025);
    ctx.restore();

    if (showTextOverlay) {
      drawMotionTextBlock(ctx, config.headlineText.toUpperCase(), width * 0.5, height * 0.44, width * 0.84, unit * 0.115, palette.textColor, 'center', 800, e0, motionPreset, 1);
      drawMotionTextBlock(ctx, config.subtitleText, width * 0.5, height * 0.62, width * 0.72, unit * 0.036, palette.accent, 'center', 700, e1, motionPreset, -1);
    }

    // Subtle animated prop badge in bottom-right corner
    drawProceduralProp(ctx, config, width - pad - unit * 0.26, height - pad - unit * 0.22, unit * 0.26, unit * 0.22, t, Math.max(0.25, e2));
  } else if (layout === 'floating_cards') {
    const cards = [
      { x: width * 0.08, y: height * 0.2 + Math.sin(phase) * unit * 0.02, w: width * 0.34, h: height * 0.56, rot: -0.045, e: e0 },
      { x: width * 0.58, y: height * 0.16 + Math.cos(phase) * unit * 0.022, w: width * 0.34, h: height * 0.58, rot: 0.04, e: e1 },
    ];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      ctx.save();
      ctx.translate(c.x + c.w * 0.5, c.y + c.h * 0.5 + (1 - c.e) * unit * 0.06);
      ctx.rotate(c.rot + Math.sin(phase + i * 1.4) * 0.012);
      drawCardSurface(ctx, -c.w * 0.5, -c.h * 0.5, c.w, c.h, r, palette, 0.78);
      if (i === 0 && showTextOverlay) {
        drawMotionTextBlock(ctx, config.headlineText, 0, -c.h * 0.12, c.w * 0.82, unit * 0.056, palette.textColor, 'center', 800, e0, motionPreset, -1);
        drawMotionTextBlock(ctx, config.subtitleText, 0, c.h * 0.16, c.w * 0.78, unit * 0.027, palette.mutedTextColor, 'center', 600, e1, motionPreset, 1);
      } else if (i === 1) {
        drawProceduralProp(ctx, config, -c.w * 0.44, -c.h * 0.44, c.w * 0.88, c.h * 0.88, t, Math.max(0.25, e2));
      }
      ctx.restore();
    }
  } else if (layout === 'editorial_magazine') {
    // Crisp editorial vertical rule & masthead strip
    ctx.save();
    ctx.strokeStyle = rgba(palette.accent, 0.65);
    ctx.lineWidth = Math.max(2, unit * 0.005);
    ctx.beginPath();
    ctx.moveTo(pad, pad + unit * 0.04);
    ctx.lineTo(width - pad, pad + unit * 0.04);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(width * 0.58, pad + unit * 0.08);
    ctx.lineTo(width * 0.58, height - pad);
    ctx.strokeStyle = rgba(palette.textColor, 0.16);
    ctx.stroke();
    ctx.restore();

    if (showTextOverlay) {
      drawMotionTextBlock(ctx, config.metricLabel, pad, pad + unit * 0.012, width * 0.3, unit * 0.026, palette.accent, 'left', 700, e0, motionPreset, -1);
      drawMotionTextBlock(ctx, config.headlineText, pad, height * 0.46, width * 0.46, unit * 0.074, palette.textColor, 'left', 800, e0, motionPreset, -1);
      drawMotionTextBlock(ctx, config.subtitleText, pad, height * 0.62, width * 0.46, unit * 0.03, palette.mutedTextColor, 'left', 600, e1, motionPreset, -1);
    }

    // Editorial right-column visual plate
    const plateX = width * 0.62;
    const plateY = pad + unit * 0.11;
    const plateW = width - pad - plateX;
    const plateH = height - plateY - pad;
    drawCardSurface(ctx, plateX, plateY, plateW, plateH, r * 0.6, palette, 0.62);
    drawProceduralProp(ctx, config, plateX, plateY, plateW, plateH, t, Math.max(0.25, e2));
  } else {
    // center_hero
    const propSize = unit * 0.38;
    const px = width * 0.5 - propSize * 0.5;
    const py = height * 0.16;
    drawProceduralProp(ctx, config, px, py, propSize, propSize * 0.78, t, Math.max(0.25, e0));

    if (showTextOverlay) {
      drawMotionTextBlock(ctx, config.headlineText, width * 0.5, height * 0.64, width * 0.76, unit * 0.082, palette.textColor, 'center', 800, e1, motionPreset, 1);
      drawMotionTextBlock(ctx, config.subtitleText, width * 0.5, height * 0.76, width * 0.64, unit * 0.032, palette.mutedTextColor, 'center', 600, e2, motionPreset, -1);
    }

    // Accent underline pill
    const lineW = unit * 0.16 * clamp(e1, 0.15, 1);
    ctx.fillStyle = palette.accent;
    drawRoundedRectPath(ctx, width * 0.5 - lineW * 0.5, height * 0.83, lineW, Math.max(4, unit * 0.008), 8);
    ctx.fill();
  }

  // Foreground subtle parallax accent dust/marks for genuine 3-plane depth
  ctx.save();
  ctx.translate(cam.panX * cam.fgParallax * 0.6, cam.panY * cam.fgParallax * 0.6);
  const fgRng = createSeededRng(config.seed + 911);
  for (let i = 0; i < 6; i++) {
    const fx = width * (0.08 + fgRng() * 0.84) + Math.sin(phase + i * 1.7) * unit * 0.025;
    const fy = height * (0.08 + fgRng() * 0.84) + Math.cos(phase + i * 1.3) * unit * 0.02;
    const fr = unit * (0.006 + fgRng() * 0.01);
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, TWO_PI);
    ctx.fillStyle = rgba(i % 2 === 0 ? palette.accent : palette.secondary, 0.28);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();
}

/**
 * Applies a subtle seamless loop-boundary transition (Luma Wipe, Shape Morph, or Motion Blur).
 */
export function renderMotionVariationTransition(
  ctx: CanvasRenderingContext2D,
  config: MotionVariationConfig,
  width: number,
  height: number,
  t: number
): void {
  const trDur = clamp(config.pacing.transitionDuration, 0.08, 0.18);
  // Active gently around loop boundary (t near 0 or 1)
  const distFromEdge = Math.min(t, 1 - t);
  if (distFromEdge >= trDur) return;

  const strength = Math.pow(1 - distFromEdge / trDur, 2);
  ctx.save();

  if (config.transition === 'luma_wipe') {
    const sweepX = width * (t < 0.5 ? t / trDur : 1 - (1 - t) / trDur);
    const grad = ctx.createLinearGradient(sweepX - width * 0.18, 0, sweepX + width * 0.18, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, rgba(config.palette.accent, strength * 0.34));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (config.transition === 'shape_morph') {
    const maxR = Math.hypot(width, height) * 0.65;
    const r = Math.max(10, maxR * (1 - strength * 0.85));
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, r, 0, TWO_PI);
    ctx.strokeStyle = rgba(config.palette.accent, strength * 0.52);
    ctx.lineWidth = Math.max(4, Math.min(width, height) * 0.04 * strength);
    ctx.stroke();
  } else {
    // motion_blur streak sweep
    const streaks = 8;
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < streaks; i++) {
      const sy = (height / streaks) * (i + 0.5);
      const grad = ctx.createLinearGradient(0, sy, width, sy);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, rgba(i % 2 === 0 ? config.palette.accent : config.palette.secondary, strength * 0.14));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, sy - height * 0.025, width, height * 0.05);
    }
  }

  ctx.restore();
}
