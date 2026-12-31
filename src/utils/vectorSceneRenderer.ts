export type MotionArtStyle = '2d_vector' | '3d_render' | 'ui_mesh' | 'line_art' | 'abstract';

export const ALL_MOTION_ART_STYLES: MotionArtStyle[] = [
  '2d_vector',
  '3d_render',
  'ui_mesh',
  'line_art',
  'abstract',
];

export const MOTION_ART_STYLES: Array<{
  id: MotionArtStyle;
  label: string;
  promptHint: string;
}> = [
  {
    id: '2d_vector',
    label: '2D Vector',
    promptHint:
      'Crisp high-class flat-editorial 2D vector illustration with sharp geometry, rich atmospheric depth layers, harmonious multi-stop lighting gradients, reflective wet/water surfaces, subtle glow halos, and smooth parallax motion.',
  },
  {
    id: '3d_render',
    label: '3D Render',
    promptHint:
      'Layered pseudo-3D vector render using directional shaded planes, rim highlights, perspective depth separation, soft volumetric lighting halos, frosted translucency, and smooth cinematic camera glide.',
  },
  {
    id: 'ui_mesh',
    label: 'UI Mesh',
    promptHint:
      'Sleek modern SaaS/corporate/fintech composition with translucent frosted-glass cards, glowing wave ribbons, crisp minimalist grids, animated chart bars, luminous accent nodes, and poised motion.',
  },
  {
    id: 'line_art',
    label: 'Line Art',
    promptHint:
      'Luxury editorial vector line-art on a rich moody or gallery backdrop with crisp thin strokes, architectural wireframes, geometric precision, glowing accent lines, and serene motion.',
  },
  {
    id: 'abstract',
    label: 'Abstract',
    promptHint:
      'Refined contemporary commercial abstract motion art strictly reflecting the exact mood, objects, lighting, and colors described in the prompt, with sleek balanced forms and zero cluttered filler.',
  },
];

export type VectorAnimKind =
  | 'none'
  | 'parallax'
  | 'float'
  | 'drift'
  | 'sway'
  | 'pulse'
  | 'shimmer'
  | 'rotate'
  | 'scaleBreath';

export interface VectorAnimConfig {
  kind: VectorAnimKind;
  ampX?: number;
  ampY?: number;
  ampDeg?: number;
  ampOpacity?: number;
  ampScale?: number;
  cycles?: number;
  phaseOffset?: number;
}

export type VectorBlendMode = 'source-over' | 'screen' | 'lighter' | 'multiply' | 'overlay';

export type VectorElementType =
  | 'rect'
  | 'circle'
  | 'ellipse'
  | 'polygon'
  | 'line'
  | 'path'
  | 'sun'
  | 'moon'
  | 'water'
  | 'wetRoad'
  | 'building'
  | 'cityRow'
  | 'jetty'
  | 'neonSign'
  | 'umbrellaPerson'
  | 'vehicle'
  | 'cloud'
  | 'smoke'
  | 'steam'
  | 'rain'
  | 'snow'
  | 'bokeh'
  | 'rays'
  | 'stars'
  | 'aurora'
  | 'waveRibbon'
  | 'mountain'
  | 'mountainRange'
  | 'tree'
  | 'pineRow'
  | 'boat'
  | 'bird'
  | 'card'
  | 'grid'
  | 'helix'
  | 'ringOrbit'
  | 'particles'
  | 'lanterns'
  | 'fogBand'
  | 'lightning'
  | 'repeat';

export interface MotionVectorElement {
  type: VectorElementType;
  layer?: string;
  label?: string;
  blendMode?: VectorBlendMode;
  // Shared styling
  fill?: string;
  gradTo?: string;
  gradDir?: 'v' | 'h' | 'r';
  stroke?: string;
  strokeWidth?: number;
  dash?: number[];
  opacity?: number;
  glow?: number;
  glowColor?: string;
  // Rect / Building / Jetty / Water / Card / Mountain / WetRoad / NeonSign / CityRow / PineRow / FogBand
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rx?: number;
  // Circle / Ellipse / Sun / Moon / Cloud / Tree / Boat / Smoke / Steam / Bird / Rays / Helix / RingOrbit
  cx?: number;
  cy?: number;
  r?: number;
  ry?: number;
  // Line
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  // Polygon (array or compact string "x1,y1 x2,y2 ...")
  points?: Array<[number, number]>;
  // Path (strictly sanitized safe SVG commands)
  d?: string;
  // Multi-part / procedural fields
  sideColor?: string; // shaded face / trunk / shadow / secondary color
  accentColor?: string; // windows / ripples / sail / neon / snow caps / bar chart
  colors?: string[]; // reflection pools / palette list for procedural rows
  cols?: number; // window cols / card bars / count
  rows?: number; // window rows
  count?: number; // rain/snow/particles/rays/buildings/trees/peaks/stars/bokeh/lanterns
  litRatio?: number; // 0..1 lit windows ratio
  antenna?: boolean; // building spire
  pilingCount?: number; // jetty vertical pilings
  pilingHeight?: number; // jetty piling drop height
  railing?: boolean; // jetty top guardrail
  sunX?: number; // water reflection hotspot X
  rippleCount?: number; // water shimmer count
  treeStyle?: 'pine' | 'round' | 'palm';
  shape?: string; // particle shape ('dot'|'spark'|'bubble'|'petal'|'leaf'|'star'|'diamond'|'dash') | repeat child ('rect'|'circle'|'ellipse'|'line')
  direction?: number; // motion direction (-1 left, +1 right)
  speed?: number; // seamless cycle multiplier (1..4)
  angleDeg?: number; // rain slant / ray spread
  spreadDeg?: number; // rays spread
  amp?: number; // wave amplitude / oscillation
  freq?: number; // wave frequency
  size?: number; // particle / bokeh / star size
  dx?: number; // repeat step X
  dy?: number; // repeat step Y
  seed?: number; // deterministic variation seed
  // Static rotation
  rotateDeg?: number;
  // Seamless loop animation
  anim?: VectorAnimConfig;
}

export type VectorCameraMode =
  | 'orbit'
  | 'dolly_in'
  | 'dolly_out'
  | 'pan_horizontal'
  | 'crane_vertical'
  | 'figure_eight'
  | 'dutch_drift'
  | 'diagonal_glide'
  | 'static';

export const ALL_VECTOR_CAMERA_MODES: VectorCameraMode[] = [
  'orbit',
  'dolly_in',
  'dolly_out',
  'pan_horizontal',
  'crane_vertical',
  'figure_eight',
  'dutch_drift',
  'diagonal_glide',
  'static',
];

export const RANDOMIZABLE_VECTOR_CAMERA_MODES: VectorCameraMode[] = ALL_VECTOR_CAMERA_MODES.filter(
  (m) => m !== 'static'
);

export interface MotionVectorScene {
  artStyle: MotionArtStyle;
  bgType: 'linear' | 'radial';
  bgAngleDeg: number;
  bgColors: string[];
  cameraDriftX: number;
  cameraDriftY: number;
  cameraZoom: number;
  cameraMode?: VectorCameraMode;
  cameraRollDeg?: number;
  mirrorX?: boolean;
  layers?: string[];
  elements: MotionVectorElement[];
}

const TWO_PI = Math.PI * 2;
const VIEW_W = 1920;
const VIEW_H = 1080;

const SAFE_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_PATH_RE = /^[MLHVCSQTAZmlhvcsqtaz0-9.,+\-\s]+$/;

const ALLOWED_TYPES = new Set<VectorElementType>([
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'line',
  'path',
  'sun',
  'moon',
  'water',
  'wetRoad',
  'building',
  'cityRow',
  'jetty',
  'neonSign',
  'umbrellaPerson',
  'vehicle',
  'cloud',
  'smoke',
  'steam',
  'rain',
  'snow',
  'bokeh',
  'rays',
  'stars',
  'aurora',
  'waveRibbon',
  'mountain',
  'mountainRange',
  'tree',
  'pineRow',
  'boat',
  'bird',
  'card',
  'grid',
  'helix',
  'ringOrbit',
  'particles',
  'lanterns',
  'fogBand',
  'lightning',
  'repeat',
]);

const ALLOWED_BLEND = new Set<VectorBlendMode>([
  'source-over',
  'screen',
  'lighter',
  'multiply',
  'overlay',
]);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanHex(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (s === 'none' || s === 'transparent') return 'none';
  if (!SAFE_HEX_RE.test(s)) return fallback;
  if (s.length === 4) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return s.toLowerCase();
}

function hexToRgbaSafe(hex: string, alpha: number): string {
  const c = cleanHex(hex, '#ffffff');
  if (c === 'none') return 'rgba(0,0,0,0)';
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483647) || 1337;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function parsePointsInput(rawPoints: unknown, rawPtsString: unknown): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  if (Array.isArray(rawPoints)) {
    for (const pt of rawPoints.slice(0, 64)) {
      if (Array.isArray(pt) && pt.length >= 2) {
        pts.push([clampNum(pt[0], -400, 2320, 0), clampNum(pt[1], -400, 1480, 0)]);
      } else if (pt && typeof pt === 'object') {
        const po = pt as Record<string, unknown>;
        if (po.x !== undefined && po.y !== undefined) {
          pts.push([clampNum(po.x, -400, 2320, 0), clampNum(po.y, -400, 1480, 0)]);
        }
      }
    }
  }
  if (pts.length === 0 && typeof rawPtsString === 'string') {
    const tokens = rawPtsString
      .trim()
      .split(/[\s;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (const tok of tokens.slice(0, 64)) {
      const parts = tok.split(',');
      if (parts.length >= 2) {
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          pts.push([clampNum(x, -400, 2320, 0), clampNum(y, -400, 1480, 0)]);
        }
      }
    }
  }
  return pts;
}

function parseColorsInput(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((c) => cleanHex(c, ''))
      .filter((c) => c && c !== 'none')
      .slice(0, 8);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[\s,;]+/)
      .map((c) => cleanHex(c, ''))
      .filter((c) => c && c !== 'none')
      .slice(0, 8);
  }
  return [];
}

function normalizeAnimKind(raw: unknown): VectorAnimKind {
  switch (String(raw || '').trim()) {
    case 'parallax':
    case 'float':
    case 'drift':
    case 'sway':
    case 'pulse':
    case 'shimmer':
    case 'rotate':
    case 'scaleBreath':
      return String(raw).trim() as VectorAnimKind;
    default:
      return 'none';
  }
}

export function normalizeMotionArtStyle(raw: unknown): MotionArtStyle {
  switch (String(raw || '').trim()) {
    case '3d_render':
    case 'ui_mesh':
    case 'line_art':
    case 'abstract':
    case '2d_vector':
      return String(raw).trim() as MotionArtStyle;
    default:
      return '2d_vector';
  }
}

function cleanLayerName(raw: unknown, fallback = 'Main Scene'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/\s+/g, ' ').trim().slice(0, 32);
  return trimmed || fallback;
}

function inferDefaultLayer(type: VectorElementType): string {
  switch (type) {
    case 'sun':
    case 'moon':
    case 'stars':
    case 'aurora':
    case 'rays':
    case 'cloud':
    case 'mountain':
    case 'mountainRange':
    case 'cityRow':
    case 'lightning':
      return 'Sky & Backdrop';
    case 'water':
    case 'wetRoad':
    case 'grid':
    case 'fogBand':
      return 'Ground & Reflections';
    case 'rain':
    case 'snow':
    case 'steam':
    case 'smoke':
    case 'bokeh':
    case 'particles':
    case 'lanterns':
    case 'bird':
      return 'Atmosphere & FX';
    default:
      return 'Hero & Subjects';
  }
}

