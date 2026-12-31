import type {
  MotionVectorElement,
  MotionVectorScene,
  VectorSceneSignature,
} from './vectorSceneRenderer.ts';
import { getVectorSceneLayers } from './vectorSceneRenderer.ts';

const EXPLICIT_COLOR_RE =
  /\b(black|white|dark|night|gold|golden|red|crimson|ruby|scarlet|blue|navy|sapphire|cobalt|green|emerald|jade|mint|olive|pink|rose|magenta|blush|purple|violet|lavender|indigo|orange|tangerine|peach|coral|yellow|amber|lemon|saffron|cyan|teal|turquoise|aqua|silver|platinum|grey|gray|brown|bronze|copper|beige|cream|ivory|maroon|burgundy|neon|pastel|monochrome|noir)\b|(কালো|সাদা|লাল|নীল|সবুজ|হলুদ|গোলাপি|গোলাপী|বেগুনি|কমলা|সোনালী|সোনালি|রূপালী|রুপালি|বাদামী|তামাটে|উজ্জ্বল)/i;

const SEMANTIC_MOOD_BIOME_RE =
  /\b(sunset|sunrise|golden hour|dawn|dusk|twilight|midnight|daylight|sunny|moonlight|sakura|cherry blossom|autumn|fall leaves|winter|snow|snowy|frost|ice|glacial|ocean|underwater|deep sea|marine|coral|forest|rainforest|jungle|botanical|meadow|desert|dune|sahara|space|galaxy|cosmos|nebula|milky way|aurora|northern lights|polar|cyberpunk|synthwave|vaporwave|retrowave|rain|rainy|storm|monsoon|fire|flame|lava|volcano|ember|tropical|luxury|champagne|wedding|medical|hospital|ramadan|eid|halloween|christmas)\b|(সূর্যাস্ত|সূর্যোদয়|সকাল|ভোর|সন্ধ্যা|গোধূলি|রাত|জ্যোৎস্না|বৃষ্টি|বর্ষা|তুষার|শীত|সমুদ্র|সাগর|জঙ্গল|বন|মহাকাশ|নক্ষত্র|মরুভূমি|বসন্ত|শরৎ|আগুন|ঈদ|রমজান)/i;

const KINETIC_ELEMENT_TYPES = new Set<MotionVectorElement['type']>([
  'rain',
  'snow',
  'aurora',
  'water',
  'wetRoad',
  'waveRibbon',
  'particles',
  'lanterns',
  'helix',
  'ringOrbit',
  'umbrellaPerson',
  'vehicle',
  'rays',
  'steam',
  'smoke',
  'lightning',
  'bokeh',
  'bird',
  'boat',
]);

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function rgbLuminance(rgb: [number, number, number]): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function describeHueFamily(hex: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 'custom';
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.08) {
    if (l < 0.2) return 'obsidian';
    if (l > 0.82) return 'ivory/silver';
    return 'slate';
  }
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 22 || h >= 342) return 'crimson/red';
  if (h < 48) return 'amber/orange';
  if (h < 72) return 'gold/yellow';
  if (h < 155) return 'emerald/green';
  if (h < 195) return 'cyan/teal';
  if (h < 252) return 'cobalt/blue';
  if (h < 296) return 'violet/purple';
  return 'rose/magenta';
}

/**
 * Returns true whenever the prompt specifies colors, time-of-day lighting,
 * weather, or an iconic biome/mood whose palette MUST be respected rather than overwritten.
 */
export function promptHasSemanticColorOrMood(prompt: string): boolean {
  const clean = prompt.trim();
  if (!clean) return false;
  return EXPLICIT_COLOR_RE.test(clean) || SEMANTIC_MOOD_BIOME_RE.test(clean);
}

export interface VectorSceneAuditResult {
  ok: boolean;
  score: number;
  issues: string[];
}

/**
 * Deterministic pre-delivery Adobe Stock & prompt-fidelity gate for generated MotionVectorScene.
 */
