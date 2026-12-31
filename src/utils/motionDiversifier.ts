import type {
  MotionArtStyle,
  MotionVectorElement,
  MotionVectorScene,
  VectorCameraMode,
  VectorSceneSignature,
} from './vectorSceneRenderer.ts';
import {
  ALL_MOTION_ART_STYLES,
  RANDOMIZABLE_VECTOR_CAMERA_MODES,
  sanitizeVectorScene,
} from './vectorSceneRenderer.ts';
import type {
  PromptIntegritySpec,
  PromptIntegritySummary,
  PromptLockedAxes,
} from './promptIntegrity.ts';

export type MotionStyleModeId =
  | 'cinematic_live_action'
  | '3d_stylized'
  | 'vector_motion_graphic'
  | 'neo_noir'
  | 'documentary_handheld'
  | 'architectural_visualization'
  | 'editorial_luxury_glass'
  | 'kinetic_retro_synth';

export type MotionVectorId =
  | 'left_to_right_sweep'
  | 'right_to_left_drift'
  | 'radial_zoom_expand'
  | 'radial_converge_pull'
  | 'diagonal_ascend_ne'
  | 'diagonal_descend_sw'
  | 'vertical_lift_reveal'
  | 'orbital_counter_swirl';

export interface MotionStyleVariationProfile {
  id: MotionStyleModeId;
  label: string;
  rendererStyle: MotionArtStyle;
  directionHint: string;
  colorGradeDefault: string;
  lightingBias: string;
  preferredBgTypes: Array<'linear' | 'radial'>;
}

export const MOTION_STYLE_VARIATION_PROFILES: MotionStyleVariationProfile[] = [
  {
    id: 'cinematic_live_action',
    label: 'Cinematic Live-Action',
    rendererStyle: '3d_render',
    directionHint:
      'Photoreal-feeling cinematic composition with strong foreground/midground/background depth separation, shallow-focus bokeh atmospheric haze, directional key lighting, and sweeping feature-film camera motion.',
    colorGradeDefault: 'warm anamorphic amber-teal cinema grade with rich shadow roll-off',
    lightingBias: 'golden-hour directional key light with crisp atmospheric backlight',
    preferredBgTypes: ['linear', 'radial'],
  },
  {
    id: '3d_stylized',
    label: '3D Stylized',
    rendererStyle: '3d_render',
    directionHint:
      'Sculpted stylized 3D motion-design world with soft beveled depth planes, subsurface-like luminous glows, crisp rim highlights, floating volumetric accents, and smooth orbital parallax.',
    colorGradeDefault: 'vibrant sculpted satin 3D grade with luminous specular highlights',
    lightingBias: 'three-point studio rim lighting with soft bounced fill',
    preferredBgTypes: ['radial', 'linear'],
  },
  {
    id: 'vector_motion_graphic',
    label: 'Vector / Motion Graphic',
    rendererStyle: '2d_vector',
    directionHint:
      'Crisp flat-editorial commercial motion graphics with razor-sharp geometry, bold figure-ground hierarchy, rhythmic kinetic easing, clean layered shapes, and zero muddy clutter.',
    colorGradeDefault: 'crisp high-contrast editorial studio palette with vivid spot accents',
    lightingBias: 'clean even editorial illumination with crisp tonal stepping',
    preferredBgTypes: ['linear', 'radial'],
  },
  {
    id: 'neo_noir',
    label: 'Neo-Noir',
    rendererStyle: 'line_art',
    directionHint:
      'Moody high-contrast neo-noir visual grammar featuring deep velvety shadows, razor-thin electric rim lines, misty light shafts, wet specular reflections, and deliberate suspenseful drift.',
    colorGradeDefault: 'deep obsidian chiaroscuro grade with electric cyan/crimson rim glow',
    lightingBias: 'sharp backlit silhouettes with narrow volumetric light shafts',
    preferredBgTypes: ['radial', 'linear'],
  },
  {
    id: 'documentary_handheld',
    label: 'Documentary Handheld',
    rendererStyle: 'abstract',
    directionHint:
      'Organic observational documentary framing with natural asymmetric off-center subjects, authentic subtle ambient drift, layered atmospheric depth, and grounded earthy restraint.',
    colorGradeDefault: 'natural muted filmic grade with soft organic tonal contrast',
    lightingBias: 'diffused natural overcast daylight with gentle atmospheric falloff',
    preferredBgTypes: ['linear'],
  },
  {
    id: 'architectural_visualization',
    label: 'Architectural Visualization',
    rendererStyle: 'ui_mesh',
    directionHint:
      'Ultra-clean contemporary architectural visualization with monumental perspective planes, crisp wireframe guides, structured rhythm, refined glass transparency, and poised linear tracking.',
    colorGradeDefault: 'refined gallery platinum, warm stone, and cool glass refraction grade',
    lightingBias: 'crisp oblique architectural sunbeam casting structured depth shadows',
    preferredBgTypes: ['linear', 'radial'],
  },
  {
    id: 'editorial_luxury_glass',
    label: 'Editorial Luxury Glass',
    rendererStyle: 'ui_mesh',
    directionHint:
      'High-fashion commercial backdrop blending frosted translucent layers, silky glowing light ribbons, delicate specular dust, expansive breathing room, and serene prestige pacing.',
    colorGradeDefault: 'frosted pearl-champagne and deep jewel luxury refraction grade',
    lightingBias: 'soft diffused beauty softbox glow with crystalline edge catchlights',
    preferredBgTypes: ['radial', 'linear'],
  },
  {
    id: 'kinetic_retro_synth',
    label: 'Kinetic Retro Synth',
    rendererStyle: 'abstract',
    directionHint:
      'High-energy retro-futuristic kinetic composition with bold horizon perspective, glowing chromatic waves, energetic geometric repetition, electric atmosphere, and crisp rhythmic forward flow.',
    colorGradeDefault: 'vivid electric duotone twilight grade with crisp neon saturation',
    lightingBias: 'intense chromatic split-lighting with glowing horizon radiance',
    preferredBgTypes: ['linear', 'radial'],
  },
];

export const ALL_MOTION_STYLE_MODE_IDS: MotionStyleModeId[] =
  MOTION_STYLE_VARIATION_PROFILES.map((p) => p.id);

export const LIGHTING_VARIATION_PROFILES: string[] = [
  'soft architectural key light with brushed metallic rim sheen',
  'anamorphic horizontal lens gleam with deep executive contrast',
  'volumetric diagonal studio light shafts with velvety shadows',
  'frosted glass refraction with crisp platinum catchlights',
  'warm editorial backlit glow with subtle bokeh depth haze',
  'minimal gallery lighting with ultra-smooth tonal gradation',
  'sunlit bright editorial daylight with clean airy highlights',
  'vivid duotone split-lighting with crisp chromatic contrast',
  'moody chiaroscuro top-down spotlight with long soft falloff',
  'cool twilight ambient bounce with sharp luminous edge accents',
];

export const FRAMING_VARIATION_PROFILES: string[] = [
  'left-weighted focal composition with open breathing room on the right',
  'right-weighted focal composition with cinematic negative space on the left',
  'low heroic horizon angle emphasizing tall vertical depth and sky expanse',
  'high panoramic elevated vantage revealing broad layered perspective',
  'diagonal sweeping composition guiding the eye corner-to-corner',
  'centered symmetrical showcase with radial depth layers receding outward',
  'intimate macro off-center close-up with exaggerated foreground parallax',
  'wide theatrical split-plane framing balancing upper and lower motion rhythms',
  'rule-of-thirds upper-left anchor with sweeping diagonal counter-balance',
  'deep layered corridor perspective pulling gaze toward an asymmetric vanishing point',
];