export function getVectorSceneLayers(vs?: MotionVectorScene | null): string[] {
  if (!vs || !Array.isArray(vs.elements) || vs.elements.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(vs.layers)) {
    for (const l of vs.layers) {
      const name = cleanLayerName(l, '');
      if (name && !seen.has(name) && vs.elements.some((e) => (e.layer || inferDefaultLayer(e.type)) === name)) {
        seen.add(name);
        out.push(name);
      }
    }
  }
  for (const el of vs.elements) {
    const name = cleanLayerName(el.layer, inferDefaultLayer(el.type));
    if (!seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

export function sanitizeVectorScene(raw: unknown): MotionVectorScene | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawElements = Array.isArray(obj.elements) ? obj.elements : [];
  if (rawElements.length === 0) return null;

  const rawBg = parseColorsInput(obj.bgColors);
  const bgColors = rawBg.length >= 2 ? rawBg : ['#0b1220', '#1e293b'];

  const elements: MotionVectorElement[] = [];
  for (const item of rawElements.slice(0, 96)) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    const typeRaw = String(e.type || '').trim() as VectorElementType;
    if (!ALLOWED_TYPES.has(typeRaw)) continue;

    const fill = cleanHex(e.fill, typeRaw === 'line' ? 'none' : '');
    const stroke = cleanHex(e.stroke, 'none');
    const gradTo = cleanHex(e.gradTo, '');
    const sideColor = cleanHex(e.sideColor, '');
    const accentColor = cleanHex(e.accentColor, '');
    const colors = parseColorsInput(e.colors);
    const gradDir: 'v' | 'h' | 'r' =
      e.gradDir === 'h' ? 'h' : e.gradDir === 'r' ? 'r' : 'v';
    const blendRaw = String(e.blendMode || 'source-over') as VectorBlendMode;
    const blendMode: VectorBlendMode = ALLOWED_BLEND.has(blendRaw) ? blendRaw : 'source-over';

    const el: MotionVectorElement = {
      type: typeRaw,
      layer: cleanLayerName(e.layer, inferDefaultLayer(typeRaw)),
      label: typeof e.label === 'string' ? e.label.trim().slice(0, 40) : undefined,
      blendMode,
      fill: fill || (typeRaw === 'line' ? 'none' : undefined),
      gradTo: gradTo && gradTo !== 'none' ? gradTo : undefined,
      gradDir,
      sideColor: sideColor && sideColor !== 'none' ? sideColor : undefined,
      accentColor: accentColor && accentColor !== 'none' ? accentColor : undefined,
      colors: colors.length > 0 ? colors : undefined,
      stroke: stroke || 'none',
      strokeWidth: clampNum(e.strokeWidth, 0.5, 48, 2),
      opacity: clampNum(e.opacity, 0, 1, 1),
      glow: clampNum(e.glow, 0, 1, 0),
      glowColor: cleanHex(e.glowColor, '') || undefined,
      rotateDeg: clampNum(e.rotateDeg, -360, 360, 0),
      seed: Math.round(clampNum(e.seed, 1, 999999, 1000 + elements.length * 73)),
    };

    if (Array.isArray(e.dash)) {
      const dash = e.dash
        .map((n) => clampNum(n, 1, 160, 0))
        .filter((n) => n > 0)
        .slice(0, 6);
      if (dash.length > 0) el.dash = dash;
    }

    // Universal spatial params (clamped safely)
    el.x = clampNum(e.x, -600, 2520, 0);
    el.y = clampNum(e.y, -400, 1480, 0);
    el.w = clampNum(e.w, 0, 2800, 0);
    el.h = clampNum(e.h, 0, 1800, 0);
    el.rx = clampNum(e.rx, 0, 1400, 0);
    el.ry = clampNum(e.ry, 0, 1200, 0);
    el.cx = clampNum(e.cx ?? e.x, -600, 2520, 960);
    el.cy = clampNum(e.cy ?? e.y, -400, 1480, 540);
    el.r = clampNum(e.r, 0, 1400, 0);
    el.x1 = clampNum(e.x1, -400, 2320, 0);
    el.y1 = clampNum(e.y1, -400, 1480, 0);
    el.x2 = clampNum(e.x2, -400, 2320, 1920);
    el.y2 = clampNum(e.y2, -400, 1480, 0);

    el.cols = Math.max(0, Math.min(20, Math.round(clampNum(e.cols, 0, 20, 4))));
    el.rows = Math.max(0, Math.min(24, Math.round(clampNum(e.rows, 0, 24, 8))));
    el.count = Math.max(1, Math.min(240, Math.round(clampNum(e.count, 1, 240, 12))));
    el.litRatio = clampNum(e.litRatio, 0, 1, 0.55);
    el.antenna = Boolean(e.antenna);
    el.pilingCount = Math.max(2, Math.min(24, Math.round(clampNum(e.pilingCount, 2, 24, 7))));
    el.pilingHeight = clampNum(e.pilingHeight, 20, 480, 150);
    el.railing = e.railing !== false;
    el.sunX = clampNum(e.sunX, 0, 1920, 960);
    el.rippleCount = Math.max(4, Math.min(32, Math.round(clampNum(e.rippleCount, 4, 32, 14))));
    el.treeStyle = e.treeStyle === 'round' || e.treeStyle === 'palm' ? e.treeStyle : 'pine';
    el.shape = typeof e.shape === 'string' ? e.shape.trim().slice(0, 20) : undefined;
    el.direction = Number(e.direction) < 0 ? -1 : 1;
    el.speed = Math.max(1, Math.min(4, Math.round(clampNum(e.speed, 1, 4, 1))));
    el.angleDeg = clampNum(e.angleDeg, -85, 85, 16);
    el.spreadDeg = clampNum(e.spreadDeg, 10, 360, 180);
    el.amp = clampNum(e.amp, 0, 280, 48);
    el.freq = clampNum(e.freq, 0.25, 10, 2);
    el.size = clampNum(e.size, 0.5, 220, 18);
    el.dx = clampNum(e.dx, -400, 400, 80);
    el.dy = clampNum(e.dy, -400, 400, 0);

    // Per-type sanity checks & defaults
    if (typeRaw === 'rect' || typeRaw === 'building' || typeRaw === 'jetty' || typeRaw === 'card' || typeRaw === 'neonSign') {
      if (el.w <= 0) el.w = typeRaw === 'jetty' ? 760 : typeRaw === 'neonSign' ? 140 : typeRaw === 'card' ? 360 : 140;
      if (el.h <= 0) el.h = typeRaw === 'jetty' ? 28 : typeRaw === 'neonSign' ? 62 : typeRaw === 'card' ? 220 : 360;
      if (el.rx <= 0 && typeRaw === 'card') el.rx = 20;
    } else if (typeRaw === 'water') {
      if (el.y < 100) el.y = 700;
      if (el.w <= 0) el.w = VIEW_W;
      if (el.h <= 0) el.h = Math.max(140, VIEW_H - el.y);
    } else if (typeRaw === 'wetRoad') {
      if (el.y < 240) el.y = 760;
      if (el.w <= 0) el.w = VIEW_W;
      if (el.h <= 0) el.h = Math.max(120, VIEW_H - el.y);
    } else if (typeRaw === 'mountain') {
      if (el.w <= 0) el.w = 620;
      if (el.h <= 0) el.h = 320;
    } else if (typeRaw === 'cityRow') {
      if (el.w <= 0) el.w = VIEW_W + 160;
      if (el.h <= 0) el.h = 460;
      if (el.y <= 0) el.y = 780;
    } else if (typeRaw === 'pineRow') {
      if (el.w <= 0) el.w = VIEW_W + 200;
      if (el.h <= 0) el.h = 240;
      if (el.y <= 0) el.y = 820;
    } else if (typeRaw === 'mountainRange') {
      if (el.w <= 0) el.w = VIEW_W + 200;
      if (el.h <= 0) el.h = 300;
      if (el.y <= 0) el.y = 740;
    } else if (typeRaw === 'fogBand') {
      if (el.w <= 0) el.w = VIEW_W;
      if (el.h <= 0) el.h = 220;
      if (el.y <= 0) el.y = 660;
    } else if (typeRaw === 'circle' || typeRaw === 'sun' || typeRaw === 'moon' || typeRaw === 'smoke') {
      if (el.r <= 0) el.r = typeRaw === 'sun' || typeRaw === 'moon' ? 78 : typeRaw === 'smoke' ? 28 : 24;
    } else if (typeRaw === 'ellipse' || typeRaw === 'cloud' || typeRaw === 'boat' || typeRaw === 'bird') {
      if (el.rx <= 0) el.rx = el.w > 0 ? el.w * 0.5 : el.r > 0 ? el.r : typeRaw === 'cloud' ? 110 : typeRaw === 'boat' ? 66 : 18;
      if (el.ry <= 0) el.ry = el.h > 0 ? el.h * 0.5 : el.r > 0 ? el.r : typeRaw === 'cloud' ? 36 : typeRaw === 'boat' ? 22 : 8;
    } else if (typeRaw === 'tree') {
      if (el.h <= 0) el.h = 140;
    } else if (typeRaw === 'umbrellaPerson') {
      if (el.h <= 0) el.h = 115;
    } else if (typeRaw === 'vehicle') {
      if (el.w <= 0) el.w = 180;
      if (el.h <= 0) el.h = 56;
    } else if (typeRaw === 'waveRibbon') {
      if (el.y <= 0) el.y = 540;
      if (el.h <= 0) el.h = 90;
    } else if (typeRaw === 'line') {
      if (!el.stroke || el.stroke === 'none') {
        el.stroke = el.fill && el.fill !== 'none' ? el.fill : '#ffffff';
      }
      el.fill = 'none';
    } else if (typeRaw === 'polygon') {
      const pts = parsePointsInput(e.points, e.pts);
      if (pts.length < 3) continue;
      el.points = pts;
    } else if (typeRaw === 'path') {
      const d = typeof e.d === 'string' ? e.d.trim() : '';
      if (!d || d.length > 2600 || !SAFE_PATH_RE.test(d)) continue;
      el.d = d;
    }

    if (e.anim && typeof e.anim === 'object') {
      const a = e.anim as Record<string, unknown>;
      const kind = normalizeAnimKind(a.kind);
      if (kind !== 'none') {
        el.anim = {
          kind,
          ampX: clampNum(a.ampX, -260, 260, 0),
          ampY: clampNum(a.ampY, -160, 160, 0),
          ampDeg: clampNum(a.ampDeg, -45, 45, 0),
          ampOpacity: clampNum(a.ampOpacity, 0, 0.55, 0),
          ampScale: clampNum(a.ampScale, 0, 0.25, 0),
          cycles: Math.max(1, Math.min(4, Math.round(clampNum(a.cycles, 1, 4, 1)))),
          phaseOffset: clampNum(a.phaseOffset, 0, TWO_PI, 0),
        };
      }
    }

    elements.push(el);
  }

  if (elements.length < 4) return null;

  const explicitLayers = Array.isArray(obj.layers)
    ? obj.layers.map((l) => cleanLayerName(l, '')).filter(Boolean).slice(0, 8)
    : undefined;

  const rawCamMode = typeof obj.cameraMode === 'string' ? obj.cameraMode.trim() : '';
  const cameraMode: VectorCameraMode | undefined = ALL_VECTOR_CAMERA_MODES.includes(
    rawCamMode as VectorCameraMode
  )
    ? (rawCamMode as VectorCameraMode)
    : undefined;

  return {
    artStyle: normalizeMotionArtStyle(obj.artStyle),
    bgType: obj.bgType === 'radial' ? 'radial' : 'linear',
    bgAngleDeg: clampNum(obj.bgAngleDeg, 0, 360, 180),
    bgColors,
    cameraDriftX: clampNum(obj.cameraDriftX, -48, 48, 16),
    cameraDriftY: clampNum(obj.cameraDriftY, -28, 28, 5),
    cameraZoom: clampNum(obj.cameraZoom, 0, 0.09, 0.025),
    ...(cameraMode ? { cameraMode } : {}),
    ...(typeof obj.cameraRollDeg === 'number' && Number.isFinite(obj.cameraRollDeg)
      ? { cameraRollDeg: clampNum(obj.cameraRollDeg, -6, 6, 0) }
      : {}),
    ...(obj.mirrorX === true ? { mirrorX: true } : {}),
    layers: explicitLayers,
    elements,
  };
}

export interface VectorSceneSignature {
  artStyle: MotionArtStyle;
  bgType: 'linear' | 'radial';
  bgAngleDeg: number;
  bgColors: string[];
  cameraMode: VectorCameraMode;
  mirrorX: boolean;
  elementKey: string;
}

export function getVectorSceneSignature(vs: MotionVectorScene): VectorSceneSignature {
  const counts = new Map<string, number>();
  for (const el of vs.elements) {
    counts.set(el.type, (counts.get(el.type) || 0) + 1);
  }
  const elementKey = Array.from(counts.keys()).sort().join(',');
  return {
    artStyle: vs.artStyle,
    bgType: vs.bgType,
    bgAngleDeg: Math.round(vs.bgAngleDeg) % 360,
    bgColors: vs.bgColors.slice(0, 4).map((c) => c.toLowerCase()),
    cameraMode: vs.cameraMode ?? 'orbit',
    mirrorX: Boolean(vs.mirrorX),
    elementKey,
  };
}

function hexToHslSimple(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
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
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

function hslToHexSimple(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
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
  const toH = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function shiftHexSubtle(hex: string, hueDelta: number, satDelta = 0, lumDelta = 0): string {
  if (!SAFE_HEX_RE.test(hex)) return hex;
  const hsl = hexToHslSimple(hex);
  // Keep pure near-blacks and near-whites tasteful so contrast stays crisp
  if (hsl.s < 0.08 && (hsl.l < 0.09 || hsl.l > 0.92)) return hex;
  return hslToHexSimple(
    hsl.h + hueDelta,
    Math.max(0.08, Math.min(0.95, hsl.s + satDelta)),
    Math.max(0.04, Math.min(0.95, hsl.l + lumDelta))
  );
}

/**
 * Compares two vectorScene signatures (0..100). Higher score means visually echoed.
 */
export function scoreVectorSceneSimilarity(
  a: VectorSceneSignature,
  b: VectorSceneSignature
): number {
  const setA = new Set(a.elementKey.split(',').filter(Boolean));
  const setB = new Set(b.elementKey.split(',').filter(Boolean));
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter += 1;
  const union = Math.max(1, setA.size + setB.size - inter);
  const elemJaccard = inter / union;

  // Background color similarity
  let colSim = 0;
  if (a.bgColors.length > 0 && b.bgColors.length > 0) {
    let sum = 0;
    for (const ca of a.bgColors) {
      const ha = hexToHslSimple(ca);
      let best = 0;
      for (const cb of b.bgColors) {
        const hb = hexToHslSimple(cb);
        const dh = Math.min(Math.abs(ha.h - hb.h), 360 - Math.abs(ha.h - hb.h)) / 180;
        const ds = Math.abs(ha.s - hb.s);
        const dl = Math.abs(ha.l - hb.l);
        const s = Math.max(0, 1 - (dh * 0.65 + ds * 0.2 + dl * 0.15));
        if (s > best) best = s;
      }
      sum += best;
    }
    colSim = sum / a.bgColors.length;
  }

  const rawDiff = Math.abs(a.bgAngleDeg - b.bgAngleDeg) % 360;
  const angleDiff = Math.min(rawDiff, 360 - rawDiff);
  const closeAngle = angleDiff < 32 ? 1 - angleDiff / 32 : 0;

  const score =
    elemJaccard * 0.26 +
    colSim * 0.28 +
    (a.artStyle === b.artStyle ? 0.14 : 0) +
    (a.cameraMode === b.cameraMode ? 0.16 : 0) +
    (a.bgType === b.bgType ? 0.05 : 0) +
    closeAngle * 0.06 +
    (a.mirrorX === b.mirrorX ? 0.05 : 0);
  return Math.round(Math.max(0, Math.min(100, score * 100)));
}

/**
 * Diversifies a prompt-faithful MotionVectorScene WITHOUT removing or replacing
 * any requested subject elements — strictly varies camera trajectory, artStyle (optional),
 * angle, framing orientation (mirrorX), gradient type/angle, rich palette harmony,
 * animation phase/cycles, and procedural particle seeds so no two videos ever echo each other.
 */
export function diversifyVectorScene(
  vs: MotionVectorScene,
  seed: number,
  avoid?: {
    cameraModes?: VectorCameraMode[];
    bgAngles?: number[];
    flipMirror?: boolean;
    hueShiftDeg?: number;
    artStyle?: MotionArtStyle;
    avoidArtStyles?: MotionArtStyle[];
    paletteOverride?: string[];
    preserveColors?: boolean;
  }
): MotionVectorScene {
  const safeSeed = Math.abs(Math.floor(seed)) || 1337;
  const preserveColors = Boolean(avoid?.preserveColors);
  const blockedCams = new Set<VectorCameraMode>(avoid?.cameraModes ?? []);
  if (vs.cameraMode) blockedCams.add(vs.cameraMode);
  const freeCams = RANDOMIZABLE_VECTOR_CAMERA_MODES.filter((m) => !blockedCams.has(m));
  const nextCameraMode =
    vs.cameraMode === 'static'
      ? 'static'
      : (freeCams.length > 0 ? freeCams : RANDOMIZABLE_VECTOR_CAMERA_MODES)[
          safeSeed % (freeCams.length > 0 ? freeCams.length : RANDOMIZABLE_VECTOR_CAMERA_MODES.length)
        ];

  const recentAngles = avoid?.bgAngles ?? [];
  let nextBgAngle = (vs.bgAngleDeg + 53 + (safeSeed % 97)) % 360;
  for (let step = 0; step < 12; step++) {
    const candidate = (vs.bgAngleDeg + 47 + step * 39 + (safeSeed % 29)) % 360;
    const tooClose = recentAngles.some((ua) => {
      const d = Math.abs(candidate - ua) % 360;
      return Math.min(d, 360 - d) < 34;
    });
    if (!tooClose) {
      nextBgAngle = candidate;
      break;
    }
  }

  const nextBgType: 'linear' | 'radial' =
    safeSeed % 2 === 0 ? (vs.bgType === 'radial' ? 'linear' : 'radial') : vs.bgType;

  // Decide art style: explicit override > rotation away from avoidArtStyles > preserve
  let nextArtStyle: MotionArtStyle = vs.artStyle;
  if (avoid?.artStyle) {
    nextArtStyle = avoid.artStyle;
  } else if (avoid?.avoidArtStyles && avoid.avoidArtStyles.length > 0) {
    const blockedStyles = new Set<MotionArtStyle>(avoid.avoidArtStyles);
    const freeStyles = ALL_MOTION_ART_STYLES.filter((s) => !blockedStyles.has(s) && s !== vs.artStyle);
    if (blockedStyles.has(vs.artStyle)) {
      const pool = freeStyles.length > 0 ? freeStyles : ALL_MOTION_ART_STYLES.filter((s) => s !== vs.artStyle);
      if (pool.length > 0) nextArtStyle = pool[safeSeed % pool.length];
    }
  }

  const hueShift =
    preserveColors
      ? 0
      : (avoid?.hueShiftDeg ?? ((safeSeed % 2 === 0 ? 1 : -1) * (68 + (safeSeed % 98))));
  const satDelta = preserveColors ? 0 : ((safeSeed % 11) - 5) * 0.022;
  const lumDelta = preserveColors ? 0 : ((safeSeed % 7) - 3) * 0.015;

  const paletteOverride =
    !preserveColors && avoid?.paletteOverride && avoid.paletteOverride.length >= 2
      ? avoid.paletteOverride.filter((c) => SAFE_HEX_RE.test(c))
      : null;

  const nextBgColors =
    preserveColors
      ? [...vs.bgColors]
      : paletteOverride && paletteOverride.length >= 2
        ? paletteOverride.slice(0, 3)
        : vs.bgColors.map((hex, i) =>
            shiftHexSubtle(hex, hueShift * (i === 0 ? 0.78 : 1.08), satDelta, lumDelta)
          );
  const accentPool = paletteOverride && paletteOverride.length >= 3 ? paletteOverride : null;

  const driftSignX = safeSeed % 2 === 0 ? 1 : -1;
  const driftSignY = (safeSeed >> 2) % 2 === 0 ? 1 : -1;
  const nextDriftX = Math.max(
    -48,
    Math.min(48, Math.round(driftSignX * (16 + (safeSeed % 26))))
  );
  const nextDriftY = Math.max(
    -28,
    Math.min(28, Math.round(driftSignY * (8 + ((safeSeed >> 3) % 16))))
  );
  const nextZoom = Number((0.024 + ((safeSeed % 42) / 1000)).toFixed(3));
  const nextRoll =
    nextCameraMode === 'dutch_drift'
      ? (safeSeed % 2 === 0 ? 1 : -1) * (1.8 + (safeSeed % 24) / 10)
      : (safeSeed % 5 === 0 ? (safeSeed % 2 === 0 ? 1.2 : -1.2) : 0);
  const nextMirrorX = avoid?.flipMirror ? !vs.mirrorX : safeSeed % 2 === 1 ? !vs.mirrorX : Boolean(vs.mirrorX);

  const nextElements = vs.elements.map((el, idx) => {
    const phaseBump = ((idx * 0.43 + (safeSeed % 100) / 100) % 1) * TWO_PI;
    const altCycles = el.anim?.cycles
      ? Math.max(1, Math.min(4, ((el.anim.cycles + (idx + safeSeed) % 2) % 4) + 1))
      : undefined;
    const ovFill = accentPool ? accentPool[1 + (idx % (accentPool.length - 1))] : undefined;
    const ovAccent = accentPool ? accentPool[accentPool.length - 1] : undefined;
    const ovMid = accentPool ? accentPool[Math.min(2, accentPool.length - 1)] : undefined;
    return {
      ...el,
      ...(!preserveColors && el.fill
        ? {
            fill:
              ovFill && el.type !== 'rain' && el.type !== 'snow' && el.type !== 'steam'
                ? ovFill
                : shiftHexSubtle(el.fill, hueShift * 0.92, satDelta * 0.8, 0),
          }
        : {}),
      ...(!preserveColors && el.gradTo
        ? {
            gradTo: ovMid ?? shiftHexSubtle(el.gradTo, hueShift * 1.15, satDelta * 0.8, 0),
          }
        : {}),
      ...(!preserveColors && el.accentColor
        ? {
            accentColor: ovAccent ?? shiftHexSubtle(el.accentColor, hueShift * 1.25, satDelta * 0.9, 0),
          }
        : {}),
      ...(!preserveColors && el.glowColor
        ? {
            glowColor: ovAccent ?? shiftHexSubtle(el.glowColor, hueShift * 1.18, satDelta * 0.9, 0),
          }
        : {}),
      ...(!preserveColors && Array.isArray(el.colors)
        ? {
            colors: accentPool
              ? accentPool.slice(1)
              : el.colors.map((c) => shiftHexSubtle(c, hueShift, satDelta * 0.8, 0)),
          }
        : {}),
      ...(typeof el.seed === 'number'
        ? { seed: (el.seed + safeSeed + idx * 71) % 99999 }
        : { seed: (safeSeed + idx * 97) % 99999 }),
      ...(typeof el.direction === 'number' && nextMirrorX
        ? { direction: el.direction > 0 ? -1 : 1 }
        : {}),
      ...(el.anim && el.anim.kind !== 'none'
        ? {
            anim: {
              ...el.anim,
              phaseOffset: ((el.anim.phaseOffset ?? 0) + phaseBump) % TWO_PI,
              ...(altCycles ? { cycles: altCycles } : {}),
            },
          }
        : {}),
    };
  });

  return {
    ...vs,
    artStyle: nextArtStyle,
    bgType: nextBgType,
    bgAngleDeg: nextBgAngle,
    bgColors: nextBgColors,
    cameraDriftX: nextDriftX,
    cameraDriftY: nextDriftY,
    cameraZoom: nextZoom,
    cameraMode: nextCameraMode,
    cameraRollDeg: nextRoll,
    mirrorX: nextMirrorX,
    elements: nextElements,
  };
}

export function isValidVectorScene(vs?: MotionVectorScene | null): vs is MotionVectorScene {
  return Boolean(vs && Array.isArray(vs.elements) && vs.elements.length >= 4);
}

function getElementBounds(el: MotionVectorElement): {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
} {
  if (
    el.type === 'rect' ||
    el.type === 'building' ||
    el.type === 'jetty' ||
    el.type === 'water' ||
    el.type === 'wetRoad' ||
    el.type === 'card' ||
    el.type === 'mountain' ||
    el.type === 'neonSign' ||
    el.type === 'fogBand'
  ) {
    const x = el.x ?? 0;
    const y = el.y ?? 0;
    const w = el.w ?? 0;
    const h = el.h ?? 0;
    return { x, y, w, h, cx: x + w * 0.5, cy: y + h * 0.5 };
  }
  if (el.type === 'circle' || el.type === 'sun' || el.type === 'moon' || el.type === 'smoke') {
    const cx = el.cx ?? 960;
    const cy = el.cy ?? 540;
    const r = el.r ?? 40;
    return { x: cx - r, y: cy - r, w: r * 2, h: r * 2, cx, cy };
  }
  if (el.type === 'ellipse' || el.type === 'cloud' || el.type === 'boat' || el.type === 'bird') {
    const cx = el.cx ?? 960;
    const cy = el.cy ?? 540;
    const rx = el.rx ?? 60;
    const ry = el.ry ?? 40;
    return { x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2, cx, cy };
  }
  if (el.type === 'tree' || el.type === 'umbrellaPerson') {
    const cx = el.cx ?? 300;
    const y = el.y ?? 760;
    const h = el.h ?? 130;
    return { x: cx - h * 0.35, y: y - h, w: h * 0.7, h, cx, cy: y };
  }
  if (el.type === 'line') {
    const x1 = el.x1 ?? 0;
    const y1 = el.y1 ?? 0;
    const x2 = el.x2 ?? 0;
    const y2 = el.y2 ?? 0;
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    return {
      x,
      y,
      w: Math.max(1, Math.abs(x2 - x1)),
      h: Math.max(1, Math.abs(y2 - y1)),
      cx: (x1 + x2) * 0.5,
      cy: (y1 + y2) * 0.5,
    };
  }
  if (el.type === 'polygon' && el.points && el.points.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of el.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return {
      x: minX,
      y: minY,
      w: Math.max(1, maxX - minX),
      h: Math.max(1, maxY - minY),
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
    };
  }
  return { x: 0, y: 0, w: VIEW_W, h: VIEW_H, cx: VIEW_W * 0.5, cy: VIEW_H * 0.5 };
}

function buildFillStyle(
  ctx: CanvasRenderingContext2D,
  el: MotionVectorElement,
  bounds: { x: number; y: number; w: number; h: number; cx: number; cy: number }
): string | CanvasGradient | null {
  if (!el.fill || el.fill === 'none') return null;
  if (!el.gradTo) return el.fill;
  if (el.gradDir === 'r') {
    const r = Math.max(4, Math.max(bounds.w, bounds.h) * 0.55);
    const grad = ctx.createRadialGradient(bounds.cx, bounds.cy, 0, bounds.cx, bounds.cy, r);
    grad.addColorStop(0, el.fill);
    grad.addColorStop(1, el.gradTo);
    return grad;
  }
  const grad =
    el.gradDir === 'h'
      ? ctx.createLinearGradient(bounds.x, bounds.cy, bounds.x + bounds.w, bounds.cy)
      : ctx.createLinearGradient(bounds.cx, bounds.y, bounds.cx, bounds.y + bounds.h);
  grad.addColorStop(0, el.fill);
  grad.addColorStop(1, el.gradTo);
  return grad;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number
): void {
  const radius = Math.min(Math.max(0, rx), w * 0.5, h * 0.5);
  if (radius <= 0.1) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBuildingRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  mainC: string,
  topC: string,
  sideC: string,
  winC: string,
  cols: number,
  rows: number,
  litRatio: number,
  antenna: boolean,
  phase: number,
  seed: number,
  baseOpacity: number
): void {
  if (antenna) {
    const spireH = Math.min(72, h * 0.22);
    ctx.strokeStyle = mainC;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.5, y - spireH);
    ctx.stroke();
    ctx.fillStyle = '#fb7185';
    ctx.globalAlpha = baseOpacity * (0.6 + 0.4 * Math.sin(phase * 2 + seed));
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y - spireH, 3.5, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = baseOpacity;
  }

  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, mainC);
  g.addColorStop(1, topC);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  const sideW = Math.min(34, Math.max(10, w * 0.2));
  ctx.fillStyle = sideC;
  ctx.fillRect(x + w - sideW, y, sideW, h);

  ctx.fillStyle = hexToRgbaSafe(sideC, 0.92);
  ctx.fillRect(x - 3, y, w + 6, 8);

  if (cols > 0 && rows > 0) {
    const facadeW = w - sideW;
    const padX = Math.max(8, facadeW * 0.12);
    const padY = Math.max(16, h * 0.06);
    const gapX = Math.max(4, ((facadeW - padX * 2) * 0.16) / Math.max(1, cols));
    const gapY = Math.max(6, ((h - padY * 2) * 0.2) / Math.max(1, rows));
    const winW = Math.max(4, (facadeW - padX * 2 - gapX * (cols - 1)) / cols);
    const winH = Math.max(5, (h - padY * 2 - gapY * (rows - 1)) / rows);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cellHash = ((seed + r * 73 + c * 151) % 100) / 100;
        const wx = x + padX + c * (winW + gapX);
        const wy = y + padY + r * (winH + gapY);
        if (cellHash < litRatio) {
          const twinkle = 0.72 + 0.28 * Math.sin(phase + cellHash * TWO_PI);
          ctx.fillStyle = hexToRgbaSafe(winC, 0.9 * twinkle);
        } else {
          ctx.fillStyle = hexToRgbaSafe(sideC, 0.45);
        }
        ctx.fillRect(wx, wy, winW, winH);
      }
    }
  }
}