export function validateVectorSceneQualityAndFidelity(
  vs: MotionVectorScene | undefined | null,
  prompt: string,
  mode: 'text' | 'image',
  visualMatch: 'exact' | 'remix'
): VectorSceneAuditResult {
  if (mode === 'image' && visualMatch === 'exact') {
    return { ok: true, score: 100, issues: [] };
  }
  if (!vs || !Array.isArray(vs.elements) || vs.elements.length === 0) {
    return {
      ok: false,
      score: 0,
      issues: ['vectorScene is missing elements'],
    };
  }

  const issues: string[] = [];
  let score = 100;
  const count = vs.elements.length;

  // 1. Composition depth & element richness
  if (count < 6) {
    issues.push(`Too sparse (${count} elements); Adobe Stock scenes require layered elements`);
    score -= 28;
  } else if (count < 9) {
    score -= 8;
  }

  const resolvedLayers = getVectorSceneLayers(vs);
  if (resolvedLayers.length < 2) {
    issues.push(`Insufficient depth separation (${resolvedLayers.length} layers; need >= 2 named layers)`);
    score -= 16;
  }

  // 2. Kinetic motion check (no dead still frames)
  const kineticCount = vs.elements.filter(
    (el) => (el.anim && el.anim.kind !== 'none') || KINETIC_ELEMENT_TYPES.has(el.type)
  ).length;
  if (kineticCount < 2) {
    issues.push(`Insufficient animated motion (${kineticCount} kinetic layers; need >= 2 animated layers)`);
    score -= 20;
  }

  // 3. Background tonal contrast / richness check (prevent muddy flat slabs)
  const validBgRgbs = vs.bgColors.map(parseHexRgb).filter((x): x is [number, number, number] => Boolean(x));
  if (validBgRgbs.length < 2) {
    issues.push('bgColors requires at least 2 distinct #RRGGBB colors');
    score -= 14;
  } else {
    const lums = validBgRgbs.map(rgbLuminance);
    const lumSpan = Math.max(...lums) - Math.min(...lums);
    let maxChannelDelta = 0;
    for (let i = 0; i < validBgRgbs.length; i++) {
      for (let j = i + 1; j < validBgRgbs.length; j++) {
        const d =
          Math.abs(validBgRgbs[i][0] - validBgRgbs[j][0]) +
          Math.abs(validBgRgbs[i][1] - validBgRgbs[j][1]) +
          Math.abs(validBgRgbs[i][2] - validBgRgbs[j][2]);
        if (d > maxChannelDelta) maxChannelDelta = d;
      }
    }
    if (lumSpan < 0.035 && maxChannelDelta < 0.14) {
      issues.push('bgColors lack tonal contrast or gradient richness (flat/muddy backdrop)');
      score -= 14;
    }
  }

  // 4. Semantic prompt-fidelity audit (catch wrong subjects / missing hero cues)
  const p = prompt.trim().toLowerCase();
  if (p.length >= 3) {
    const typeCounts = new Map<MotionVectorElement['type'], number>();
    for (const el of vs.elements) {
      typeCounts.set(el.type, (typeCounts.get(el.type) || 0) + 1);
    }
    const hasAny = (...types: MotionVectorElement['type'][]) =>
      types.some((t) => (typeCounts.get(t) || 0) > 0);

    if (/\b(rain|rainy|drizzle|monsoon|rainstorm)\b|বৃষ্টি/.test(p)) {
      if (!hasAny('rain', 'wetRoad', 'lightning', 'steam')) {
        issues.push('Prompt requests rain/storm weather, but scene is missing rain/wetRoad streaks');
        score -= 22;
      }
    }

    if (/\b(snow|snowy|snowfall|blizzard|winter storm)\b|তুষার/.test(p)) {
      if (!hasAny('snow', 'particles', 'fogBand', 'pineRow', 'mountainRange')) {
        issues.push('Prompt requests snow/winter atmosphere, but snow/winter elements are missing');
        score -= 18;
      }
    }

    const asksSpace = /\b(space|galaxy|cosmos|nebula|milky way|deep space|starfield|astral)\b|মহাকাশ/.test(p);
    const asksTreesOrTraffic = /\b(tree|forest|city|building|street|car|road|boat|jetty|harbor)\b/.test(p);
    if (asksSpace && !asksTreesOrTraffic) {
      if (hasAny('tree', 'pineRow', 'umbrellaPerson', 'vehicle', 'wetRoad', 'jetty', 'cityRow', 'building')) {
        issues.push('Off-prompt terrestrial objects (trees/buildings/roads) injected into outer-space scene');
        score -= 26;
      }
      if (!hasAny('stars', 'aurora', 'ringOrbit', 'particles', 'moon', 'bokeh', 'circle', 'ellipse')) {
        issues.push('Space/galaxy prompt is missing cosmic elements (stars/nebula/orbit/particles)');
        score -= 18;
      }
    }

    const asksUnderwater = /\b(underwater|submerged|deep sea|coral reef|ocean floor|submarine)\b/.test(p);
    if (asksUnderwater && !asksTreesOrTraffic) {
      if (hasAny('cityRow', 'building', 'vehicle', 'wetRoad', 'umbrellaPerson', 'rain')) {
        issues.push('Off-prompt dry-land/urban elements injected into underwater scene');
        score -= 26;
      }
      if (!hasAny('water', 'particles', 'waveRibbon', 'rays', 'bokeh')) {
        issues.push('Underwater prompt needs aquatic rays/bubbles/waveRibbons');
        score -= 18;
      }
    }

    if (/\b(aurora|northern lights|polar lights)\b/.test(p) && !hasAny('aurora', 'waveRibbon')) {
      issues.push('Aurora prompt is missing aurora light curtains');
      score -= 20;
    }

    if (/\b(mountain|mountains|valley|mountain range|alps|himalaya)\b|পাহাড়|পর্বত/.test(p)) {
      if (!hasAny('mountain', 'mountainRange', 'pineRow')) {
        issues.push('Mountain/valley prompt is missing mountain/mountainRange geometry');
        score -= 20;
      }
    }

    if (/\b(dna|helix|biotech|genome)\b/.test(p) && !hasAny('helix', 'ringOrbit', 'particles')) {
      issues.push('DNA/biotech prompt is missing helix/molecular geometry');
      score -= 20;
    }

    if (/\b(lantern|lanterns|ramadan|eid|eid mubarak)\b|ফানুস|ঈদ|রমজান/.test(p)) {
      if (!hasAny('lanterns', 'moon', 'stars', 'bokeh', 'particles')) {
        issues.push('Lantern/festive prompt is missing lanterns/moon/glow elements');
        score -= 18;
      }
    }
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  return {
    ok: issues.length === 0 && clampedScore >= 70,
    score: clampedScore,
    issues,
  };
}

/**
 * Summarizes recent scenes into concise anti-echo descriptors for the LLM director.
 */
export function summarizeRecentSceneBlueprints(sigs: VectorSceneSignature[]): string[] {
  return sigs.slice(0, 6).map((sig, idx) => {
    const families = Array.from(new Set(sig.bgColors.map(describeHueFamily))).slice(0, 2).join('+');
    const elems = sig.elementKey.split(',').filter(Boolean).slice(0, 6).join(',');
    return `#${idx + 1}: style=${sig.artStyle}, cam=${sig.cameraMode}, bg=${sig.bgType}@${sig.bgAngleDeg}deg (${families || 'mixed'}), elements=[${elems}]`;
  });
}