export const COLOR_GRADE_PROFILES: string[] = [
  'warm amber-teal cinema LUT with velvety deep shadows',
  'crisp cool platinum-slate commercial grade with clean whites',
  'rich emerald-gold luxury editorial grading',
  'vivid duotone coral-indigo chromatic split grade',
  'muted organic sage-cream Nordic documentary grade',
  'deep obsidian noir with electric rim highlights',
  'sun-drenched apricot-terracotta golden hour grade',
  'luminous sapphire-violet futuristic glass grade',
  'soft rose-pearl pastel high-fashion grade',
  'high-contrast monochrome-accent silver-graphite grade',
];

export interface MotionVectorSpec {
  id: MotionVectorId;
  label: string;
  driftXSign: number;
  driftYSign: number;
  flowDirection: -1 | 1;
  zoomMin: number;
  zoomMax: number;
  rollBiasDeg: number;
  preferredCameraModes: VectorCameraMode[];
}

export const MOTION_VECTOR_SPECS: MotionVectorSpec[] = [
  {
    id: 'left_to_right_sweep',
    label: 'Left-to-Right Horizontal Sweep',
    driftXSign: 1,
    driftYSign: 0.15,
    flowDirection: 1,
    zoomMin: 0.022,
    zoomMax: 0.042,
    rollBiasDeg: 0,
    preferredCameraModes: ['pan_horizontal', 'diagonal_glide'],
  },
  {
    id: 'right_to_left_drift',
    label: 'Right-to-Left Counter Drift',
    driftXSign: -1,
    driftYSign: -0.15,
    flowDirection: -1,
    zoomMin: 0.024,
    zoomMax: 0.045,
    rollBiasDeg: -0.8,
    preferredCameraModes: ['pan_horizontal', 'figure_eight'],
  },
  {
    id: 'radial_zoom_expand',
    label: 'Radial Forward Push-In',
    driftXSign: 0.25,
    driftYSign: -0.2,
    flowDirection: 1,
    zoomMin: 0.048,
    zoomMax: 0.078,
    rollBiasDeg: 0,
    preferredCameraModes: ['dolly_in', 'orbit'],
  },
  {
    id: 'radial_converge_pull',
    label: 'Radial Pull-Back Reveal',
    driftXSign: -0.25,
    driftYSign: 0.2,
    flowDirection: -1,
    zoomMin: 0.044,
    zoomMax: 0.072,
    rollBiasDeg: 0.6,
    preferredCameraModes: ['dolly_out', 'orbit'],
  },
  {
    id: 'diagonal_ascend_ne',
    label: 'Diagonal Ascending Glide (SW→NE)',
    driftXSign: 0.85,
    driftYSign: -0.85,
    flowDirection: 1,
    zoomMin: 0.032,
    zoomMax: 0.056,
    rollBiasDeg: 1.4,
    preferredCameraModes: ['diagonal_glide', 'crane_vertical'],
  },
  {
    id: 'diagonal_descend_sw',
    label: 'Diagonal Descending Glide (NE→SW)',
    driftXSign: -0.85,
    driftYSign: 0.85,
    flowDirection: -1,
    zoomMin: 0.03,
    zoomMax: 0.052,
    rollBiasDeg: -1.4,
    preferredCameraModes: ['diagonal_glide', 'dutch_drift'],
  },
  {
    id: 'vertical_lift_reveal',
    label: 'Vertical Crane Lift Reveal',
    driftXSign: 0.18,
    driftYSign: -1,
    flowDirection: 1,
    zoomMin: 0.026,
    zoomMax: 0.048,
    rollBiasDeg: 0,
    preferredCameraModes: ['crane_vertical', 'dolly_out'],
  },
  {
    id: 'orbital_counter_swirl',
    label: 'Orbital Counter-Swirl Parallax',
    driftXSign: 0.6,
    driftYSign: 0.5,
    flowDirection: -1,
    zoomMin: 0.036,
    zoomMax: 0.06,
    rollBiasDeg: 2.1,
    preferredCameraModes: ['figure_eight', 'dutch_drift', 'orbit'],
  },
];

export interface DiversificationSignatureRecord {
  request_id: string;
  seed: number;
  prompt_hash: string;
  applied_style_mode: MotionStyleModeId;
  art_style: MotionArtStyle;
  camera_mode: VectorCameraMode;
  lighting_profile: string;
  framing_profile: string;
  color_grade: string;
  motion_vector: MotionVectorId;
  bg_type: 'linear' | 'radial';
  bg_angle_deg: number;
  palette_key?: string;
  element_key?: string;
  title?: string;
  created_at: number;
}

export interface MotionDiversificationMeta {
  request_id: string;
  seed: number;
  applied_style_mode: MotionStyleModeId;
  applied_style_label: string;
  art_style: MotionArtStyle;
  camera_mode: VectorCameraMode;
  lighting_profile: string;
  framing_profile: string;
  color_grade: string;
  motion_vector: MotionVectorId;
  bg_type: 'linear' | 'radial';
  bg_angle_deg: number;
  prompt_hash: string;
  style_locked: boolean;
  attempt_count: number;
  similarity_score: number;
  generated_at: string;
  source: 'ai_director' | 'procedural_synthesizer';
  prompt_integrity?: PromptIntegritySummary;
}

export interface DiversificationBlueprint {
  request_id: string;
  seed: number;
  prompt_hash: string;
  style_locked: boolean;
  styleProfile: MotionStyleVariationProfile;
  applied_style_mode: MotionStyleModeId;
  applied_style_label: string;
  art_style: MotionArtStyle;
  camera_mode: VectorCameraMode;
  lighting_profile: string;
  framing_profile: string;
  color_grade: string;
  motionVector: MotionVectorSpec;
  motion_vector: MotionVectorId;
  bg_type: 'linear' | 'radial';
  bg_angle_deg: number;
  camera_drift_x: number;
  camera_drift_y: number;
  camera_zoom: number;
  camera_roll_deg: number;
  flow_direction: -1 | 1;
  mirror_x: boolean;
  horizon_y_ratio: number;
  focal_quadrant: 'top_left' | 'top_right' | 'center' | 'lower_left' | 'lower_right';
  composition_variant: number;
  locked_axes?: Partial<PromptLockedAxes>;
}

export interface DiversificationHistorySnapshot {
  avoidStyleModes?: MotionStyleModeId[];
  avoidArtStyles?: MotionArtStyle[];
  avoidCameraModes?: VectorCameraMode[];
  avoidLightings?: string[];
  avoidFramings?: string[];
  avoidColorGrades?: string[];
  avoidMotionVectors?: MotionVectorId[];
  avoidBgAngles?: number[];
  lastBgType?: 'linear' | 'radial';
}

let monotonicRequestCounter = 0;

function fnv1a32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function secureRandomHex(byteCount = 16): string {
  const gCrypto = globalThis.crypto;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    const buf = new Uint8Array(byteCount);
    gCrypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback when Web Crypto is unavailable
  let out = '';
  for (let i = 0; i < byteCount; i++) {
    const mix = Math.floor((Math.random() * 256 + performanceNowMs() + monotonicRequestCounter) % 256);
    out += (mix & 0xff).toString(16).padStart(2, '0');
  }
  return out;
}