function drawCompositeElement(
  ctx: CanvasRenderingContext2D,
  el: MotionVectorElement,
  t: number,
  phase: number,
  idx: number,
  glowBoost: number
): boolean {
  const seed = el.seed ?? hashSeed(`${idx}:${el.type}:${el.x}:${el.y}`);
  const baseOpacity = el.opacity ?? 1;

  if (el.type === 'sun') {
    const cx = el.cx ?? 1200;
    const cy = el.cy ?? 560;
    const r = el.r ?? 78;
    const core = el.fill && el.fill !== 'none' ? el.fill : '#ffd166';
    const halo = el.glowColor || el.gradTo || '#fb923c';
    const pulse = 1 + Math.sin(phase) * 0.045;
    const g1 = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 4.2 * pulse);
    g1.addColorStop(0, hexToRgbaSafe(halo, Math.min(0.68, 0.45 * glowBoost)));
    g1.addColorStop(0.42, hexToRgbaSafe(halo, Math.min(0.32, 0.18 * glowBoost)));
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 4.2 * pulse, 0, TWO_PI);
    ctx.fill();
    const g2 = ctx.createRadialGradient(cx, cy - r * 0.15, r * 0.08, cx, cy, r);
    g2.addColorStop(0, '#fffbeb');
    g2.addColorStop(0.55, core);
    g2.addColorStop(1, halo);
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TWO_PI);
    ctx.fill();
    return true;
  }

  if (el.type === 'moon') {
    const cx = el.cx ?? 1400;
    const cy = el.cy ?? 240;
    const r = el.r ?? 64;
    const fillC = el.fill && el.fill !== 'none' ? el.fill : '#f8fafc';
    const glowC = el.glowColor || el.accentColor || '#bae6fd';
    const halo = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 3.4);
    halo.addColorStop(0, hexToRgbaSafe(glowC, 0.34 * glowBoost));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.4, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = fillC;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TWO_PI);
    ctx.fill();
    if (el.shape === 'crescent') {
      ctx.fillStyle = el.sideColor || '#090d16';
      ctx.beginPath();
      ctx.arc(cx + r * 0.38, cy - r * 0.12, r * 0.85, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.fillStyle = hexToRgbaSafe('#94a3b8', 0.22);
      ctx.beginPath();
      ctx.arc(cx - r * 0.28, cy - r * 0.16, r * 0.18, 0, TWO_PI);
      ctx.arc(cx + r * 0.22, cy + r * 0.24, r * 0.13, 0, TWO_PI);
      ctx.arc(cx - r * 0.08, cy + r * 0.35, r * 0.09, 0, TWO_PI);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'rays') {
    const cx = el.cx ?? 960;
    const cy = el.cy ?? 640;
    const outerR = Math.max(400, el.r ?? 1380);
    const rayCount = Math.min(36, Math.max(6, el.count ?? 18));
    const spreadRad = ((el.spreadDeg ?? 180) * Math.PI) / 180;
    const startAngle = ((el.angleDeg ?? -90) * Math.PI) / 180 - spreadRad * 0.5;
    const color = el.fill && el.fill !== 'none' ? el.fill : '#ffd166';
    const rot = Math.sin(phase) * 0.05;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (let i = 0; i < rayCount; i += 1) {
      const a0 = startAngle + (i / rayCount) * spreadRad;
      const step = (spreadRad / rayCount) * 0.48;
      const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, outerR);
      const peak = (0.28 + 0.12 * Math.sin(phase * 2 + i * 0.9)) * glowBoost;
      grad.addColorStop(0, hexToRgbaSafe(color, Math.min(0.65, peak)));
      grad.addColorStop(0.55, hexToRgbaSafe(color, Math.min(0.28, peak * 0.4)));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, outerR, a0 - step * 0.5, a0 + step * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  if (el.type === 'stars') {
    const count = Math.min(220, Math.max(16, el.count ?? 95));
    const rand = seededRand(seed);
    const color = el.fill && el.fill !== 'none' ? el.fill : '#e2e8f0';
    const maxY = el.h && el.h > 40 ? el.h : VIEW_H * 0.72;
    for (let i = 0; i < count; i += 1) {
      const sx = rand() * VIEW_W;
      const sy = rand() * maxY;
      const sr = 0.9 + Math.pow(rand(), 2.2) * 3.4;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(phase * (1 + (i % 3)) + rand() * TWO_PI));
      ctx.fillStyle = hexToRgbaSafe(color, tw);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TWO_PI);
      ctx.fill();
      if (sr > 2.8) {
        ctx.strokeStyle = hexToRgbaSafe(color, tw * 0.7);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - sr * 3.2, sy);
        ctx.lineTo(sx + sr * 3.2, sy);
        ctx.moveTo(sx, sy - sr * 3.2);
        ctx.lineTo(sx, sy + sr * 3.2);
        ctx.stroke();
      }
    }
    return true;
  }

  if (el.type === 'aurora') {
    const yBase = el.y ?? 320;
    const h = el.h && el.h > 60 ? el.h : 290;
    const c1 = el.fill && el.fill !== 'none' ? el.fill : '#22d3ee';
    const c2 = el.gradTo || '#34d399';
    const c3 = el.accentColor || '#a78bfa';
    const bands = Math.min(4, Math.max(1, el.count ?? 3));
    for (let b = 0; b < bands; b += 1) {
      const offsetY = yBase + b * 48;
      ctx.beginPath();
      for (let x = -40; x <= VIEW_W + 40; x += 48) {
        const wave =
          Math.sin((x / VIEW_W) * TWO_PI * 1.4 + phase + b * 1.2) * 52 +
          Math.cos((x / VIEW_W) * TWO_PI * 2.5 - phase + b) * 24;
        if (x === -40) ctx.moveTo(x, offsetY + wave);
        else ctx.lineTo(x, offsetY + wave);
      }
      ctx.lineTo(VIEW_W + 40, offsetY - h);
      ctx.lineTo(-40, offsetY - h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, offsetY - h, 0, offsetY + 60);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.55, hexToRgbaSafe(b % 2 === 0 ? c1 : c3, 0.28 * glowBoost));
      grad.addColorStop(1, hexToRgbaSafe(c2, 0.5 * glowBoost));
      ctx.fillStyle = grad;
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'waveRibbon') {
    const yBase = el.y ?? 560;
    const amp = el.amp ?? 78;
    const freq = el.freq ?? 1.8;
    const thickness = el.h && el.h > 8 ? el.h : 72;
    const c1 = el.fill && el.fill !== 'none' ? el.fill : '#06b6d4';
    const c2 = el.gradTo || '#0f172a';
    const edgeC = el.accentColor || '#67e8f9';
    const speed = el.speed ?? 1;
    const p = t * speed * TWO_PI + (seed % 100) * 0.06;

    const topPts: Array<[number, number]> = [];
    for (let x = -40; x <= VIEW_W + 40; x += 40) {
      const u = x / VIEW_W;
      const y =
        yBase +
        Math.sin(u * TWO_PI * freq + p) * amp +
        Math.cos(u * TWO_PI * (freq * 0.65) - p) * amp * 0.4;
      topPts.push([x, y]);
    }

    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < topPts.length; i += 1) ctx.lineTo(topPts[i][0], topPts[i][1]);
    if (el.shape === 'fill') {
      ctx.lineTo(VIEW_W + 40, VIEW_H + 40);
      ctx.lineTo(-40, VIEW_H + 40);
    } else {
      for (let i = topPts.length - 1; i >= 0; i -= 1) {
        const thick = thickness * (0.6 + 0.4 * Math.sin((i / topPts.length) * Math.PI));
        ctx.lineTo(topPts[i][0], topPts[i][1] + thick);
      }
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, yBase - amp, 0, el.shape === 'fill' ? VIEW_H : yBase + amp + thickness);
    grad.addColorStop(0, hexToRgbaSafe(c1, el.opacity ?? 0.48));
    grad.addColorStop(1, hexToRgbaSafe(c2, el.shape === 'fill' ? 0.92 : 0.08));
    ctx.fillStyle = grad;
    ctx.fill();

    // Glowing specular glass ridge along the top edge
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < topPts.length; i += 1) ctx.lineTo(topPts[i][0], topPts[i][1]);
    ctx.strokeStyle = hexToRgbaSafe(edgeC, Math.min(0.95, 0.72 * glowBoost));
    ctx.lineWidth = Math.max(1.5, el.strokeWidth ?? 2.6);
    ctx.shadowColor = hexToRgbaSafe(edgeC, 0.75);
    ctx.shadowBlur = 16 * glowBoost;
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (el.type === 'water') {
    const x = el.x ?? 0;
    const y = el.y ?? 700;
    const w = el.w ?? VIEW_W;
    const h = el.h ?? VIEW_H - y;
    const topC = el.fill && el.fill !== 'none' ? el.fill : '#334155';
    const botC = el.gradTo || '#0f172a';
    const rippleC = el.accentColor || '#ffd166';
    const sunX = el.sunX ?? x + w * 0.65;
    const count = el.rippleCount ?? 14;

    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, topC);
    grad.addColorStop(1, botC);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = hexToRgbaSafe(rippleC, 0.36);
    ctx.fillRect(x, y, w, 2.5);

    for (let i = 0; i < count; i += 1) {
      const frac = (i + 0.5) / count;
      const ry = y + 10 + frac * frac * (h - 24);
      const rw = (240 - frac * 90) + Math.sin(phase * 2 + i * 1.3) * 34;
      const rxOff = Math.sin(phase + i * 0.9) * (14 + frac * 18);
      const rh = 2.5 + frac * 7.5;
      const alpha = (0.58 - frac * 0.32) * (0.8 + 0.2 * Math.cos(phase * 2 + i * 0.7));
      ctx.fillStyle = hexToRgbaSafe(rippleC, alpha);
      drawRoundedRectPath(ctx, sunX - rw * 0.5 + rxOff, ry, rw, rh, rh * 0.5);
      ctx.fill();
    }

    for (let j = 0; j < 8; j += 1) {
      const frac = (j + 1) / 9;
      const sy = y + frac * h * 0.85;
      const sw = 120 + ((idx * 37 + j * 97) % 260);
      const sx = ((j * 317 + idx * 113) % Math.max(200, w - 160)) + x + Math.sin(phase + j * 1.4) * 26;
      ctx.fillStyle = hexToRgbaSafe('#ffffff', 0.08 + 0.04 * Math.sin(phase * 2 + j));
      drawRoundedRectPath(ctx, sx, sy, sw, 2 + frac * 2.5, 2);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'wetRoad') {
    const x = el.x ?? 0;
    const y = el.y ?? 770;
    const w = el.w ?? VIEW_W;
    const h = el.h ?? VIEW_H - y;
    const topC = el.fill && el.fill !== 'none' ? el.fill : '#111827';
    const botC = el.gradTo || '#05070c';
    const curbC = el.sideColor || '#334155';
    const reflColors = el.colors && el.colors.length > 0 ? el.colors : [el.accentColor || '#ec4899', '#a855f7', '#06b6d4', '#f59e0b'];

    // Asphalt base
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, topC);
    grad.addColorStop(1, botC);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Sidewalk curb highlight
    ctx.fillStyle = curbC;
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = hexToRgbaSafe('#ffffff', 0.14);
    ctx.fillRect(x, y, w, 2);

    // Soft mirrored neon reflection pools shimmering across wet asphalt
    for (let i = 0; i < reflColors.length; i += 1) {
      const col = reflColors[i];
      const rx = x + ((i + 0.5) / reflColors.length) * w + Math.sin(phase + i * 1.7) * 28;
      const ry = y + h * 0.42;
      const radX = (w / Math.max(2, reflColors.length)) * 0.56;
      const radY = h * 0.52;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(1, radY / radX);
      const rg = ctx.createRadialGradient(0, 0, 8, 0, 0, radX);
      const shimmer = 0.28 + 0.1 * Math.sin(phase * 2 + i * 1.3);
      rg.addColorStop(0, hexToRgbaSafe(col, Math.min(0.65, shimmer * glowBoost)));
      rg.addColorStop(0.55, hexToRgbaSafe(col, shimmer * 0.35));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, radX, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // Crisp horizontal rain-slick streaks
    for (let j = 0; j < 18; j += 1) {
      const col = reflColors[j % reflColors.length];
      const frac = ((j * 0.618 + 0.13) % 1);
      const sy = y + 20 + frac * (h - 32);
      const sw = 70 + (j % 5) * 38;
      const sx = ((j * 277 + seed) % (w - 80)) + Math.sin(phase + j * 1.1) * 18;
      ctx.fillStyle = hexToRgbaSafe(col, 0.16 + 0.08 * Math.sin(phase * 2 + j));
      drawRoundedRectPath(ctx, sx, sy, sw, 2 + frac * 3, 2);
      ctx.fill();
    }

    // Subtle moving road dashes
    const dashY = y + h * 0.62;
    const dashGap = 190;
    const shift = ((t * (el.speed ?? 1) * dashGap) % dashGap) * -(el.direction ?? 1);
    ctx.fillStyle = hexToRgbaSafe('#cbd5e1', 0.18);
    for (let dx = -dashGap; dx < w + dashGap; dx += dashGap) {
      drawRoundedRectPath(ctx, x + dx + shift, dashY, 72, 5, 2.5);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'building') {
    drawBuildingRect(
      ctx,
      el.x ?? 200,
      el.y ?? 320,
      el.w ?? 150,
      el.h ?? 380,
      el.fill && el.fill !== 'none' ? el.fill : '#2b3648',
      el.gradTo || el.fill || '#141a26',
      el.sideColor || '#1e2736',
      el.accentColor || '#ffd166',
      el.cols ?? 4,
      el.rows ?? 8,
      el.litRatio ?? 0.55,
      Boolean(el.antenna),
      phase,
      seed,
      baseOpacity
    );
    return true;
  }

  if (el.type === 'cityRow') {
    const startX = el.x ?? -40;
    const baseY = el.y ?? 780;
    const totalW = el.w && el.w > 100 ? el.w : VIEW_W + 80;
    const maxH = el.h && el.h > 60 ? el.h : 460;
    const count = Math.min(20, Math.max(4, el.count ?? 10));
    const rand = seededRand(seed);
    const mainC = el.fill && el.fill !== 'none' ? el.fill : '#161b2a';
    const botC = el.gradTo || '#090d16';
    const sideC = el.sideColor || '#0f1420';
    const winC = el.accentColor || '#f59e0b';
    const stepW = totalW / count;

    for (let i = 0; i < count; i += 1) {
      const bw = stepW * (0.68 + rand() * 0.28);
      const bh = maxH * (0.36 + rand() * 0.64);
      const bx = startX + i * stepW + (stepW - bw) * 0.5;
      const by = baseY - bh;
      const cols = 3 + Math.floor(rand() * 3);
      const rows = Math.max(4, Math.floor(bh / 42));
      drawBuildingRect(
        ctx,
        bx,
        by,
        bw,
        bh,
        mainC,
        botC,
        sideC,
        winC,
        cols,
        rows,
        el.litRatio ?? 0.42,
        rand() > 0.72,
        phase,
        seed + i * 97,
        baseOpacity
      );
    }
    return true;
  }

  if (el.type === 'neonSign') {
    const x = el.x ?? 400;
    const y = el.y ?? 420;
    const w = el.w ?? 160;
    const h = el.h ?? 64;
    const rx = el.rx ?? 8;
    const neonC = el.stroke && el.stroke !== 'none' ? el.stroke : el.fill && el.fill !== 'none' ? el.fill : '#ec4899';
    const flicker = 0.85 + 0.15 * Math.sin(phase * 3 + seed * 0.3);

    ctx.save();
    ctx.globalAlpha = baseOpacity * flicker;
    // Inner dark backing plate
    drawRoundedRectPath(ctx, x, y, w, h, rx);
    ctx.fillStyle = hexToRgbaSafe('#090d16', 0.78);
    ctx.fill();

    // Outer neon halo
    ctx.strokeStyle = hexToRgbaSafe(neonC, 0.95);
    ctx.lineWidth = Math.max(3, el.strokeWidth ?? 5);
    ctx.shadowColor = hexToRgbaSafe(neonC, 0.95);
    ctx.shadowBlur = 24 * glowBoost;
    ctx.stroke();

    // Crisp bright inner tube core
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = baseOpacity * flicker * 0.65;
    ctx.lineWidth = 1.6;
    ctx.shadowBlur = 6 * glowBoost;
    ctx.stroke();

    // Decorative minimalist horizontal bar motif inside neon frame (no garbled text)
    const barC = el.accentColor || neonC;
    ctx.globalAlpha = baseOpacity * flicker * 0.78;
    ctx.fillStyle = hexToRgbaSafe(barC, 0.9);
    const innerPad = Math.max(12, w * 0.12);
    const midY = y + h * 0.5;
    drawRoundedRectPath(ctx, x + innerPad, midY - 4, w - innerPad * 2, 4, 2);
    ctx.fill();
    drawRoundedRectPath(ctx, x + innerPad + w * 0.1, midY + 5, (w - innerPad * 2) * 0.62, 3, 1.5);
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (el.type === 'umbrellaPerson') {
    const startX = el.cx ?? 500;
    const groundY = el.y ?? 778;
    const h = el.h ?? 118;
    const dir = el.direction ?? 1;
    const speed = el.speed ?? 1;
    const umbC = el.accentColor || el.fill || '#a855f7';
    const coatC = el.sideColor || '#0f172a';
    const travel = ((t * speed * (VIEW_W + 280)) + startX + 140) % (VIEW_W + 280);
    const x = dir > 0 ? travel - 140 : VIEW_W + 140 - travel;
    const bob = Math.abs(Math.sin(t * speed * 6 * TWO_PI + seed)) * 5.5;
    const sway = Math.sin(t * speed * 6 * TWO_PI + seed) * 0.04;

    ctx.save();
    ctx.translate(x, groundY - bob);
    ctx.rotate(sway);

    // Subtle ground contact reflection shadow
    ctx.fillStyle = hexToRgbaSafe(umbC, 0.22);
    ctx.beginPath();
    ctx.ellipse(0, bob, h * 0.28, h * 0.05, 0, 0, TWO_PI);
    ctx.fill();

    // Coat silhouette body
    ctx.fillStyle = coatC;
    drawRoundedRectPath(ctx, -h * 0.13, -h * 0.56, h * 0.26, h * 0.42, h * 0.06);
    ctx.fill();

    // Stride legs
    const stride = Math.sin(t * speed * 6 * TWO_PI + seed) * h * 0.09;
    ctx.strokeStyle = coatC;
    ctx.lineWidth = Math.max(4, h * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-h * 0.04, -h * 0.16);
    ctx.lineTo(-h * 0.04 + stride, bob * 0.4);
    ctx.moveTo(h * 0.04, -h * 0.16);
    ctx.lineTo(h * 0.04 - stride, bob * 0.4);
    ctx.stroke();

    // Umbrella handle
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(h * 0.08, -h * 0.42);
    ctx.lineTo(h * 0.02, -h * 0.92);
    ctx.stroke();

    // Glowing curved dome umbrella
    const ur = h * 0.34;
    ctx.save();
    ctx.shadowColor = hexToRgbaSafe(umbC, 0.65 * glowBoost);
    ctx.shadowBlur = 18 * glowBoost;
    ctx.fillStyle = umbC;
    ctx.beginPath();
    ctx.arc(0, -h * 0.68, ur, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Specular rim highlight on umbrella
    ctx.strokeStyle = hexToRgbaSafe('#ffffff', 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.68, ur * 0.88, Math.PI * 1.15, Math.PI * 1.85, false);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (el.type === 'vehicle') {
    const startX = el.cx ?? 200;
    const roadY = el.y ?? 860;
    const w = el.w && el.w > 40 ? el.w : 190;
    const h = el.h && el.h > 20 ? el.h : 54;
    const dir = el.direction ?? 1;
    const speed = el.speed ?? 1;
    const bodyC = el.fill && el.fill !== 'none' ? el.fill : '#1e293b';
    const lightC = el.accentColor || '#38bdf8';
    const tailC = el.glowColor || '#fb7185';
    const span = VIEW_W + w * 2 + 240;
    const travel = ((t * speed * span) + startX + w) % span;
    const x = dir > 0 ? travel - w - 120 : VIEW_W + 120 - travel;

    ctx.save();
    ctx.translate(x, roadY);
    if (dir < 0) ctx.scale(-1, 1);

    // Headlight beam cone
    const beam = ctx.createLinearGradient(w * 0.46, -h * 0.38, w * 1.8, -h * 0.15);
    beam.addColorStop(0, hexToRgbaSafe(lightC, 0.46 * glowBoost));
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(w * 0.44, -h * 0.45);
    ctx.lineTo(w * 1.85, -h * 0.88);
    ctx.lineTo(w * 1.85, 8);
    ctx.lineTo(w * 0.44, -h * 0.18);
    ctx.closePath();
    ctx.fill();

    // Taillight streak
    const streak = ctx.createLinearGradient(-w * 0.46, -h * 0.42, -w * 1.5, -h * 0.42);
    streak.addColorStop(0, hexToRgbaSafe(tailC, 0.72));
    streak.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(-w * 1.5, -h * 0.48, w * 1.05, 8);

    // Sleek chassis
    ctx.fillStyle = bodyC;
    drawRoundedRectPath(ctx, -w * 0.5, -h * 0.68, w, h * 0.54, 12);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, -h * 0.64);
    ctx.lineTo(-w * 0.14, -h * 1.15);
    ctx.lineTo(w * 0.18, -h * 1.15);
    ctx.lineTo(w * 0.34, -h * 0.64);
    ctx.closePath();
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(-w * 0.28, -h * 0.12, h * 0.22, 0, TWO_PI);
    ctx.arc(w * 0.28, -h * 0.12, h * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (el.type === 'rain') {
    const count = Math.min(220, Math.max(30, el.count ?? 120));
    const rand = seededRand(seed);
    const col = el.fill && el.fill !== 'none' ? el.fill : '#cbd5e1';
    const slantRad = ((el.angleDeg ?? 18) * Math.PI) / 180;
    const lenBase = el.size && el.size > 10 ? el.size : 48;
    const speed = el.speed ?? 2;
    const dx = Math.sin(slantRad);
    const dy = Math.cos(slantRad);

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i += 1) {
      const startX = rand() * (VIEW_W + 400) - 200;
      const startY = rand() * (VIEW_H + 240);
      const len = lenBase * (0.55 + rand() * 0.95);
      const prog = (t * speed + rand()) % 1;
      const ry = ((startY + prog * (VIEW_H + 260)) % (VIEW_H + 260)) - 130;
      const rx = startX - prog * 280 * dx;
      const alpha = (0.14 + rand() * 0.44) * baseOpacity;
      ctx.strokeStyle = hexToRgbaSafe(col, alpha);
      ctx.lineWidth = 1 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - dx * len, ry + dy * len);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (el.type === 'snow') {
    const count = Math.min(200, Math.max(24, el.count ?? 85));
    const rand = seededRand(seed);
    const col = el.fill && el.fill !== 'none' ? el.fill : '#f8fafc';
    const speed = el.speed ?? 1;
    const maxR = Math.max(2, Math.min(14, el.size ?? 6));
    for (let i = 0; i < count; i += 1) {
      const bx = rand() * VIEW_W;
      const by = rand() * VIEW_H;
      const r = 1.5 + rand() * maxR;
      const prog = (t * speed + rand()) % 1;
      const y = ((by + prog * (VIEW_H + 80)) % (VIEW_H + 80)) - 40;
      const x = bx + Math.sin(phase + i * 0.7) * (18 + r * 3);
      ctx.fillStyle = hexToRgbaSafe(col, (0.35 + rand() * 0.55) * baseOpacity);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'steam') {
    const baseCx = el.cx ?? 960;
    const baseCy = el.cy ?? 780;
    const r = el.r && el.r > 8 ? el.r : 48;
    const col = el.fill && el.fill !== 'none' ? el.fill : '#e2e8f0';
    const count = Math.min(14, Math.max(4, el.count ?? 7));
    const riseH = el.h && el.h > 40 ? el.h : 220;

    for (let i = 0; i < count; i += 1) {
      const prog = (t * (el.speed ?? 1) + i / count) % 1;
      const sy = baseCy - prog * riseH;
      const sx = baseCx + Math.sin(prog * TWO_PI + seed + i) * 32;
      const sr = r * (0.45 + prog * 1.15);
      const fade = Math.sin(prog * Math.PI) * 0.28 * baseOpacity;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      g.addColorStop(0, hexToRgbaSafe(col, fade));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TWO_PI);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'bokeh') {
    const count = Math.min(48, Math.max(6, el.count ?? 18));
    const rand = seededRand(seed);
    const colors = el.colors && el.colors.length > 0 ? el.colors : [el.fill || '#f8fafc', el.accentColor || '#fbbf24'];
    const baseSize = Math.max(16, Math.min(140, el.size ?? 52));
    for (let i = 0; i < count; i += 1) {
      const bx = rand() * VIEW_W;
      const by = rand() * VIEW_H;
      const r = baseSize * (0.45 + rand() * 0.95);
      const col = colors[i % colors.length];
      const ox = Math.sin(phase + i * 1.1) * (18 + rand() * 34);
      const oy = Math.cos(phase + i * 0.8) * (12 + rand() * 24);
      const alpha = (0.06 + rand() * 0.14) * baseOpacity * glowBoost;
      ctx.fillStyle = hexToRgbaSafe(col, alpha);
      ctx.beginPath();
      ctx.arc(bx + ox, by + oy, r, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = hexToRgbaSafe(col, alpha * 1.35);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    return true;
  }

  if (el.type === 'fogBand') {
    const x = el.x ?? 0;
    const y = el.y ?? 640;
    const w = el.w ?? VIEW_W;
    const h = el.h ?? 220;
    const col = el.fill && el.fill !== 'none' ? el.fill : '#fde68a';
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, hexToRgbaSafe(col, 0.36 * baseOpacity));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    return true;
  }

  if (el.type === 'mountainRange') {
    const startX = el.x ?? -60;
    const baseY = el.y ?? 760;
    const totalW = el.w && el.w > 120 ? el.w : VIEW_W + 120;
    const maxH = el.h && el.h > 60 ? el.h : 280;
    const peaks = Math.min(18, Math.max(3, el.count ?? 7));
    const rand = seededRand(seed);
    const mainC = el.fill && el.fill !== 'none' ? el.fill : '#334155';
    const shadeC = el.sideColor || '#1e293b';
    const snowC = el.accentColor || '';
    const step = totalW / peaks;

    ctx.beginPath();
    ctx.moveTo(startX, VIEW_H + 40);
    const peakPts: Array<[number, number]> = [];
    for (let i = 0; i <= peaks; i += 1) {
      const px = startX + i * step + (i === 0 || i === peaks ? 0 : (rand() - 0.5) * step * 0.45);
      const py = baseY - maxH * (0.28 + rand() * 0.72);
      peakPts.push([px, py]);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(startX + totalW, VIEW_H + 40);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, baseY - maxH, 0, baseY + 120);
    grad.addColorStop(0, mainC);
    grad.addColorStop(1, shadeC);
    ctx.fillStyle = grad;
    ctx.fill();

    // Optional shaded ridge facets & snow caps
    for (let i = 1; i < peakPts.length - 1; i += 1) {
      const [px, py] = peakPts[i];
      const [nx, ny] = peakPts[i + 1];
      ctx.fillStyle = hexToRgbaSafe(shadeC, 0.35);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.lineTo(px + (nx - px) * 0.25, baseY + 40);
      ctx.closePath();
      ctx.fill();

      if (snowC && snowC !== 'none' && baseY - py > maxH * 0.58) {
        const capH = (baseY - py) * 0.28;
        ctx.fillStyle = hexToRgbaSafe(snowC, 0.85);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - step * 0.22, py + capH);
        ctx.lineTo(px + step * 0.05, py + capH * 0.75);
        ctx.lineTo(px + step * 0.22, py + capH);
        ctx.closePath();
        ctx.fill();
      }
    }
    return true;
  }

  if (el.type === 'pineRow') {
    const startX = el.x ?? -60;
    const baseY = el.y ?? 880;
    const totalW = el.w && el.w > 120 ? el.w : VIEW_W + 120;
    const maxH = el.h && el.h > 60 ? el.h : 220;
    const count = Math.min(44, Math.max(8, el.count ?? 22));
    const rand = seededRand(seed);
    const foliageC = el.fill && el.fill !== 'none' ? el.fill : '#1e3a2f';
    const trunkC = el.sideColor || '#271c19';
    const step = totalW / count;

    for (let i = 0; i < count; i += 1) {
      const tx = startX + i * step + (rand() - 0.5) * step * 0.4;
      const th = maxH * (0.52 + rand() * 0.52);
      ctx.fillStyle = trunkC;
      ctx.fillRect(tx - th * 0.035, baseY - th * 0.22, th * 0.07, th * 0.24);
      ctx.fillStyle = foliageC;
      if (el.treeStyle === 'round') {
        ctx.beginPath();
        ctx.arc(tx, baseY - th * 0.55, th * 0.3, 0, TWO_PI);
        ctx.fill();
      } else {
        for (let tier = 0; tier < 3; tier += 1) {
          const ty = baseY - th * (0.2 + tier * 0.22);
          const tw = th * (0.31 - tier * 0.07);
          const layerH = th * 0.36;
          ctx.beginPath();
          ctx.moveTo(tx, ty - layerH);
          ctx.lineTo(tx - tw, ty);
          ctx.lineTo(tx + tw, ty);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    return true;
  }

  if (el.type === 'jetty') {
    const x = el.x ?? 120;
    const y = el.y ?? 692;
    const w = el.w ?? 860;
    const h = el.h ?? 26;
    const deckC = el.fill && el.fill !== 'none' ? el.fill : '#475569';
    const shadowC = el.sideColor || '#1e293b';
    const pilingCount = el.pilingCount ?? 7;
    const pilingH = el.pilingHeight ?? 150;
    const pilingW = Math.max(10, Math.min(24, w / (pilingCount * 5.2)));

    for (let i = 0; i < pilingCount; i += 1) {
      const px = pilingCount === 1 ? x + w * 0.5 : x + 28 + (i / (pilingCount - 1)) * (w - 56);
      ctx.fillStyle = shadowC;
      ctx.fillRect(px - pilingW * 0.5, y + h - 2, pilingW, pilingH);
      ctx.fillStyle = hexToRgbaSafe('#ffffff', 0.14);
      ctx.fillRect(px - pilingW * 0.5, y + h - 2, pilingW * 0.28, pilingH * 0.85);
      ctx.fillStyle = hexToRgbaSafe('#000000', 0.25);
      ctx.fillRect(px - pilingW * 0.7, y + h + Math.min(36, pilingH * 0.35), pilingW * 1.4, 5);
    }

    ctx.fillStyle = shadowC;
    ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
    ctx.fillStyle = deckC;
    ctx.fillRect(x, y, w, h * 0.65);

    if (el.railing !== false) {
      const railH = 22;
      ctx.strokeStyle = hexToRgbaSafe(el.accentColor || deckC, 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 8, y - railH);
      ctx.lineTo(x + w - 8, y - railH);
      ctx.stroke();
      ctx.lineWidth = 2;
      const postCount = Math.max(6, Math.min(26, Math.round(w / 55)));
      for (let p = 0; p < postCount; p += 1) {
        const px = x + 8 + (p / (postCount - 1)) * (w - 16);
        ctx.beginPath();
        ctx.moveTo(px, y);
        ctx.lineTo(px, y - railH);
        ctx.stroke();
      }
    }
    return true;
  }

  if (el.type === 'grid') {
    const horizonY = el.y && el.y > 120 ? el.y : VIEW_H * 0.58;
    const color = el.stroke && el.stroke !== 'none' ? el.stroke : el.fill || '#38bdf8';
    const count = Math.min(28, Math.max(8, el.count ?? 16));
    const speed = el.speed ?? 1;
    ctx.save();
    ctx.strokeStyle = hexToRgbaSafe(color, 0.52 * baseOpacity);
    ctx.lineWidth = Math.max(1.2, el.strokeWidth ?? 2);
    // Perspective vertical vanishing lines
    for (let i = -count; i <= count; i += 1) {
      const xBottom = VIEW_W * 0.5 + i * 165;
      ctx.beginPath();
      ctx.moveTo(VIEW_W * 0.5 + i * 28, horizonY);
      ctx.lineTo(xBottom, VIEW_H + 40);
      ctx.stroke();
    }
    // Scrolling horizontal grid rows
    const rows = 12;
    for (let r = 0; r < rows; r += 1) {
      const prog = ((r / rows) + t * speed) % 1;
      const y = horizonY + prog * prog * (VIEW_H - horizonY + 30);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (el.type === 'helix') {
    const cx = el.cx ?? 960;
    const cy = el.cy ?? 540;
    const span = el.w && el.w > 120 ? el.w : 1200;
    const amp = el.amp && el.amp > 20 ? el.amp : 130;
    const pairs = Math.min(36, Math.max(12, el.count ?? 22));
    const c1 = el.fill && el.fill !== 'none' ? el.fill : '#22d3ee';
    const c2 = el.accentColor || '#a855f7';
    const startX = cx - span * 0.5;

    ctx.save();
    for (let i = 0; i < pairs; i += 1) {
      const u = i / (pairs - 1);
      const x = startX + u * span;
      const a = u * TWO_PI * 2.5 + phase * (el.speed ?? 1);
      const y1 = cy + Math.sin(a) * amp;
      const y2 = cy - Math.sin(a) * amp;
      const depth = Math.cos(a);

      ctx.strokeStyle = hexToRgbaSafe('#94a3b8', 0.25 + 0.35 * (0.5 + 0.5 * depth));
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y2);
      ctx.stroke();

      const r1 = 8 + (0.5 + 0.5 * depth) * 7;
      const r2 = 8 + (0.5 - 0.5 * depth) * 7;
      ctx.fillStyle = c1;
      ctx.shadowColor = hexToRgbaSafe(c1, 0.8);
      ctx.shadowBlur = 14 * glowBoost;
      ctx.beginPath();
      ctx.arc(x, y1, r1, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = c2;
      ctx.shadowColor = hexToRgbaSafe(c2, 0.8);
      ctx.beginPath();
      ctx.arc(x, y2, r2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  if (el.type === 'ringOrbit') {
    const cx = el.cx ?? 960;
    const cy = el.cy ?? 540;
    const rx = el.rx && el.rx > 20 ? el.rx : 340;
    const ry = el.ry && el.ry > 10 ? el.ry : 120;
    const count = Math.min(8, Math.max(1, el.count ?? 3));
    const ringC = el.stroke && el.stroke !== 'none' ? el.stroke : el.fill || '#38bdf8';
    const nodeC = el.accentColor || '#fbbf24';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((el.rotateDeg ?? -12) * Math.PI) / 180);
    for (let i = 0; i < count; i += 1) {
      const s = 1 + i * 0.28;
      ctx.strokeStyle = hexToRgbaSafe(ringC, (0.62 - i * 0.1) * baseOpacity);
      ctx.lineWidth = Math.max(1.5, el.strokeWidth ?? 2.4);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * s, ry * s, 0, 0, TWO_PI);
      ctx.stroke();

      const ang = phase * (i % 2 === 0 ? 1 : -1) * (el.speed ?? 1) + i * 1.9;
      const nx = Math.cos(ang) * rx * s;
      const ny = Math.sin(ang) * ry * s;
      ctx.fillStyle = nodeC;
      ctx.shadowColor = hexToRgbaSafe(nodeC, 0.9);
      ctx.shadowBlur = 18 * glowBoost;
      ctx.beginPath();
      ctx.arc(nx, ny, 7 + (i === 0 ? 4 : 0), 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  if (el.type === 'particles') {
    const count = Math.min(180, Math.max(10, el.count ?? 60));
    const rand = seededRand(seed);
    const colors = el.colors && el.colors.length > 0 ? el.colors : [el.fill || '#fde68a', el.accentColor || '#fb923c'];
    const baseSize = Math.max(2, Math.min(28, el.size ?? 7));
    const dirY = el.shape === 'bubble' || el.shape === 'spark' || el.shape === 'ember' ? -1 : 1;
    const speed = el.speed ?? 1;

    for (let i = 0; i < count; i += 1) {
      const bx = rand() * VIEW_W;
      const by = rand() * VIEW_H;
      const sz = baseSize * (0.45 + rand() * 0.95);
      const prog = (t * speed + rand()) % 1;
      const py =
        el.shape === 'firefly' || el.shape === 'dust'
          ? by + Math.sin(phase + i * 1.3) * 42
          : (by + prog * dirY * VIEW_H + VIEW_H * 2) % VIEW_H;
      const px = bx + Math.sin(phase + i * 0.9) * (24 + sz * 2);
      const col = colors[i % colors.length];
      const alpha = (0.35 + rand() * 0.55) * baseOpacity;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.sin(phase + i) * 0.8);
      if (el.shape === 'bubble') {
        ctx.strokeStyle = hexToRgbaSafe(col, alpha);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, sz, 0, TWO_PI);
        ctx.stroke();
      } else if (el.shape === 'petal' || el.shape === 'leaf') {
        ctx.fillStyle = hexToRgbaSafe(col, alpha);
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 1.4, sz * 0.65, 0, 0, TWO_PI);
        ctx.fill();
      } else if (el.shape === 'diamond') {
        ctx.fillStyle = hexToRgbaSafe(col, alpha);
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.75, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.75, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = hexToRgbaSafe(col, alpha);
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.65, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
    return true;
  }

  if (el.type === 'lanterns') {
    const count = Math.min(36, Math.max(6, el.count ?? 16));
    const rand = seededRand(seed);
    const bodyC = el.fill && el.fill !== 'none' ? el.fill : '#f59e0b';
    const glowC = el.glowColor || '#fef08a';
    for (let i = 0; i < count; i += 1) {
      const bx = rand() * VIEW_W;
      const by = rand() * VIEW_H;
      const prog = (t * (el.speed ?? 1) + rand()) % 1;
      const y = (by - prog * (VIEW_H + 140) + VIEW_H + 140) % (VIEW_H + 140) - 70;
      const x = bx + Math.sin(phase + i * 1.1) * 24;
      const s = 14 + rand() * 24;
      const g = ctx.createRadialGradient(x, y, 2, x, y, s * 2.2);
      g.addColorStop(0, hexToRgbaSafe(glowC, 0.72 * glowBoost));
      g.addColorStop(0.45, hexToRgbaSafe(bodyC, 0.28));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, s * 2.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bodyC;
      drawRoundedRectPath(ctx, x - s * 0.45, y - s * 0.58, s * 0.9, s * 1.15, s * 0.28);
      ctx.fill();
      ctx.fillStyle = glowC;
      ctx.beginPath();
      ctx.arc(x, y + s * 0.15, s * 0.26, 0, TWO_PI);
      ctx.fill();
    }
    return true;
  }

  if (el.type === 'lightning') {
    const pulseWindow = Math.sin(phase * 2 + seed * 0.1);
    if (pulseWindow < 0.72) return true;
    const strength = (pulseWindow - 0.72) / 0.28;
    const rand = seededRand(seed + Math.floor(t * 2) * 19);
    let lx = el.cx ?? 960;
    let ly = 0;
    const targetY = el.y && el.y > 200 ? el.y : 720;
    const boltC = el.fill && el.fill !== 'none' ? el.fill : '#e0f2fe';
    ctx.save();
    ctx.strokeStyle = hexToRgbaSafe(boltC, strength);
    ctx.lineWidth = 4;
    ctx.shadowColor = hexToRgbaSafe('#38bdf8', strength);
    ctx.shadowBlur = 28 * glowBoost;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    for (let s = 0; s < 10; s += 1) {
      lx += (rand() - 0.5) * 90;
      ly += targetY / 10;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (el.type === 'mountain') {
    const x = el.x ?? 0;
    const y = el.y ?? 420;
    const w = el.w ?? 640;
    const h = el.h ?? 320;
    const litC = el.fill && el.fill !== 'none' ? el.fill : '#6c4f6e';
    const shadeC = el.sideColor || '#3c2a4d';
    const peakX = x + w * 0.48;
    ctx.fillStyle = litC;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(peakX, y);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shadeC;
    ctx.beginPath();
    ctx.moveTo(peakX, y);
    ctx.lineTo(x + w * 0.56, y + h * 0.42);
    ctx.lineTo(x + w * 0.44, y + h * 0.62);
    ctx.lineTo(x + w * 0.62, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    return true;
  }

  if (el.type === 'cloud') {
    const cx = el.cx ?? 600;
    const cy = el.cy ?? 220;
    const rx = el.rx ?? 110;
    const ry = el.ry ?? 34;
    ctx.fillStyle = el.fill && el.fill !== 'none' ? el.fill : '#ffd6ba';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry * 0.72, 0, 0, TWO_PI);
    ctx.ellipse(cx - rx * 0.42, cy - ry * 0.18, rx * 0.5, ry * 0.68, 0, 0, TWO_PI);
    ctx.ellipse(cx + rx * 0.36, cy - ry * 0.25, rx * 0.56, ry * 0.78, 0, 0, TWO_PI);
    ctx.fill();
    return true;
  }

  if (el.type === 'smoke') {
    const cx = el.cx ?? 700;
    const cy = el.cy ?? 260;
    const r = el.r ?? 26;
    ctx.fillStyle = el.fill && el.fill !== 'none' ? el.fill : '#f8fafc';
    for (let i = 0; i < 4; i += 1) {
      const drift = Math.sin(phase + i * 0.9) * 14;
      const sx = cx + i * r * 0.9 + drift;
      const sy = cy - i * r * 0.55;
      const sr = r * (0.7 + i * 0.28);
      ctx.globalAlpha = baseOpacity * (0.45 - i * 0.08);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = baseOpacity;
    return true;
  }

  if (el.type === 'tree') {
    const cx = el.cx ?? 300;
    const y = el.y ?? 720;
    const h = el.h ?? 140;
    const foliageC = el.fill && el.fill !== 'none' ? el.fill : '#1e3a2f';
    const trunkC = el.sideColor || '#3b2820';
    ctx.fillStyle = trunkC;
    ctx.fillRect(cx - h * 0.045, y - h * 0.28, h * 0.09, h * 0.28);
    ctx.fillStyle = foliageC;
    if (el.treeStyle === 'round') {
      ctx.beginPath();
      ctx.arc(cx, y - h * 0.55, h * 0.34, 0, TWO_PI);
      ctx.fill();
    } else {
      for (let tier = 0; tier < 3; tier += 1) {
        const ty = y - h * (0.22 + tier * 0.22);
        const tw = h * (0.34 - tier * 0.075);
        const lh = h * 0.36;
        ctx.beginPath();
        ctx.moveTo(cx, ty - lh);
        ctx.lineTo(cx - tw, ty);
        ctx.lineTo(cx + tw, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
    return true;
  }

  if (el.type === 'boat') {
    const cx = el.cx ?? 900;
    const cy = el.cy ?? 735;
    const rx = el.rx ?? 66;
    const ry = el.ry ?? 22;
    const hullC = el.fill && el.fill !== 'none' ? el.fill : '#1e293b';
    const sailC = el.accentColor || '#fff7ed';
    ctx.strokeStyle = hullC;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry * 0.3);
    ctx.lineTo(cx, cy - ry * 3.5);
    ctx.stroke();
    ctx.fillStyle = sailC;
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - ry * 3.3);
    ctx.lineTo(cx + rx * 0.68, cy - ry * 0.55);
    ctx.lineTo(cx + 3, cy - ry * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hullC;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy - ry * 0.3);
    ctx.lineTo(cx + rx, cy - ry * 0.3);
    ctx.lineTo(cx + rx * 0.72, cy + ry * 0.65);
    ctx.lineTo(cx - rx * 0.75, cy + ry * 0.65);
    ctx.closePath();
    ctx.fill();
    return true;
  }

  if (el.type === 'bird') {
    const cx = el.cx ?? 800;
    const cy = el.cy ?? 260;
    const rx = el.rx ?? 18;
    const flap = Math.sin(phase * 3 + idx * 1.1) * (el.ry ?? 7);
    ctx.strokeStyle = el.fill && el.fill !== 'none' ? el.fill : '#2b2d42';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy + flap);
    ctx.quadraticCurveTo(cx - rx * 0.4, cy - 6, cx, cy);
    ctx.quadraticCurveTo(cx + rx * 0.4, cy - 6, cx + rx, cy + flap);
    ctx.stroke();
    return true;
  }

  if (el.type === 'card') {
    const x = el.x ?? 400;
    const y = el.y ?? 260;
    const w = el.w ?? 360;
    const h = el.h ?? 220;
    const rx = el.rx ?? 20;
    const bgC = el.fill && el.fill !== 'none' ? el.fill : '#0f172a';
    const borderC = el.stroke && el.stroke !== 'none' ? el.stroke : '#38bdf8';
    const barC = el.accentColor || '#38bdf8';
    const bars = el.cols ?? 5;

    drawRoundedRectPath(ctx, x, y, w, h, rx);
    ctx.fillStyle = hexToRgbaSafe(bgC, el.opacity ?? 0.85);
    ctx.fill();
    ctx.strokeStyle = hexToRgbaSafe(borderC, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();

    if (bars > 0) {
      const innerX = x + 28;
      const innerW = w - 56;
      const baseY = y + h - 28;
      const maxH = h * 0.52;
      const gap = 14;
      const bw = Math.max(8, (innerW - gap * (bars - 1)) / bars);
      for (let b = 0; b < bars; b += 1) {
        const bh = maxH * (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(phase + b * 0.9 + idx)));
        drawRoundedRectPath(ctx, innerX + b * (bw + gap), baseY - bh, bw, bh, 5);
        ctx.fillStyle = barC;
        ctx.fill();
      }
    }
    return true;
  }

  if (el.type === 'repeat') {
    const count = Math.min(48, Math.max(2, el.count ?? 8));
    const startX = el.x ?? 200;
    const startY = el.y ?? 540;
    const dx = el.dx ?? 90;
    const dy = el.dy ?? 0;
    const sz = el.size && el.size > 4 ? el.size : 28;
    const col = el.fill && el.fill !== 'none' ? el.fill : '#38bdf8';
    const strokeC = el.stroke && el.stroke !== 'none' ? el.stroke : '';
    const amp = el.amp ?? 0;
    const freq = el.freq ?? 1;
    const shape = el.shape || 'circle';

    for (let i = 0; i < count; i += 1) {
      const wave = amp > 0 ? Math.sin(phase + (i / count) * TWO_PI * freq) * amp : 0;
      const rx = startX + i * dx;
      const ry = startY + i * dy + wave;
      ctx.fillStyle = hexToRgbaSafe(col, baseOpacity);
      if (shape === 'rect') {
        drawRoundedRectPath(ctx, rx - sz * 0.5, ry - (el.h || sz) * 0.5, sz, el.h || sz, el.rx ?? 4);
        ctx.fill();
      } else if (shape === 'line') {
        ctx.strokeStyle = hexToRgbaSafe(strokeC || col, baseOpacity);
        ctx.lineWidth = Math.max(1.5, el.strokeWidth ?? 3);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, ry + (el.h || sz * 2));
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(rx, ry, sz * 0.5, 0, TWO_PI);
        ctx.fill();
      }
      if (strokeC && shape !== 'line') {
        ctx.strokeStyle = hexToRgbaSafe(strokeC, baseOpacity);
        ctx.lineWidth = Math.max(1, el.strokeWidth ?? 2);
        ctx.stroke();
      }
    }
    return true;
  }

  return false;
}

function drawElementShape(
  ctx: CanvasRenderingContext2D,
  el: MotionVectorElement,
  t: number,
  phase: number,
  idx: number,
  glowBoost: number
): void {
  if (el.blendMode && el.blendMode !== 'source-over') {
    ctx.globalCompositeOperation = el.blendMode;
  }
  if (drawCompositeElement(ctx, el, t, phase, idx, glowBoost)) {
    return;
  }

  const bounds = getElementBounds(el);
  const fillStyle = buildFillStyle(ctx, el, bounds);
  const hasStroke = Boolean(el.stroke && el.stroke !== 'none' && (el.strokeWidth ?? 0) > 0);

  if (el.glow && el.glow > 0.01) {
    const gc = el.glowColor || (el.fill && el.fill !== 'none' ? el.fill : el.stroke || '#fbbf24');
    ctx.shadowColor = hexToRgbaSafe(gc, Math.min(0.95, el.glow * 0.9));
    ctx.shadowBlur = 12 + el.glow * 46;
  }

  if (el.type === 'path' && el.d) {
    try {
      const path2d = new Path2D(el.d);
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill(path2d);
      }
      if (hasStroke) {
        ctx.strokeStyle = el.stroke!;
        ctx.lineWidth = el.strokeWidth ?? 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (el.dash) ctx.setLineDash(el.dash);
        ctx.stroke(path2d);
      }
    } catch {
      // Skip malformed path cleanly
    }
    return;
  }

  if (el.type === 'rect') {
    drawRoundedRectPath(ctx, el.x ?? 0, el.y ?? 0, el.w ?? 0, el.h ?? 0, el.rx ?? 0);
  } else if (el.type === 'circle') {
    ctx.beginPath();
    ctx.arc(el.cx ?? 960, el.cy ?? 540, Math.max(0.5, el.r ?? 20), 0, TWO_PI);
  } else if (el.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      el.cx ?? 960,
      el.cy ?? 540,
      Math.max(0.5, el.rx ?? 30),
      Math.max(0.5, el.ry ?? 20),
      0,
      0,
      TWO_PI
    );
  } else if (el.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(el.x1 ?? 0, el.y1 ?? 0);
    ctx.lineTo(el.x2 ?? 0, el.y2 ?? 0);
  } else if (el.type === 'polygon' && el.points && el.points.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(el.points[0][0], el.points[0][1]);
    for (let i = 1; i < el.points.length; i += 1) {
      ctx.lineTo(el.points[i][0], el.points[i][1]);
    }
    ctx.closePath();
  } else {
    return;
  }

  if (fillStyle && el.type !== 'line') {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (hasStroke) {
    ctx.strokeStyle = el.stroke!;
    ctx.lineWidth = el.strokeWidth ?? 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (el.dash) ctx.setLineDash(el.dash);
    ctx.stroke();
  }
}

export function renderVectorSceneFrame(
  ctx: CanvasRenderingContext2D,
  vs: MotionVectorScene,
  width: number,
  height: number,
  t: number,
  opts?: {
    zoomBoost?: number;
    glowBoost?: number;
    showBackground?: boolean;
    hiddenLayers?: string[];
  }
): void {
  const phase = t * TWO_PI;
  const zoomBoost = Math.max(0, Math.min(2.2, opts?.zoomBoost ?? 1));
  const styleGlowFactor =
    vs.artStyle === '3d_render' ? 1.18 : vs.artStyle === 'line_art' ? 0.85 : vs.artStyle === 'ui_mesh' ? 1.08 : 1;
  const glowBoost = Math.max(0.35, Math.min(2, (opts?.glowBoost ?? 1) * styleGlowFactor));
  const hiddenSet =
    opts?.hiddenLayers && opts.hiddenLayers.length > 0 ? new Set(opts.hiddenLayers) : null;

  ctx.save();
  ctx.scale(width / VIEW_W, height / VIEW_H);

  // 1. Multi-stop background gradient
  if (opts?.showBackground !== false) {
    const colors = vs.bgColors.length >= 2 ? vs.bgColors : ['#0b1220', '#1e293b'];
    let bgGrad: CanvasGradient;
    if (vs.bgType === 'radial') {
      bgGrad = ctx.createRadialGradient(
        VIEW_W * 0.5,
        VIEW_H * 0.48,
        VIEW_W * 0.04,
        VIEW_W * 0.5,
        VIEW_H * 0.5,
        VIEW_W * 0.72
      );
    } else {
      const rad = ((vs.bgAngleDeg - 90) * Math.PI) / 180;
      const dx = Math.cos(rad) * VIEW_W * 0.55;
      const dy = Math.sin(rad) * VIEW_H * 0.55;
      bgGrad = ctx.createLinearGradient(
        VIEW_W * 0.5 - dx,
        VIEW_H * 0.5 - dy,
        VIEW_W * 0.5 + dx,
        VIEW_H * 0.5 + dy
      );
    }
    colors.forEach((hex, idx) => {
      bgGrad.addColorStop(colors.length === 1 ? 0 : idx / (colors.length - 1), hex);
    });
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Distinct art-style atmospheric surface layer (zero text / zero HUD clutter)
    const accentHex = colors[colors.length - 1] || '#ffffff';
    const midHex = colors[Math.min(1, colors.length - 1)] || accentHex;
    const baseLum = hexToHslSimple(colors[0]).l;
    const isLightBg = baseLum > 0.6;
    if (vs.artStyle === 'ui_mesh') {
      // Soft dual-focal animated mesh glow pools for crisp SaaS/fintech polish
      const orb1X = VIEW_W * (0.28 + 0.14 * Math.sin(phase));
      const orb1Y = VIEW_H * (0.3 + 0.12 * Math.cos(phase));
      const orb2X = VIEW_W * (0.74 - 0.14 * Math.cos(phase));
      const orb2Y = VIEW_H * (0.7 - 0.12 * Math.sin(phase));
      ctx.save();
      ctx.globalCompositeOperation = isLightBg ? 'multiply' : 'screen';
      ctx.globalAlpha = isLightBg ? 0.16 : 0.24;
      const g1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, VIEW_W * 0.42);
      g1.addColorStop(0, accentHex);
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const g2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, VIEW_W * 0.38);
      g2.addColorStop(0, midHex);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    } else if (vs.artStyle === '3d_render') {
      // Volumetric directional key-light rim sweep
      const lx = VIEW_W * (0.18 + 0.18 * Math.sin(phase));
      const ly = VIEW_H * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = isLightBg ? 'soft-light' : 'screen';
      ctx.globalAlpha = isLightBg ? 0.26 : 0.22;
      const key = ctx.createRadialGradient(lx, ly, 20, lx, ly, VIEW_W * 0.68);
      key.addColorStop(0, '#ffffff');
      key.addColorStop(0.35, accentHex);
      key.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = key;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    } else if (vs.artStyle === 'line_art') {
      // Delicate hairline architectural drafting grid
      ctx.save();
      ctx.strokeStyle = isLightBg ? 'rgba(15,23,42,0.065)' : 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      const step = 96;
      const shiftX = Math.sin(phase) * 14;
      for (let gx = -step; gx <= VIEW_W + step; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx + shiftX, 0);
        ctx.lineTo(gx + shiftX, VIEW_H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= VIEW_H; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(VIEW_W, gy);
        ctx.stroke();
      }
      ctx.restore();
    } else if (vs.artStyle === 'abstract') {
      // Sweeping organic diagonal light-curtain sheen
      ctx.save();
      ctx.globalCompositeOperation = isLightBg ? 'overlay' : 'screen';
      ctx.globalAlpha = isLightBg ? 0.2 : 0.16;
      const sweepOffset = Math.sin(phase) * VIEW_W * 0.22;
      const sheen = ctx.createLinearGradient(
        VIEW_W * 0.1 + sweepOffset,
        0,
        VIEW_W * 0.9 + sweepOffset,
        VIEW_H
      );
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.45, accentHex);
      sheen.addColorStop(0.55, '#ffffff');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    } else {
      // Rich Adobe Stock studio ambient light bloom for crisp 2D vector gradients (zero color corruption)
      const bloomX = VIEW_W * (0.34 + 0.12 * Math.sin(phase));
      const bloomY = VIEW_H * (0.28 + 0.08 * Math.cos(phase));
      ctx.save();
      ctx.globalCompositeOperation = isLightBg ? 'soft-light' : 'screen';
      ctx.globalAlpha = isLightBg ? 0.14 : 0.16;
      const amb = ctx.createRadialGradient(bloomX, bloomY, 24, bloomX, bloomY, VIEW_W * 0.54);
      amb.addColorStop(0, accentHex);
      amb.addColorStop(0.5, midHex);
      amb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = amb;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
  }

  // 2. Diverse seamless camera trajectories (strictly honors 'static' tripod mode!)
  const camMode: VectorCameraMode = vs.cameraMode ?? 'orbit';
  const baseZoom = camMode === 'static' ? 0 : Math.max(0.025, vs.cameraZoom * zoomBoost);
  let camZoom = camMode === 'static' ? 1 : 1 + baseZoom + Math.sin(phase) * (baseZoom * 0.4);
  let camX = 0;
  let camY = 0;
  let camRollRad = camMode === 'static' ? 0 : ((vs.cameraRollDeg ?? 0) * Math.PI) / 180;

  if (camMode === 'static') {
    camZoom = 1;
    camX = 0;
    camY = 0;
    camRollRad = 0;
  } else if (camMode === 'dolly_in') {
    camZoom = 1 + baseZoom * 0.6 + (0.5 - 0.5 * Math.cos(phase)) * (baseZoom * 1.45);
    camX = Math.sin(phase) * vs.cameraDriftX * 0.3 * zoomBoost;
  } else if (camMode === 'dolly_out') {
    camZoom = 1 + baseZoom * 2.0 - (0.5 - 0.5 * Math.cos(phase)) * (baseZoom * 1.35);
    camY = Math.sin(phase) * vs.cameraDriftY * 0.35 * zoomBoost;
  } else if (camMode === 'pan_horizontal') {
    camZoom = 1 + Math.max(0.045, baseZoom * 1.3);
    camX = Math.sin(phase) * Math.max(24, Math.abs(vs.cameraDriftX) * 1.4) * zoomBoost * (vs.cameraDriftX < 0 ? -1 : 1);
    camY = Math.cos(phase) * 4 * zoomBoost;
  } else if (camMode === 'crane_vertical') {
    camZoom = 1 + Math.max(0.045, baseZoom * 1.25);
    camX = Math.cos(phase) * 8 * zoomBoost;
    camY = Math.sin(phase) * Math.max(18, Math.abs(vs.cameraDriftY) * 1.5) * zoomBoost * (vs.cameraDriftY < 0 ? -1 : 1);
  } else if (camMode === 'figure_eight') {
    camZoom = 1 + Math.max(0.04, baseZoom * 1.15) + Math.sin(phase * 2) * 0.012 * zoomBoost;
    camX = Math.sin(phase) * Math.max(20, Math.abs(vs.cameraDriftX) * 1.15) * zoomBoost;
    camY = Math.sin(phase * 2) * Math.max(12, Math.abs(vs.cameraDriftY) * 1.15) * zoomBoost;
  } else if (camMode === 'dutch_drift') {
    camZoom = 1 + Math.max(0.06, baseZoom * 1.5);
    camRollRad = Math.sin(phase) * Math.max(0.025, Math.abs(camRollRad || 0.03));
    camX = Math.cos(phase) * vs.cameraDriftX * 0.7 * zoomBoost;
    camY = Math.sin(phase) * vs.cameraDriftY * 0.7 * zoomBoost;
  } else if (camMode === 'diagonal_glide') {
    camZoom = 1 + Math.max(0.05, baseZoom * 1.35);
    const sx = vs.cameraDriftX < 0 ? -1 : 1;
    const sy = vs.cameraDriftY < 0 ? -1 : 1;
    camX = Math.sin(phase) * Math.max(22, Math.abs(vs.cameraDriftX) * 1.2) * sx * zoomBoost;
    camY = Math.sin(phase) * Math.max(14, Math.abs(vs.cameraDriftY) * 1.2) * sy * zoomBoost;
  } else {
    camX = Math.sin(phase) * vs.cameraDriftX * zoomBoost;
    camY = Math.cos(phase) * vs.cameraDriftY * zoomBoost;
  }

  ctx.save();
  ctx.translate(VIEW_W * 0.5 + camX, VIEW_H * 0.5 + camY);
  if (Math.abs(camRollRad) > 0.0005) {
    ctx.rotate(camRollRad);
  }
  ctx.scale(vs.mirrorX ? -camZoom : camZoom, camZoom);
  ctx.translate(-VIEW_W * 0.5, -VIEW_H * 0.5);

  // 3. Draw every custom prompt-matched layer element back-to-front with seamless 2.5D depth parallax
  const totalEls = vs.elements.length;
  for (let i = 0; i < totalEls; i += 1) {
    const el = vs.elements[i];
    const layerName = cleanLayerName(el.layer, inferDefaultLayer(el.type));
    if (hiddenSet && hiddenSet.has(layerName)) continue;

    const bounds = getElementBounds(el);
    const anim = el.anim;
    const baseOpacity = el.opacity ?? 1;

    // Periodic 2.5D depth separation across background (-0.3) -> hero/foreground (+0.65)
    const depthFrac = totalEls > 1 ? i / (totalEls - 1) : 0.5;
    const depthWeight = (depthFrac - 0.32) * zoomBoost;
    const isFullSpanTerrain =
      el.type === 'water' ||
      el.type === 'wetRoad' ||
      el.type === 'grid' ||
      el.type === 'fogBand' ||
      el.type === 'mountainRange' ||
      el.type === 'pineRow' ||
      el.type === 'cityRow';
    const parallaxScale = isFullSpanTerrain ? 5 : 13;

    let tx = Math.sin(phase) * depthWeight * parallaxScale;
    let ty = Math.cos(phase) * depthWeight * (isFullSpanTerrain ? 2.5 : 6.5);
    let rotDeg = el.rotateDeg ?? 0;
    let sc = 1;
    let opacity = baseOpacity;
    let effectiveGlow = (el.glow ?? 0) * glowBoost;

    if (anim && anim.kind !== 'none') {
      const cycles = anim.cycles ?? 1;
      const p = t * cycles * TWO_PI + (anim.phaseOffset ?? 0);
      if (anim.kind === 'parallax') {
        tx += Math.sin(p) * (anim.ampX || 18);
        ty += Math.cos(p) * (anim.ampY || 0);
      } else if (anim.kind === 'float') {
        tx += Math.cos(p) * (anim.ampX || 0);
        ty += Math.sin(p) * (anim.ampY || 12);
      } else if (anim.kind === 'drift') {
        tx += Math.sin(p) * (anim.ampX || 72);
        ty += Math.sin(p * 2) * (anim.ampY || 4);
      } else if (anim.kind === 'sway') {
        rotDeg += Math.sin(p) * (anim.ampDeg || 4);
        tx += Math.sin(p) * (anim.ampX || 0);
      } else if (anim.kind === 'pulse') {
        const amp = anim.ampOpacity || 0.22;
        opacity = Math.max(0.05, Math.min(1, baseOpacity + Math.sin(p) * amp));
        effectiveGlow = Math.min(1.3, effectiveGlow * (1 + Math.sin(p) * 0.28));
      } else if (anim.kind === 'shimmer') {
        tx += Math.sin(p) * (anim.ampX || 14);
        const ampOp = anim.ampOpacity || 0.18;
        opacity = Math.max(0.08, Math.min(1, baseOpacity + Math.cos(p * 2) * ampOp));
      } else if (anim.kind === 'rotate') {
        rotDeg += t * cycles * 360;
      } else if (anim.kind === 'scaleBreath') {
        sc = 1 + Math.sin(p) * (anim.ampScale || 0.05);
      }
    }

    ctx.save();
    ctx.globalAlpha = opacity;

    const needsTransform = tx !== 0 || ty !== 0 || rotDeg !== 0 || sc !== 1;
    if (needsTransform) {
      ctx.translate(bounds.cx + tx, bounds.cy + ty);
      if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
      if (sc !== 1) ctx.scale(sc, sc);
      ctx.translate(-bounds.cx, -bounds.cy);
    }

    const renderEl: MotionVectorElement =
      effectiveGlow !== (el.glow ?? 0) ? { ...el, glow: Math.min(1, effectiveGlow) } : el;
    drawElementShape(ctx, renderEl, t, phase, i, glowBoost);
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}