function performanceNowMs(): number {
  if (typeof globalThis.performance?.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
}

export function generateMotionRequestId(): string {
  monotonicRequestCounter = (monotonicRequestCounter + 1) % 1_000_000_000;
  const gCrypto = globalThis.crypto;
  if (gCrypto && typeof gCrypto.randomUUID === 'function') {
    return `ml-${gCrypto.randomUUID()}`;
  }
  const hex = secureRandomHex(16);
  return `ml-${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function normalizePromptKey(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .slice(0, 300);
}

export function computePromptHash(prompt: string): string {
  const norm = normalizePromptKey(prompt) || 'empty';
  const h1 = fnv1a32(norm).toString(16).padStart(8, '0');
  const h2 = fnv1a32(`salt:${norm}:len:${norm.length}`).toString(16).padStart(8, '0');
  return `${h1}${h2}`;
}

export function generateHighEntropySceneSeed(params: {
  prompt: string;
  requestId: string;
  nonce?: number;
  uid?: string;
  attempt?: number;
}): number {
  monotonicRequestCounter = (monotonicRequestCounter + 1) % 1_000_000_000;
  const randomEntropy = secureRandomHex(8);
  const raw = [
    normalizePromptKey(params.prompt),
    params.requestId,
    params.uid || 'anon',
    String(params.nonce ?? 0),
    String(params.attempt ?? 0),
    String(monotonicRequestCounter),
    String(Date.now()),
    randomEntropy,
  ].join('|');
  const hA = fnv1a32(raw);
  const hB = fnv1a32(`mix:${randomEntropy}:${hA}:${params.attempt ?? 0}`);
  const combined = ((hA ^ Math.imul(hB, 2654435761)) >>> 0) % 2_140_000_000;
  return combined + 10_000;
}

export function getStyleVariationProfile(id: MotionStyleModeId): MotionStyleVariationProfile {
  return (
    MOTION_STYLE_VARIATION_PROFILES.find((p) => p.id === id) ??
    MOTION_STYLE_VARIATION_PROFILES[0]
  );
}

function angleDistanceDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

function pickNonRepeating<T>(
  pool: readonly T[],
  avoid: readonly T[],
  seed: number,
  stride = 1
): T {
  const recentSet = new Set<T>(avoid);
  const free = pool.filter((item) => !recentSet.has(item));
  if (free.length > 0) {
    return free[Math.abs(seed * stride) % free.length];
  }
  // If every item has been used, avoid the MOST recent items progressively
  if (avoid.length > 0) {
    const mostRecentSet = new Set<T>(avoid.slice(0, Math.max(1, pool.length - 2)));
    const fallbackFree = pool.filter((item) => !mostRecentSet.has(item));
    if (fallbackFree.length > 0) {
      return fallbackFree[Math.abs(seed * stride) % fallbackFree.length];
    }
    const lastUsed = avoid[0];
    const withoutLast = pool.filter((item) => item !== lastUsed);
    if (withoutLast.length > 0) {
      return withoutLast[Math.abs(seed * stride) % withoutLast.length];
    }
  }
  return pool[Math.abs(seed) % pool.length];
}

function pickDistinctBgAngle(avoidAngles: readonly number[], seed: number, minGapDeg = 36): number {
  const base = Math.abs(seed * 7 + 19) % 360;
  for (let step = 0; step < 36; step++) {
    const candidate = (base + step * 37) % 360;
    const tooClose = avoidAngles.some((prev) => angleDistanceDeg(candidate, prev) < minGapDeg);
    if (!tooClose) return candidate;
  }
  // Pick angle that maximizes minimum distance to recent angles
  let bestAngle = base;
  let bestMinDist = -1;
  for (let candidate = 0; candidate < 360; candidate += 10) {
    const minDist = avoidAngles.reduce(
      (min, prev) => Math.min(min, angleDistanceDeg(candidate, prev)),
      180
    );
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      bestAngle = candidate;
    }
  }
  return bestAngle;
}

/**
 * Generates a strictly diversified creative blueprint for a single request.
 * - Different prompts never inherit previous prompt's seed/camera/lighting/framing/grade/motion.
 * - Repeated identical prompts ALWAYS rotate applied_style_mode (when unlocked) + every secondary axis.
 */
export function buildDiversificationBlueprint(params: {
  prompt: string;
  requestId?: string;
  nonce?: number;
  uid?: string;
  attempt?: number;
  requestedArtStyle?: MotionArtStyle;
  artStyleLocked?: boolean;
  samePromptHistory?: DiversificationSignatureRecord[];
  globalHistory?: DiversificationSignatureRecord[];
  clientHistory?: DiversificationHistorySnapshot;
  avoidCameraModes?: VectorCameraMode[];
  avoidArtStyles?: MotionArtStyle[];
  recentVectorSigs?: VectorSceneSignature[];
  promptSpec?: PromptIntegritySpec;
}): DiversificationBlueprint {
  const promptSpec = params.promptSpec;
  const locked = promptSpec?.lockedAxes;
  const request_id = params.requestId || generateMotionRequestId();
  const prompt_hash = computePromptHash(params.prompt);
  const seed = generateHighEntropySceneSeed({
    prompt: params.prompt,
    requestId: request_id,
    nonce: params.nonce,
    uid: params.uid,
    attempt: params.attempt,
  });

  const samePrompt = params.samePromptHistory ?? [];
  const global = params.globalHistory ?? [];
  const client = params.clientHistory;
  const vecSigs = params.recentVectorSigs ?? [];

  // Prioritize same-prompt history first (so repeating the EXACT same prompt strictly rotates every axis),
  // followed by recent global history and client-reported history.
  const avoidStyleModes: MotionStyleModeId[] = Array.from(
    new Set<MotionStyleModeId>([
      ...samePrompt.map((r) => r.applied_style_mode),
      ...(client?.avoidStyleModes ?? []),
      ...global.slice(0, 6).map((r) => r.applied_style_mode),
    ])
  );

  const avoidArtStyles: MotionArtStyle[] = Array.from(
    new Set<MotionArtStyle>([
      ...samePrompt.map((r) => r.art_style),
      ...(params.avoidArtStyles ?? []),
      ...(client?.avoidArtStyles ?? []),
      ...vecSigs.slice(0, 4).map((s) => s.artStyle),
      ...global.slice(0, 4).map((r) => r.art_style),
    ])
  );

  const avoidCameraModes: VectorCameraMode[] = Array.from(
    new Set<VectorCameraMode>([
      ...samePrompt.map((r) => r.camera_mode),
      ...(params.avoidCameraModes ?? []),
      ...(client?.avoidCameraModes ?? []),
      ...vecSigs.slice(0, 7).map((s) => s.cameraMode),
      ...global.slice(0, 7).map((r) => r.camera_mode),
    ])
  );

  const avoidLightings: string[] = Array.from(
    new Set<string>([
      ...samePrompt.map((r) => r.lighting_profile),
      ...(client?.avoidLightings ?? []),
      ...global.slice(0, 8).map((r) => r.lighting_profile),
    ])
  );

  const avoidFramings: string[] = Array.from(
    new Set<string>([
      ...samePrompt.map((r) => r.framing_profile),
      ...(client?.avoidFramings ?? []),
      ...global.slice(0, 8).map((r) => r.framing_profile),
    ])
  );

  const avoidColorGrades: string[] = Array.from(
    new Set<string>([
      ...samePrompt.map((r) => r.color_grade),
      ...(client?.avoidColorGrades ?? []),
      ...global.slice(0, 8).map((r) => r.color_grade),
    ])
  );

  const avoidMotionVectors: MotionVectorId[] = Array.from(
    new Set<MotionVectorId>([
      ...samePrompt.map((r) => r.motion_vector),
      ...(client?.avoidMotionVectors ?? []),
      ...global.slice(0, 7).map((r) => r.motion_vector),
    ])
  );

  const avoidBgAngles: number[] = [
    ...samePrompt.slice(0, 12).map((r) => r.bg_angle_deg),
    ...(client?.avoidBgAngles ?? []).slice(0, 12),
    ...vecSigs.slice(0, 10).map((s) => s.bgAngleDeg),
    ...global.slice(0, 10).map((r) => r.bg_angle_deg),
  ];

  const style_locked = Boolean(params.artStyleLocked || locked?.style);
  let styleProfile: MotionStyleVariationProfile;
  let art_style: MotionArtStyle;

  if (locked?.style && promptSpec?.style.artStyle) {
    art_style = promptSpec.style.artStyle;
    styleProfile = promptSpec.style.styleModeHint
      ? getStyleVariationProfile(promptSpec.style.styleModeHint)
      : MOTION_STYLE_VARIATION_PROFILES.find((p) => p.rendererStyle === art_style) ??
        MOTION_STYLE_VARIATION_PROFILES[0];
  } else if (style_locked && params.requestedArtStyle && ALL_MOTION_ART_STYLES.includes(params.requestedArtStyle)) {
    art_style = params.requestedArtStyle;
    const matchingProfiles = MOTION_STYLE_VARIATION_PROFILES.filter(
      (p) => p.rendererStyle === art_style
    );
    styleProfile =
      matchingProfiles.length > 0
        ? pickNonRepeating(matchingProfiles, avoidStyleModes.map(getStyleVariationProfile), seed, 3)
        : MOTION_STYLE_VARIATION_PROFILES[seed % MOTION_STYLE_VARIATION_PROFILES.length];
  } else {
    // Same-prompt repeat strictly avoids the last used style modes first!
    const exactPromptStyleAvoid = samePrompt.slice(0, MOTION_STYLE_VARIATION_PROFILES.length - 1).map((r) => r.applied_style_mode);
    const preferredPool = MOTION_STYLE_VARIATION_PROFILES.filter(
      (p) => !avoidStyleModes.includes(p.id)
    );
    if (preferredPool.length > 0) {
      styleProfile = preferredPool[seed % preferredPool.length];
    } else {
      const promptFreePool = MOTION_STYLE_VARIATION_PROFILES.filter(
        (p) => !exactPromptStyleAvoid.includes(p.id)
      );
      if (promptFreePool.length > 0) {
        styleProfile = promptFreePool[seed % promptFreePool.length];
      } else {
        const lastUsedId = exactPromptStyleAvoid[0] ?? avoidStyleModes[0];
        const withoutLast = MOTION_STYLE_VARIATION_PROFILES.filter((p) => p.id !== lastUsedId);
        styleProfile = withoutLast[seed % withoutLast.length] ?? MOTION_STYLE_VARIATION_PROFILES[0];
      }
    }
    // Also keep rendererStyle rotating when possible
    if (!avoidArtStyles.includes(styleProfile.rendererStyle)) {
      art_style = styleProfile.rendererStyle;
    } else {
      art_style = pickNonRepeating(ALL_MOTION_ART_STYLES, avoidArtStyles, seed + 17, 5);
    }
  }

  const lighting_profile =
    locked?.lighting && promptSpec?.lighting.length
      ? `prompt-locked lighting: ${promptSpec.lighting.join(', ')}`
      : pickNonRepeating(LIGHTING_VARIATION_PROFILES, avoidLightings, seed + 31, 3);
  const framing_profile =
    locked?.framing && promptSpec?.positions.length
      ? `prompt-locked spatial positioning: ${promptSpec.positions.join(', ')}`
      : pickNonRepeating(FRAMING_VARIATION_PROFILES, avoidFramings, seed + 53, 7);
  const color_grade =
    locked?.color && promptSpec?.colors.length
      ? `prompt-locked color palette: ${promptSpec.colors.join(', ')}`
      : pickNonRepeating(COLOR_GRADE_PROFILES, avoidColorGrades, seed + 79, 5);
  const motionVector = pickNonRepeating(
    MOTION_VECTOR_SPECS,
    avoidMotionVectors.map((id) => MOTION_VECTOR_SPECS.find((m) => m.id === id) ?? MOTION_VECTOR_SPECS[0]),
    seed + 101,
    3
  );

  // Choose camera mode: explicit prompt camera ALWAYS wins!
  let camera_mode: VectorCameraMode;
  if (locked?.camera && promptSpec?.camera.mode) {
    camera_mode = promptSpec.camera.mode;
  } else {
    const preferredFreeCams = motionVector.preferredCameraModes.filter(
      (m) => m !== 'static' && !avoidCameraModes.includes(m)
    );
    camera_mode =
      preferredFreeCams.length > 0
        ? preferredFreeCams[seed % preferredFreeCams.length]
        : pickNonRepeating(RANDOMIZABLE_VECTOR_CAMERA_MODES, avoidCameraModes, seed + 131, 5);
  }

  const lastBgType =
    samePrompt[0]?.bg_type ??
    client?.lastBgType ??
    vecSigs[0]?.bgType ??
    global[0]?.bg_type;
  const bg_type: 'linear' | 'radial' =
    lastBgType === 'linear'
      ? 'radial'
      : lastBgType === 'radial'
        ? 'linear'
        : styleProfile.preferredBgTypes[seed % styleProfile.preferredBgTypes.length];

  const bg_angle_deg = pickDistinctBgAngle(avoidBgAngles, seed + 173, 36);

  const isCamStatic = Boolean(promptSpec?.camera.isStatic);
  const speedKind = promptSpec?.speed.kind ?? 'normal';
  const baseMagX = speedKind === 'slow' ? 14 : speedKind === 'fast' ? 32 : 18 + (seed % 24);
  const baseMagY = speedKind === 'slow' ? 8 : speedKind === 'fast' ? 20 : 10 + ((seed >> 3) % 15);
  const dirX = promptSpec?.camera.directionX ? promptSpec.camera.directionX : motionVector.driftXSign;
  const dirY = promptSpec?.camera.directionY ? promptSpec.camera.directionY : motionVector.driftYSign;

  const camera_drift_x = isCamStatic
    ? 0
    : Math.max(-48, Math.min(48, Math.round(dirX * baseMagX)));
  const camera_drift_y = isCamStatic
    ? 0
    : Math.max(-28, Math.min(28, Math.round(dirY * baseMagY)));
  const zoomSpan = motionVector.zoomMax - motionVector.zoomMin;
  const rawZoom = Number((motionVector.zoomMin + ((seed % 100) / 100) * zoomSpan).toFixed(3));
  const camera_zoom = isCamStatic
    ? 0
    : speedKind === 'slow'
      ? Math.min(rawZoom, 0.022)
      : speedKind === 'fast'
        ? Math.max(rawZoom, 0.056)
        : rawZoom;
  const rollNoise = ((seed % 9) - 4) * 0.45;
  const camera_roll_deg = isCamStatic
    ? 0
    : Number(Math.max(-6, Math.min(6, motionVector.rollBiasDeg + rollNoise)).toFixed(2));

  const quadrants: DiversificationBlueprint['focal_quadrant'][] = [
    'top_left',
    'top_right',
    'center',
    'lower_left',
    'lower_right',
  ];
  let focal_quadrant = quadrants[(seed + (samePrompt.length * 2)) % quadrants.length];
  if (promptSpec?.positions.includes('left')) focal_quadrant = promptSpec.positions.includes('top') ? 'top_left' : 'lower_left';
  else if (promptSpec?.positions.includes('right')) focal_quadrant = promptSpec.positions.includes('top') ? 'top_right' : 'lower_right';
  else if (promptSpec?.positions.includes('center')) focal_quadrant = 'center';

  const horizon_y_ratio = Number((0.42 + ((seed % 34) / 100)).toFixed(2));
  const composition_variant = (seed + samePrompt.length * 3 + global.length) % 12;
  const lastMirror = vecSigs[0]?.mirrorX;
  const mirror_x = locked?.framing
    ? false
    : typeof lastMirror === 'boolean'
      ? !lastMirror
      : seed % 2 === 1;

  return {
    request_id,
    seed,
    prompt_hash,
    style_locked,
    styleProfile,
    applied_style_mode: styleProfile.id,
    applied_style_label: styleProfile.label,
    art_style,
    camera_mode,
    lighting_profile,
    framing_profile,
    color_grade,
    motionVector,
    motion_vector: motionVector.id,
    bg_type,
    bg_angle_deg,
    camera_drift_x,
    camera_drift_y,
    camera_zoom,
    camera_roll_deg,
    flow_direction: promptSpec?.camera.directionX ? (promptSpec.camera.directionX as -1 | 1) : motionVector.flowDirection,
    mirror_x,
    horizon_y_ratio,
    focal_quadrant,
    composition_variant,
    locked_axes: locked,
  };
}

/**
 * Scores similarity (0..100) between a candidate diversification record and a previous record.
 * Higher score means more similar (must be rejected/regenerated when above threshold).
 */
export function scoreDiversificationSimilarity(
  cand: Pick<
    DiversificationSignatureRecord,
    | 'applied_style_mode'
    | 'camera_mode'
    | 'lighting_profile'
    | 'framing_profile'
    | 'color_grade'
    | 'motion_vector'
    | 'bg_type'
    | 'bg_angle_deg'
    | 'element_key'
  >,
  prev: Pick<
    DiversificationSignatureRecord,
    | 'applied_style_mode'
    | 'camera_mode'
    | 'lighting_profile'
    | 'framing_profile'
    | 'color_grade'
    | 'motion_vector'
    | 'bg_type'
    | 'bg_angle_deg'
    | 'element_key'
  >
): number {
  let score = 0;
  if (cand.applied_style_mode === prev.applied_style_mode) score += 22;
  if (cand.camera_mode === prev.camera_mode) score += 18;
  if (cand.lighting_profile === prev.lighting_profile) score += 14;
  if (cand.framing_profile === prev.framing_profile) score += 12;
  if (cand.color_grade === prev.color_grade) score += 12;
  if (cand.motion_vector === prev.motion_vector) score += 10;
  if (cand.bg_type === prev.bg_type) score += 4;

  const angleDist = angleDistanceDeg(cand.bg_angle_deg, prev.bg_angle_deg);
  if (angleDist < 34) {
    score += Math.round((1 - angleDist / 34) * 8);
  }

  if (cand.element_key && prev.element_key && cand.element_key === prev.element_key) {
    score += 12;
  }

  return Math.min(100, Math.max(0, score));
}

export interface AntiSimilarityCheckResult {
  rejected: boolean;
  worstScore: number;
  reasons: string[];
}

export function evaluateAntiSimilarityGate(
  candidate: DiversificationSignatureRecord,
  samePromptHistory: DiversificationSignatureRecord[],
  globalHistory: DiversificationSignatureRecord[],
  opts?: { styleLocked?: boolean; lockedAxes?: Partial<PromptLockedAxes> }
): AntiSimilarityCheckResult {
  let worstScore = 0;
  const reasons: string[] = [];
  const styleIsLocked = Boolean(opts?.styleLocked || opts?.lockedAxes?.style);
  const cameraIsLocked = Boolean(opts?.lockedAxes?.camera);

  for (const prev of samePromptHistory.slice(0, 8)) {
    const score = scoreDiversificationSimilarity(candidate, prev);
    if (score > worstScore) worstScore = score;
    if (!styleIsLocked && candidate.applied_style_mode === prev.applied_style_mode) {
      reasons.push(`same-prompt style collision (${candidate.applied_style_mode})`);
    }
    if (!cameraIsLocked && candidate.camera_mode === prev.camera_mode) {
      reasons.push(`same-prompt camera collision (${candidate.camera_mode})`);
    }
    if (angleDistanceDeg(candidate.bg_angle_deg, prev.bg_angle_deg) < 28) {
      reasons.push(`same-prompt gradient angle too close (${candidate.bg_angle_deg}° vs ${prev.bg_angle_deg}°)`);
    }
    if (!styleIsLocked && !cameraIsLocked && score >= 38) {
      reasons.push(`same-prompt similarity score ${score}/100 >= 38`);
    }
  }

  for (const prev of globalHistory.slice(0, 12)) {
    const score = scoreDiversificationSimilarity(candidate, prev);
    if (score > worstScore) worstScore = score;
    if (!styleIsLocked && !cameraIsLocked && score >= 54) {
      reasons.push(`global similarity score ${score}/100 >= 54`);
    }
  }

  return {
    rejected: reasons.length > 0,
    worstScore,
    reasons: Array.from(new Set(reasons)),
  };
}

/**
 * Generates the prompt-diversification instruction block injected into every LLM generation call.
 */
export function buildDiversificationDirectiveLines(
  bp: DiversificationBlueprint,
  samePromptHistory: DiversificationSignatureRecord[],
  globalHistory: DiversificationSignatureRecord[],
  attempt = 1
): string[] {
  const sameStyles = Array.from(new Set(samePromptHistory.slice(0, 6).map((h) => h.applied_style_mode)));
  const sameCams = Array.from(new Set(samePromptHistory.slice(0, 6).map((h) => h.camera_mode)));
  const sameVectors = Array.from(new Set(samePromptHistory.slice(0, 6).map((h) => h.motion_vector)));
  const sameGrades = Array.from(new Set(samePromptHistory.slice(0, 6).map((h) => h.color_grade)));
  const recentGlobalElements = Array.from(
    new Set(globalHistory.slice(0, 8).map((h) => h.element_key).filter(Boolean))
  );

  return [
    `SECONDARY DIVERSIFICATION DIRECTIVE (request_id=${bp.request_id}, seed=${bp.seed}, attempt=${attempt}; NEVER override explicit user prompt locks):`,
    `- STYLE VARIATION MODE${bp.style_locked ? ' [USER-LOCKED]' : ''}: "${bp.applied_style_mode}" (${bp.applied_style_label}) — ${bp.styleProfile.directionHint}`,
    `- RENDERER artStyle${bp.locked_axes?.style || bp.style_locked ? ' [USER-LOCKED]' : ''}: "${bp.art_style}"`,
    `- CAMERA MODE${bp.locked_axes?.camera ? ' [USER-LOCKED]' : ''}: "${bp.camera_mode}" | MOTION VECTOR${bp.locked_axes?.motionDirection ? ' [USER-LOCKED]' : ''}: "${bp.motion_vector}" (${bp.motionVector.label})`,
    `- LIGHTING PROFILE${bp.locked_axes?.lighting ? ' [USER-LOCKED]' : ''}: ${bp.lighting_profile}`,
    `- SUBJECT FRAMING & COMPOSITION${bp.locked_axes?.framing ? ' [USER-LOCKED — DO NOT MIRROR]' : ''}: ${bp.framing_profile} (focal quadrant: ${bp.focal_quadrant}, horizon ratio: ${bp.horizon_y_ratio}, variant #${bp.composition_variant})`,
    `- COLOR GRADE TREATMENT${bp.locked_axes?.color ? ' [USER-LOCKED]' : ''}: ${bp.color_grade}`,
    `- BACKGROUND GRADIENT: bgType="${bp.bg_type}", bgAngleDeg=${bp.bg_angle_deg}`,
    `- CAMERA KINEMATICS${bp.locked_axes?.camera || bp.locked_axes?.speed ? ' [USER-LOCKED]' : ''}: cameraDriftX=${bp.camera_drift_x}, cameraDriftY=${bp.camera_drift_y}, cameraZoom=${bp.camera_zoom}, cameraRollDeg=${bp.camera_roll_deg}`,
    ...(sameStyles.length > 0 && !bp.style_locked
      ? [`- SAME-PROMPT DIVERGENCE (CRITICAL): This exact prompt was previously rendered in [${sameStyles.join(', ')}]. You MUST deliver a radically different visual treatment matching "${bp.applied_style_label}" while keeping 100% of prompt subjects & details intact!`]
      : []),
    ...(sameCams.length > 0 && !bp.locked_axes?.camera
      ? [`- BANNED FOR THIS PROMPT: cameras=[${sameCams.join(', ')}]`]
      : []),
    ...(sameVectors.length > 0 && !bp.locked_axes?.motionDirection
      ? [`- BANNED MOTION VECTORS FOR THIS PROMPT: [${sameVectors.join(', ')}]`]
      : []),
    ...(sameGrades.length > 0 && !bp.locked_axes?.color
      ? [`- BANNED COLOR GRADES FOR THIS PROMPT: ${sameGrades.slice(0, 3).join(' | ')}`]
      : []),
    ...(recentGlobalElements.length > 0
      ? [`- GLOBAL ANTI-TEMPLATE RULE: NEVER reuse any prior unrequested filler template combination verbatim: ${recentGlobalElements.slice(0, 5).join(' || ')}`]
      : []),
    ...(attempt >= 2
      ? [`- RETRY ESCALATION (attempt #${attempt}): Prior draft failed strict prompt fidelity or diversity checks. Fix EVERY listed mismatch first, keeping 100% of prompt details exact!`]
      : []),
  ];
}

function createDeterministicRng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483647) || 1337;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Last-resort strictly request-unique procedural VectorScene synthesizer.
 * Zero static coordinates, zero hardcoded sun+cloud+mountain+pine template.
 * Driven 100% by blueprint seed, prompt intent, applied_style_mode, framing, lighting, and motion vector.
 */
export function buildUniqueProceduralVectorScene(params: {
  prompt: string;
  blueprint: DiversificationBlueprint;
  palette: string[];
}): MotionVectorScene {
  const { prompt, blueprint: bp } = params;
  const rng = createDeterministicRng(bp.seed ^ fnv1a32(bp.request_id));
  const p = prompt.toLowerCase();
  const rawPal = params.palette.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c));
  const pal =
    rawPal.length >= 4
      ? rawPal
      : [rawPal[0] || '#0f172a', rawPal[1] || '#1e3a5f', rawPal[2] || '#38bdf8', rawPal[3] || '#f59e0b'];

  const cDeep = pal[0];
  const cMid = pal[1];
  const cKey = pal[2];
  const cAccent = pal[3];

  const isSpace = /space|galaxy|cosmos|nebula|star|planet|sci-?fi|cyber|quantum|dna|helix|ai|neural/.test(p);
  const isUrban = /city|street|urban|cyberpunk|neon|rain|building|tower|road|car|traffic|night/.test(p);
  const isWater = /ocean|sea|water|lake|river|beach|harbor|boat|wave|underwater|coral|aqua/.test(p);
  const isAbstract = /abstract|silk|wave|ribbon|luxury|glass|gold|minimal|gradient|saas|corporate|finance|tech|bg|background/.test(p);
  const isNature = /mountain|valley|forest|pine|tree|sunset|sunrise|desert|dune|nature|landscape|hill|meadow/.test(p);

  type Family = 'kinetic_waves' | 'architectural_grid' | 'cosmic_orbit' | 'stylized_urban' | 'editorial_nature' | 'waterfront_horizon';
  let family: Family;
  if (isSpace) family = 'cosmic_orbit';
  else if (isUrban) family = 'stylized_urban';
  else if (isWater) family = 'waterfront_horizon';
  else if (isNature) family = 'editorial_nature';
  else if (isAbstract) family = bp.composition_variant % 2 === 0 ? 'kinetic_waves' : 'architectural_grid';
  else {
    const allFamilies: Family[] = [
      'kinetic_waves',
      'architectural_grid',
      'cosmic_orbit',
      'stylized_urban',
      'editorial_nature',
      'waterfront_horizon',
    ];
    family = allFamilies[bp.composition_variant % allFamilies.length];
  }

  // Style mode further shifts the structural visual treatment for the EXACT same prompt!
  if (bp.applied_style_mode === 'architectural_visualization' && !isSpace) {
    family = bp.composition_variant % 2 === 0 ? 'architectural_grid' : family;
  } else if (bp.applied_style_mode === 'neo_noir' && !isNature) {
    family = bp.composition_variant % 2 === 0 ? 'stylized_urban' : 'cosmic_orbit';
  } else if (bp.applied_style_mode === 'editorial_luxury_glass') {
    family = bp.composition_variant % 2 === 0 ? 'kinetic_waves' : 'architectural_grid';
  }

  const focalX =
    bp.focal_quadrant === 'top_left' || bp.focal_quadrant === 'lower_left'
      ? Math.round(320 + rng() * 380)
      : bp.focal_quadrant === 'top_right' || bp.focal_quadrant === 'lower_right'
        ? Math.round(1180 + rng() * 440)
        : Math.round(760 + rng() * 400);
  const focalY =
    bp.focal_quadrant === 'top_left' || bp.focal_quadrant === 'top_right'
      ? Math.round(200 + rng() * 200)
      : bp.focal_quadrant === 'lower_left' || bp.focal_quadrant === 'lower_right'
        ? Math.round(520 + rng() * 240)
        : Math.round(340 + rng() * 260);
  const horizonY = Math.round(1080 * bp.horizon_y_ratio);
  const dir = bp.flow_direction;
  const elements: MotionVectorElement[] = [];

  if (family === 'kinetic_waves') {
    const waveCount = 4 + Math.floor(rng() * 3);
    if (rng() > 0.35) {
      elements.push({
        type: 'grid',
        layer: 'Backdrop Geometry',
        y: Math.round(horizonY * (0.75 + rng() * 0.45)),
        stroke: cAccent,
        opacity: 0.14 + rng() * 0.12,
        count: 10 + Math.floor(rng() * 10),
        speed: 1 + Math.floor(rng() * 2),
      });
    }
    for (let i = 0; i < waveCount; i++) {
      elements.push({
        type: 'waveRibbon',
        layer: i < waveCount / 2 ? 'Midground Silk' : 'Hero Ribbons',
        y: Math.round(140 + ((i + 0.5) / waveCount) * 820 + (rng() - 0.5) * 90),
        h: Math.round(140 + rng() * 260),
        amp: Math.round(45 + rng() * 105),
        freq: Number((0.9 + rng() * 2.1).toFixed(2)),
        fill: i % 2 === 0 ? cMid : cKey,
        gradTo: i % 2 === 0 ? cKey : cAccent,
        accentColor: cAccent,
        opacity: Number((0.32 + rng() * 0.36).toFixed(2)),
        blendMode: i % 2 === 0 ? 'screen' : 'source-over',
        speed: 1 + (i % 3),
        direction: i % 2 === 0 ? dir : (dir * -1 as -1 | 1),
        seed: Math.floor(rng() * 99999),
      });
    }
    elements.push({
      type: 'ringOrbit',
      layer: 'Hero Ribbons',
      cx: focalX,
      cy: focalY,
      rx: Math.round(180 + rng() * 240),
      ry: Math.round(90 + rng() * 140),
      count: 2 + Math.floor(rng() * 4),
      stroke: cAccent,
      accentColor: cKey,
      rotateDeg: Math.round(rng() * 180),
      speed: 1 + Math.floor(rng() * 2),
    });
    elements.push({
      type: 'bokeh',
      layer: 'Atmosphere FX',
      count: 14 + Math.floor(rng() * 16),
      colors: [cKey, cAccent, '#ffffff'],
      size: Math.round(28 + rng() * 46),
      opacity: 0.36 + rng() * 0.25,
      blendMode: 'screen',
      seed: Math.floor(rng() * 99999),
    });
  } else if (family === 'architectural_grid') {
    elements.push({
      type: 'grid',
      layer: 'Structural Plane',
      y: horizonY,
      stroke: cKey,
      count: 12 + Math.floor(rng() * 12),
      opacity: 0.32 + rng() * 0.22,
      speed: 1 + Math.floor(rng() * 2),
    });
    const cardCount = 3 + Math.floor(rng() * 4);
    for (let i = 0; i < cardCount; i++) {
      const w = Math.round(220 + rng() * 260);
      const h = Math.round(140 + rng() * 200);
      const x = Math.round(120 + (i / Math.max(1, cardCount - 1)) * (1560 - w) + (rng() - 0.5) * 140);
      const y = Math.round(160 + rng() * 540);
      elements.push({
        type: 'card',
        layer: 'Floating Planes',
        x,
        y,
        w,
        h,
        rx: Math.round(12 + rng() * 26),
        fill: i % 2 === 0 ? cMid : cDeep,
        stroke: i % 2 === 0 ? cKey : cAccent,
        strokeWidth: 2,
        accentColor: cAccent,
        cols: 3 + Math.floor(rng() * 4),
        opacity: Number((0.46 + rng() * 0.34).toFixed(2)),
        anim: {
          kind: i % 2 === 0 ? 'float' : 'parallax',
          ampX: Math.round(dir * (10 + rng() * 20)),
          ampY: Math.round(8 + rng() * 18),
          cycles: 1 + (i % 2),
        },
      });
    }
    elements.push({
      type: 'rays',
      layer: 'Architectural Light',
      cx: focalX,
      cy: Math.round(rng() * 260),
      r: Math.round(680 + rng() * 540),
      count: 4 + Math.floor(rng() * 5),
      spreadDeg: Math.round(50 + rng() * 75),
      angleDeg: Math.round(35 + rng() * 110),
      fill: cAccent,
      opacity: 0.24 + rng() * 0.16,
      blendMode: 'screen',
    });
    elements.push({
      type: 'particles',
      layer: 'Foreground FX',
      count: 24 + Math.floor(rng() * 28),
      shape: rng() > 0.5 ? 'diamond' : 'dot',
      colors: [cKey, cAccent],
      size: Math.round(4 + rng() * 8),
      speed: 1 + Math.floor(rng() * 2),
      opacity: 0.65,
      seed: Math.floor(rng() * 99999),
    });
  } else if (family === 'cosmic_orbit') {
    elements.push({
      type: 'stars',
      layer: 'Deep Cosmos',
      count: 90 + Math.floor(rng() * 90),
      h: 1080,
      fill: '#ffffff',
      opacity: 0.82,
      seed: Math.floor(rng() * 99999),
    });
    elements.push({
      type: 'aurora',
      layer: 'Nebula Drift',
      y: Math.round(140 + rng() * 440),
      h: Math.round(280 + rng() * 260),
      count: 3 + Math.floor(rng() * 3),
      fill: cMid,
      gradTo: cKey,
      accentColor: cAccent,
      opacity: 0.42 + rng() * 0.24,
      blendMode: 'screen',
      seed: Math.floor(rng() * 99999),
    });
    elements.push(
      rng() > 0.45
        ? {
            type: 'ringOrbit',
            layer: 'Hero System',
            cx: focalX,
            cy: focalY,
            rx: Math.round(220 + rng() * 280),
            ry: Math.round(110 + rng() * 140),
            count: 3 + Math.floor(rng() * 4),
            stroke: cKey,
            accentColor: cAccent,
            rotateDeg: Math.round(-45 + rng() * 90),
            speed: 1 + Math.floor(rng() * 2),
          }
        : {
            type: 'helix',
            layer: 'Hero System',
            cx: focalX,
            cy: 540,
            w: Math.round(240 + rng() * 280),
            amp: Math.round(90 + rng() * 90),
            count: 16 + Math.floor(rng() * 10),
            fill: cKey,
            accentColor: cAccent,
            speed: 1 + Math.floor(rng() * 2),
          }
    );
    elements.push({
      type: 'particles',
      layer: 'Foreground FX',
      count: 36 + Math.floor(rng() * 32),
      shape: 'spark',
      colors: [cKey, cAccent, '#f8fafc'],
      size: Math.round(5 + rng() * 9),
      speed: 1 + Math.floor(rng() * 2),
      opacity: 0.78,
      seed: Math.floor(rng() * 99999),
    });
  } else if (family === 'stylized_urban') {
    const roadTop = Math.round(Math.max(580, horizonY + 80));
    elements.push({
      type: 'cityRow',
      layer: 'Skyline Backdrop',
      x: 0,
      y: Math.round(roadTop - 360 - rng() * 160),
      w: 1920,
      h: Math.round(380 + rng() * 160),
      count: 8 + Math.floor(rng() * 9),
      fill: cDeep,
      gradTo: cMid,
      sideColor: cKey,
      accentColor: cAccent,
      litRatio: Number((0.28 + rng() * 0.42).toFixed(2)),
      seed: Math.floor(rng() * 99999),
    });
    elements.push({
      type: 'wetRoad',
      layer: 'Reflective Street',
      x: 0,
      y: roadTop,
      w: 1920,
      h: 1080 - roadTop,
      fill: cDeep,
      gradTo: cMid,
      sideColor: cKey,
      colors: [cKey, cAccent, cMid],
      speed: 1 + Math.floor(rng() * 2),
      direction: dir,
      seed: Math.floor(rng() * 99999),
    });
    const signCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < signCount; i++) {
      elements.push({
        type: 'neonSign',
        layer: 'Neon Accents',
        x: Math.round(140 + (i / signCount) * 1500 + rng() * 120),
        y: Math.round(roadTop - 220 - rng() * 200),
        w: Math.round(60 + rng() * 110),
        h: Math.round(110 + rng() * 140),
        rx: 10,
        stroke: i % 2 === 0 ? cAccent : cKey,
        accentColor: cAccent,
        glow: 0.9,
      });
    }
    elements.push({
      type: 'vehicle',
      layer: 'Kinetic Traffic',
      cx: Math.round(240 + rng() * 1200),
      y: Math.round(roadTop + 40 + rng() * 90),
      w: Math.round(160 + rng() * 70),
      h: Math.round(52 + rng() * 22),
      fill: cMid,
      accentColor: '#fef9c3',
      glowColor: cAccent,
      direction: dir,
      speed: 1 + Math.floor(rng() * 2),
    });
    if (/rain|storm|monsoon|wet/.test(p) || bp.applied_style_mode === 'neo_noir') {
      elements.push({
        type: 'rain',
        layer: 'Weather FX',
        count: 90 + Math.floor(rng() * 70),
        fill: '#e2e8f0',
        angleDeg: Math.round(dir * (10 + rng() * 14)),
        size: Math.round(36 + rng() * 36),
        speed: 2 + Math.floor(rng() * 2),
        opacity: 0.34 + rng() * 0.16,
        seed: Math.floor(rng() * 99999),
      });
    }
    elements.push({
      type: 'bokeh',
      layer: 'Foreground FX',
      count: 14 + Math.floor(rng() * 14),
      colors: [cKey, cAccent],
      size: Math.round(24 + rng() * 44),
      opacity: 0.35 + rng() * 0.25,
      blendMode: 'screen',
      seed: Math.floor(rng() * 99999),
    });
  } else if (family === 'waterfront_horizon') {
    elements.push({
      type: rng() > 0.45 ? 'sun' : 'moon',
      layer: 'Sky Focal',
      cx: focalX,
      cy: Math.round(Math.min(horizonY - 90, 180 + rng() * 240)),
      r: Math.round(70 + rng() * 85),
      fill: cAccent,
      gradTo: cKey,
      glow: 0.8,
      glowColor: cAccent,
    });
    elements.push({
      type: 'cloud',
      layer: 'Sky Atmosphere',
      cx: Math.round(260 + rng() * 1400),
      cy: Math.round(140 + rng() * 220),
      rx: Math.round(130 + rng() * 140),
      ry: Math.round(36 + rng() * 34),
      fill: cKey,
      opacity: 0.42 + rng() * 0.28,
      anim: { kind: 'drift', ampX: Math.round(dir * (22 + rng() * 24)), cycles: 1 },
    });
    elements.push({
      type: 'water',
      layer: 'Ocean Plane',
      x: 0,
      y: horizonY,
      w: 1920,
      h: 1080 - horizonY,
      fill: cDeep,
      gradTo: cMid,
      accentColor: cAccent,
      sunX: focalX,
      rippleCount: 16 + Math.floor(rng() * 14),
      seed: Math.floor(rng() * 99999),
    });
    elements.push({
      type: 'boat',
      layer: 'Hero Subject',
      cx: Math.round(focalX + (rng() > 0.5 ? 240 : -240) * (0.4 + rng() * 0.6)),
      cy: Math.round(horizonY + 45 + rng() * 110),
      rx: Math.round(70 + rng() * 48),
      ry: Math.round(24 + rng() * 18),
      fill: cDeep,
      accentColor: cAccent,
      anim: { kind: 'sway', ampX: Math.round(dir * 16), ampDeg: 2.5, cycles: 1 },
    });
    elements.push({
      type: 'particles',
      layer: 'Sea Mist FX',
      count: 24 + Math.floor(rng() * 26),
      shape: 'dust',
      colors: [cKey, cAccent],
      size: Math.round(5 + rng() * 8),
      opacity: 0.48,
      seed: Math.floor(rng() * 99999),
    });
  } else {
    // editorial_nature — randomized horizon, peaks, fog, silhouette, and lighting angle (never fixed coordinates)
    elements.push({
      type: 'rays',
      layer: 'Atmospheric Sky',
      cx: focalX,
      cy: Math.round(120 + rng() * 260),
      r: Math.round(640 + rng() * 420),
      count: 5 + Math.floor(rng() * 5),
      spreadDeg: Math.round(45 + rng() * 75),
      angleDeg: Math.round(25 + rng() * 130),
      fill: cAccent,
      opacity: 0.25 + rng() * 0.2,
      blendMode: 'screen',
    });
    elements.push({
      type: 'mountainRange',
      layer: 'Distant Ridges',
      x: 0,
      y: Math.round(horizonY - 120 - rng() * 100),
      w: 1920,
      h: Math.round(260 + rng() * 200),
      count: 4 + Math.floor(rng() * 6),
      fill: cMid,
      sideColor: cDeep,
      accentColor: cKey,
      seed: Math.floor(rng() * 99999),
    });
    elements.push({
      type: 'fogBand',
      layer: 'Valley Mist',
      x: 0,
      y: Math.round(horizonY + 20 + rng() * 120),
      w: 1920,
      h: Math.round(80 + rng() * 110),
      fill: cKey,
      opacity: 0.2 + rng() * 0.18,
      anim: { kind: 'drift', ampX: Math.round(dir * (18 + rng() * 28)), cycles: 1 },
    });
    elements.push({
      type: 'pineRow',
      layer: 'Foreground Silhouettes',
      x: 0,
      y: Math.round(horizonY + 60 + rng() * 120),
      w: 1920,
      h: Math.round(180 + rng() * 140),
      count: 10 + Math.floor(rng() * 12),
      fill: cDeep,
      sideColor: cMid,
      treeStyle: rng() > 0.45 ? 'pine' : 'round',
      seed: Math.floor(rng() * 99999),
    });
    elements.push({
      type: 'particles',
      layer: 'Ambient Pollen FX',
      count: 26 + Math.floor(rng() * 32),
      shape: rng() > 0.5 ? 'petal' : 'firefly',
      colors: [cAccent, cKey],
      size: Math.round(5 + rng() * 9),
      opacity: 0.62,
      seed: Math.floor(rng() * 99999),
    });
  }

  // Always add one extra distinct atmospheric kinetic layer for richness
  if (elements.length < 6) {
    elements.push({
      type: 'particles',
      layer: 'Kinetic Dust FX',
      count: 30 + Math.floor(rng() * 24),
      shape: 'dot',
      colors: [cKey, cAccent],
      size: Math.round(4 + rng() * 7),
      speed: 1 + Math.floor(rng() * 2),
      opacity: 0.52,
      seed: Math.floor(rng() * 99999),
    });
  }

  const orderedLayers = Array.from(new Set(elements.map((e) => e.layer || 'Scene Layer')));
  const synthesized = sanitizeVectorScene({
    artStyle: bp.art_style,
    bgType: bp.bg_type,
    bgAngleDeg: bp.bg_angle_deg,
    bgColors: [cDeep, cMid, cKey],
    cameraMode: bp.camera_mode,
    cameraRollDeg: bp.camera_roll_deg,
    cameraDriftX: bp.camera_drift_x,
    cameraDriftY: bp.camera_drift_y,
    cameraZoom: bp.camera_zoom,
    mirrorX: bp.mirror_x,
    layers: orderedLayers,
    elements,
  });

  if (synthesized) return synthesized;
  return {
    artStyle: bp.art_style,
    bgType: bp.bg_type,
    bgAngleDeg: bp.bg_angle_deg,
    bgColors: [cDeep, cMid, cKey],
    cameraMode: bp.camera_mode,
    cameraRollDeg: bp.camera_roll_deg,
    cameraDriftX: bp.camera_drift_x,
    cameraDriftY: bp.camera_drift_y,
    cameraZoom: bp.camera_zoom,
    mirrorX: bp.mirror_x,
    layers: orderedLayers,
    elements,
  };
}
