import type {
  MotionArtStyle,
  MotionVectorElement,
  MotionVectorScene,
  VectorCameraMode,
} from './vectorSceneRenderer.ts';

export type PromptSpeedKind = 'static' | 'slow' | 'normal' | 'fast';

export interface PromptQuantitySpec {
  count: number;
  item: string;
  mappedTypes: MotionVectorElement['type'][];
  raw: string;
}

export interface PromptCameraDirective {
  mode: VectorCameraMode | null;
  isStatic: boolean;
  directionX: -1 | 0 | 1;
  directionY: -1 | 0 | 1;
  rawMatch: string | null;
}

export interface PromptStyleDirective {
  artStyle: MotionArtStyle | null;
  styleModeHint:
    | 'cinematic_live_action'
    | '3d_stylized'
    | 'vector_motion_graphic'
    | 'neo_noir'
    | 'documentary_handheld'
    | 'architectural_visualization'
    | 'editorial_luxury_glass'
    | 'kinetic_retro_synth'
    | null;
  rawMatch: string | null;
}

export interface PromptLockedAxes {
  camera: boolean;
  style: boolean;
  lighting: boolean;
  color: boolean;
  framing: boolean;
  speed: boolean;
  motionDirection: boolean;
}

export interface PromptIntegritySpec {
  rawPrompt: string;
  charCount: number;
  subjects: string[];
  requiredElementGroups: Array<{
    cue: string;
    acceptedTypes: MotionVectorElement['type'][];
  }>;
  quantities: PromptQuantitySpec[];
  colors: string[];
  clothing: string[];
  positions: Array<'left' | 'right' | 'center' | 'top' | 'bottom' | 'foreground' | 'background'>;
  actions: string[];
  settings: string[];
  lighting: string[];
  style: PromptStyleDirective;
  camera: PromptCameraDirective;
  speed: {
    kind: PromptSpeedKind;
    rawMatch: string | null;
  };
  forbiddenElements: MotionVectorElement['type'][];
  forbidRandomText: boolean;
  lockedAxes: PromptLockedAxes;
}

export interface PromptIntegrityAuditResult {
  ok: boolean;
  score: number;
  issues: string[];
  checkedElements: string[];
}

export interface PromptIntegritySummary {
  intact: boolean;
  char_count: number;
  locked_axes: string[];
  extracted_subjects: string[];
  extracted_quantities: string[];
  extracted_camera: string | null;
  extracted_speed: PromptSpeedKind;
  extracted_style: string | null;
  extracted_lighting: string[];
  extracted_colors: string[];
  extracted_actions: string[];
  extracted_positions: string[];
  fidelity_score: number;
  fidelity_issues: string[];
}

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  single: 1,
  solo: 1,
  lone: 1,
  two: 2,
  pair: 2,
  couple: 2,
  double: 2,
  three: 3,
  trio: 3,
  triple: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  একটি: 1,
  একটা: 1,
  দুইটি: 2,
  দুটি: 2,
  দুটো: 2,
  তিনটি: 3,
  তিনটে: 3,
  চারটি: 4,
  পাঁচটি: 5,
  ছয়টি: 6,
};

const QUANTITY_ITEM_MAP: Array<{
  pattern: string;
  label: string;
  types: MotionVectorElement['type'][];
}> = [
  { pattern: 'lanterns?|ফানুস', label: 'lantern', types: ['lanterns'] },
  { pattern: 'boats?|ships?|yachts?|নৌকা|জাহাজ', label: 'boat', types: ['boat'] },
  { pattern: 'cars?|vehicles?|trucks?|buses?|taxis?|গাড়ি|গাড়ি', label: 'vehicle', types: ['vehicle'] },
  { pattern: 'people|persons?|men|man|women|woman|walkers?|figures?|মানুষ|লোক|ব্যক্তি', label: 'person', types: ['umbrellaPerson'] },
  { pattern: 'birds?|seagulls?|পাখি', label: 'bird', types: ['bird'] },
  { pattern: 'trees?|pines?|palms?|গাছ', label: 'tree', types: ['tree', 'pineRow'] },
  { pattern: 'clouds?|মেঘ', label: 'cloud', types: ['cloud'] },
  { pattern: 'moons?|চাঁদ', label: 'moon', types: ['moon'] },
  { pattern: 'suns?|সূর্য', label: 'sun', types: ['sun'] },
  { pattern: 'mountains?|peaks?|পাহাড়|পাহাড়|পর্বত', label: 'mountain', types: ['mountain', 'mountainRange'] },
  { pattern: 'buildings?|towers?|skyscrapers?|ভবন|বিল্ডিং', label: 'building', types: ['building', 'cityRow'] },
  { pattern: 'neon signs?|signs?', label: 'neonSign', types: ['neonSign'] },
  { pattern: 'cards?|panels?', label: 'card', types: ['card'] },
  { pattern: 'rings?|orbits?', label: 'ringOrbit', types: ['ringOrbit'] },
];

const SUBJECT_RULES: Array<{
  cue: string;
  re: RegExp;
  acceptedTypes: MotionVectorElement['type'][];
}> = [
  { cue: 'rain', re: /\b(rain|rainy|rainfall|drizzle|monsoon|rainstorm)\b|বৃষ্টি|বর্ষা/i, acceptedTypes: ['rain', 'wetRoad', 'lightning'] },
  { cue: 'snow', re: /\b(snow|snowy|snowfall|blizzard|snowflakes?)\b|তুষার/i, acceptedTypes: ['snow'] },
  { cue: 'aurora', re: /\b(aurora|northern lights?|polar lights?)\b/i, acceptedTypes: ['aurora', 'waveRibbon'] },
  { cue: 'sun', re: /\b(sun|sunrise|sunset|golden sun|solar disc|sunbeam)\b|সূর্য|সূর্যোদয়|সূর্যাস্ত/i, acceptedTypes: ['sun', 'rays'] },
  { cue: 'moon', re: /\b(moon|crescent|full moon|moonlight)\b|চাঁদ|জ্যোৎস্না/i, acceptedTypes: ['moon'] },
  { cue: 'stars', re: /\b(stars?|starry|starfield|milky way|constellation)\b|তারা|নক্ষত্র/i, acceptedTypes: ['stars', 'particles'] },
  { cue: 'clouds', re: /\b(clouds?|cloudy|overcast sky)\b|মেঘ/i, acceptedTypes: ['cloud'] },
  { cue: 'lightning', re: /\b(lightning|thunder|bolt)\b|বজ্রপাত|বিদ্যুৎ/i, acceptedTypes: ['lightning'] },
  { cue: 'ocean/water', re: /\b(ocean|sea|water|lake|river|pond|waves?|waterfront|underwater)\b|সমুদ্র|সাগর|নদী|পানি|জল/i, acceptedTypes: ['water', 'waveRibbon'] },
  { cue: 'boat', re: /\b(boat|boats|ship|yacht|sailboat|canoe)\b|নৌকা|জাহাজ/i, acceptedTypes: ['boat'] },
  { cue: 'mountain', re: /\b(mountain|mountains|mountain range|peaks?|alps|himalaya|valley)\b|পাহাড়|পাহাড়|পর্বত/i, acceptedTypes: ['mountain', 'mountainRange'] },
  { cue: 'forest/trees', re: /\b(forest|woods|trees?|pine|pines|palm tree|jungle)\b|বন|জঙ্গল|গাছ/i, acceptedTypes: ['tree', 'pineRow'] },
  { cue: 'city/buildings', re: /\b(city|cityscape|skyline|buildings?|skyscraper|towers?|urban|metropolis)\b|শহর|ভবন|বিল্ডিং/i, acceptedTypes: ['cityRow', 'building'] },
  { cue: 'wet road/street', re: /\b(wet road|rainy street|street|road|highway|alley|pavement|asphalt)\b|রাস্তা|সড়ক|সড়ক/i, acceptedTypes: ['wetRoad', 'cityRow'] },
  { cue: 'neon sign', re: /\b(neon signs?|neon board|glowing sign|shop sign)\b/i, acceptedTypes: ['neonSign'] },
  { cue: 'person/umbrella', re: /\b(umbrella|person|people|walker|pedestrian|man|woman|silhouette walking)\b|ছাতা|মানুষ|লোক/i, acceptedTypes: ['umbrellaPerson'] },
  { cue: 'car/vehicle', re: /\b(car|cars|vehicle|traffic|sedan|taxi|bus|truck|headlights?)\b|গাড়ি|গাড়ি|যানবাহন/i, acceptedTypes: ['vehicle'] },
  { cue: 'bird', re: /\b(bird|birds|seagull|flock|flying birds?)\b|পাখি/i, acceptedTypes: ['bird'] },
  { cue: 'lantern', re: /\b(lantern|lanterns|fanous|sky lantern|glowing lanterns?)\b|ফানুস|লণ্ঠন/i, acceptedTypes: ['lanterns'] },
  { cue: 'dna/helix', re: /\b(dna|helix|double helix|genome|strand)\b/i, acceptedTypes: ['helix'] },
  { cue: 'ring/orbit', re: /\b(orbit|orbital rings?|rings?|halo|saturn ring|portal ring)\b/i, acceptedTypes: ['ringOrbit'] },
  { cue: 'fog/mist/smoke', re: /\b(fog|foggy|mist|misty|haze|smoke|steam)\b|কুয়াশা|কুয়াশা|ধোঁয়া|ধোঁয়া/i, acceptedTypes: ['fogBand', 'smoke', 'steam'] },
  { cue: 'grid/ui', re: /\b(grid|wireframe|cyber grid|perspective grid|dashboard|cards?|glass card|ui)\b/i, acceptedTypes: ['grid', 'card'] },
  { cue: 'silk/wave ribbon', re: /\b(silk|ribbon|ribbons|satin|liquid wave|abstract wave|flow wave)\b/i, acceptedTypes: ['waveRibbon'] },
  { cue: 'bokeh', re: /\b(bokeh|lens orbs?|blurred lights?)\b/i, acceptedTypes: ['bokeh'] },
  { cue: 'jetty/pier', re: /\b(jetty|pier|dock|boardwalk|bridge)\b|জেটি|ঘাট/i, acceptedTypes: ['jetty'] },
];

const COLOR_CUE_RE =
  /\b(black|white|dark|obsidian|charcoal|red|crimson|ruby|scarlet|maroon|burgundy|blue|navy|sapphire|cobalt|sky blue|ice blue|green|emerald|jade|mint|olive|lime|forest green|pink|rose|magenta|blush|fuchsia|purple|violet|lavender|indigo|plum|orange|tangerine|peach|coral|rust|yellow|amber|gold|golden|lemon|saffron|cyan|teal|turquoise|aqua|silver|platinum|grey|gray|slate|brown|bronze|copper|beige|cream|ivory|champagne|neon|pastel|monochrome|noir|sepia|warm tones?|cool tones?)\b|(কালো|সাদা|লাল|নীল|সবুজ|হলুদ|গোলাপি|গোলাপী|বেগুনি|কমলা|সোনালী|সোনালি|রূপালী|রুপালি|বাদামী|তামাটে|সোনালি|আকাশি)/gi;

const CLOTHING_RE =
  /\b(?:wearing\s+)?(?:a\s+|an\s+|red|blue|black|white|green|yellow|pink|purple|orange|gold|silver|dark|light|long|short|leather|silk|wool|denim|traditional|formal|casual)?\s*(coat|jacket|dress|suit|shirt|t-shirt|hoodie|sweater|scarf|hat|cap|helmet|boots?|shoes?|saree|sari|panjabi|kurta|gown|robe|cloak|cape|umbrella|backpack|glasses|sunglasses|uniform|armor)\b|(কোট|জ্যাকেট|শাড়ি|শাড়ি|পাঞ্জাবি|পোশাক|জামা|টুপি|ছাতা)/gi;

const ACTION_RE =
  /\b(walking|running|floating|falling|rising|flying|drifting|sailing|cruising|driving|moving left|moving right|moving up|moving down|spinning|rotating|orbiting|swirling|pulsing|breathing|glowing|shimmering|flickering|flowing|streaming|pouring|crashing|rippling|swaying|bouncing|blooming|exploding|ascending|descending|zooming|sweeping|gliding|hovering)\b|(হাঁটছে|দৌড়াচ্ছে|ভাসছে|পড়ছে|উড়ছে|ঘুরছে|বইছে|জ্বলছে)/gi;

const SETTING_RE =
  /\b(outer space|deep space|space|galaxy|cosmos|nebula|underwater|deep sea|ocean floor|coral reef|city street|rainy street|downtown|urban night|alley|forest|rainforest|jungle|meadow|mountain|alpine|valley|desert|dunes|beach|coast|harbor|lake|river|indoor|studio|gallery|atrium|office|room|rooftop|sky|clouds|twilight|midnight|night|dawn|dusk|sunset|sunrise|daylight|sunny|overcast|winter|autumn|spring|summer|rainy|stormy)\b|(মহাকাশ|সমুদ্র|শহর|রাস্তা|বন|পাহাড়|পাহাড়|মরুভূমি|সৈকত|সকাল|সন্ধ্যা|রাত|বৃষ্টি|শীত|বসন্ত|শরৎ)/gi;

const LIGHTING_RE =
  /\b(golden hour|sunset light|sunrise light|dawn light|dusk light|moonlight|daylight|sunlit|bright daylight|backlit|backlight|rim light|rim lighting|key light|soft light|soft diffused|hard light|harsh shadow|chiaroscuro|dramatic shadow|spotlight|volumetric light|light shafts?|god rays?|lens flare|anamorphic flare|neon glow|neon light|ambient glow|candlelight|studio lighting|high contrast|low key|high key|overcast light|warm lighting|cool lighting|bioluminescent|duotone lighting)\b|(সোনালি আলো|জ্যোৎস্না|নীল আলো|উজ্জ্বল আলো|মৃদু আলো|নাটকীয় আলো|নিয়ন আলো)/gi;

function extractMatches(text: string, re: RegExp): string[] {
  const clone = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = clone.exec(text)) !== null) {
    const token = (m[0] || '').trim().toLowerCase();
    if (token && !out.includes(token)) out.push(token);
  }
  return out;
}

function parseCameraDirective(text: string): PromptCameraDirective {
  const p = text.toLowerCase();

  // Static tripod / fixed camera has highest priority
  const staticMatch =
    /\b(static tripod|locked[- ]?off(?: camera| shot)?|static camera|fixed camera|tripod shot|no camera movement|stationary camera|completely still camera|camera stays still|static shot)\b|স্থির ক্যামেরা|ট্রাইপড/.exec(
      p
    );
  if (staticMatch) {
    return {
      mode: 'static',
      isStatic: true,
      directionX: 0,
      directionY: 0,
      rawMatch: staticMatch[0],
    };
  }

  const panLeft = /\b(pan(?:ning)?\s+(?:slowly\s+|fast\s+)?left|track(?:ing)?\s+left|slide\s+left|move\s+left|camera\s+(?:moves?|pans?|drifts?)\s+left)\b|বাম\s*(?:দিকে)?\s*প্যান/.exec(p);
  if (panLeft) {
    return { mode: 'pan_horizontal', isStatic: false, directionX: -1, directionY: 0, rawMatch: panLeft[0] };
  }
  const panRight = /\b(pan(?:ning)?\s+(?:slowly\s+|fast\s+)?right|track(?:ing)?\s+right|slide\s+right|move\s+right|camera\s+(?:moves?|pans?|drifts?)\s+right)\b|ডান\s*(?:দিকে)?\s*প্যান/.exec(p);
  if (panRight) {
    return { mode: 'pan_horizontal', isStatic: false, directionX: 1, directionY: 0, rawMatch: panRight[0] };
  }
  const panHoriz = /\b(horizontal pan|side[- ]?to[- ]?side pan|tracking shot|lateral slide)\b/.exec(p);
  if (panHoriz) {
    return { mode: 'pan_horizontal', isStatic: false, directionX: 1, directionY: 0, rawMatch: panHoriz[0] };
  }

  const zoomIn = /\b(zoom(?:ing)?\s+in|dolly\s+in|push[- ]?in|move\s+closer|slow push|forward push|approach)\b|জুম\s*ইন/.exec(p);
  if (zoomIn) {
    return { mode: 'dolly_in', isStatic: false, directionX: 0, directionY: 0, rawMatch: zoomIn[0] };
  }

  const zoomOut = /\b(zoom(?:ing)?\s+out|dolly\s+out|pull[- ]?back|pull[- ]?out|reveal back|retreat)\b|জুম\s*আউট/.exec(p);
  if (zoomOut) {
    return { mode: 'dolly_out', isStatic: false, directionX: 0, directionY: 0, rawMatch: zoomOut[0] };
  }

  const orbit = /\b(drone orbit|camera orbit|orbit(?:ing|al)?|circle around|360\s*orbit|arc shot|revolve around)\b|অরবিট/.exec(p);
  if (orbit) {
    return { mode: 'orbit', isStatic: false, directionX: 0, directionY: 0, rawMatch: orbit[0] };
  }

  const craneUp = /\b(crane\s+up|tilt\s+up|pedestal\s+up|rise\s+up|aerial lift|boom up)\b/.exec(p);
  if (craneUp) {
    return { mode: 'crane_vertical', isStatic: false, directionX: 0, directionY: -1, rawMatch: craneUp[0] };
  }
  const craneDown = /\b(crane\s+down|tilt\s+down|pedestal\s+down|descend|boom down)\b/.exec(p);
  if (craneDown) {
    return { mode: 'crane_vertical', isStatic: false, directionX: 0, directionY: 1, rawMatch: craneDown[0] };
  }
  const crane = /\b(crane shot|vertical pan|tilt shot)\b/.exec(p);
  if (crane) {
    return { mode: 'crane_vertical', isStatic: false, directionX: 0, directionY: -1, rawMatch: crane[0] };
  }

  const dutch = /\b(dutch angle|dutch tilt|tilted horizon|canted angle|roll drift)\b/.exec(p);
  if (dutch) {
    return { mode: 'dutch_drift', isStatic: false, directionX: 0, directionY: 0, rawMatch: dutch[0] };
  }

  const diag = /\b(diagonal glide|diagonal pan|diagonal camera|sweeping diagonal)\b/.exec(p);
  if (diag) {
    return { mode: 'diagonal_glide', isStatic: false, directionX: 1, directionY: -1, rawMatch: diag[0] };
  }

  const fig8 = /\b(figure[- ]?eight|figure[- ]?8|handheld sway|handheld drift|documentary handheld)\b/.exec(p);
  if (fig8) {
    return { mode: 'figure_eight', isStatic: false, directionX: 0, directionY: 0, rawMatch: fig8[0] };
  }

  return { mode: null, isStatic: false, directionX: 0, directionY: 0, rawMatch: null };
}

function parseSpeedDirective(text: string, isCameraStatic: boolean): { kind: PromptSpeedKind; rawMatch: string | null } {
  const p = text.toLowerCase();
  if (isCameraStatic) {
    const m = /\b(static|still|frozen|locked[- ]?off)\b/.exec(p);
    return { kind: 'static', rawMatch: m?.[0] ?? 'static' };
  }
  const slow = /\b(ultra[- ]?slow|very slow|slowly|slow motion|slow-mo|slow|gentle|calm|serene|subtle|peaceful|leisurely)\b|ধীরে|ধীর/.exec(p);
  if (slow) return { kind: 'slow', rawMatch: slow[0] };
  const fast = /\b(very fast|high[- ]?speed|fast|rapid|quick|energetic|dynamic|frantic|intense|brisk|speedy|hyper)\b|দ্রুত/.exec(p);
  if (fast) return { kind: 'fast', rawMatch: fast[0] };
  return { kind: 'normal', rawMatch: null };
}

function parseStyleDirective(text: string): PromptStyleDirective {
  const p = text.toLowerCase();
  const checks: Array<{
    re: RegExp;
    artStyle: MotionArtStyle;
    styleModeHint: PromptStyleDirective['styleModeHint'];
  }> = [
    { re: /\b(neo[- ]?noir|noir style|noir film)\b/i, artStyle: 'line_art', styleModeHint: 'neo_noir' },
    { re: /\b(line[- ]?art|wireframe illustration|ink outline|minimalist line)\b/i, artStyle: 'line_art', styleModeHint: 'neo_noir' },
    { re: /\b(architectural visualization|archviz|blueprint style|architectural render)\b/i, artStyle: 'ui_mesh', styleModeHint: 'architectural_visualization' },
    { re: /\b(glassmorphism|frosted glass|ui mesh|saas interface|dashboard style)\b/i, artStyle: 'ui_mesh', styleModeHint: 'editorial_luxury_glass' },
    { re: /\b(documentary handheld|documentary style|observational film)\b/i, artStyle: 'abstract', styleModeHint: 'documentary_handheld' },
    { re: /\b(synthwave|retrowave|vaporwave|retro synth|80s neon)\b/i, artStyle: 'abstract', styleModeHint: 'kinetic_retro_synth' },
    { re: /\b(3d stylized|stylized 3d|3d render|3d animation|isometric 3d|cgi 3d|3d clay)\b/i, artStyle: '3d_render', styleModeHint: '3d_stylized' },
    { re: /\b(cinematic live[- ]?action|live[- ]?action|photorealistic|cinema film|feature film)\b/i, artStyle: '3d_render', styleModeHint: 'cinematic_live_action' },
    { re: /\b(2d vector|vector art|flat editorial|flat vector|motion graphic|motion graphics|vector illustration)\b/i, artStyle: '2d_vector', styleModeHint: 'vector_motion_graphic' },
    { re: /\b(abstract art|pure abstract|abstract motion)\b/i, artStyle: 'abstract', styleModeHint: null },
  ];
  for (const c of checks) {
    const m = c.re.exec(p);
    if (m) {
      return {
        artStyle: c.artStyle,
        styleModeHint: c.styleModeHint,
        rawMatch: m[0],
      };
    }
  }
  return { artStyle: null, styleModeHint: null, rawMatch: null };
}

function parseQuantities(text: string): PromptQuantitySpec[] {
  const p = text.toLowerCase();
  const out: PromptQuantitySpec[] = [];
  const seen = new Set<string>();
  const numTokenPattern = `(\\d{1,2}|${Object.keys(WORD_NUMBERS).join('|')})`;

  for (const entry of QUANTITY_ITEM_MAP) {
    // Allow up to 2 short descriptor words in any script (e.g., "two red lanterns", "তিনটি লাল ফানুস")
    const re = new RegExp(
      `(?:^|[\\s,;.])${numTokenPattern}\\s+(?:[^\\s,;.'!]+\\s+){0,2}(?:${entry.pattern})(?:$|[\\s,;.'!])`,
      'giu'
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(p)) !== null) {
      const rawNum = (m[1] || '').toLowerCase();
      // Skip bare "a"/"an" articles unless explicit "single"/"one"/"pair"/digits
      if (rawNum === 'a' || rawNum === 'an') continue;
      const count = /^\d+$/.test(rawNum) ? parseInt(rawNum, 10) : WORD_NUMBERS[rawNum];
      if (!Number.isFinite(count) || count <= 0 || count > 99) continue;
      const key = `${entry.label}:${count}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        count,
        item: entry.label,
        mappedTypes: entry.types,
        raw: m[0].replace(/^[\s,;.'!]+|[\s,;.'!]+$/g, ''),
      });
    }
  }
  return out;
}

function parsePositions(text: string): PromptIntegritySpec['positions'] {
  const p = text.toLowerCase();
  const out: PromptIntegritySpec['positions'] = [];
  if (/\b(on the left|left side|left quadrant|facing left|standing left|at left)\b|বাম\s*পাশে|বামে/.test(p)) out.push('left');
  if (/\b(on the right|right side|right quadrant|facing right|standing right|at right)\b|ডান\s*পাশে|ডানে/.test(p)) out.push('right');
  if (/\b(in the center|centered|middle of frame|at center|center frame)\b|মাঝখানে|কেন্দ্রে/.test(p)) out.push('center');
  if (/\b(top of frame|upper sky|upper third|at the top)\b|উপরে/.test(p)) out.push('top');
  if (/\b(bottom of frame|lower third|at the bottom)\b|নিচে/.test(p)) out.push('bottom');
  if (/\b(in the foreground|foreground)\b|সামনে/.test(p)) out.push('foreground');
  if (/\b(in the background|far background|distant horizon|in the distance)\b|পিছনে|পেছনে/.test(p)) out.push('background');
  return out;
}

/**
 * Extracts structured Key Elements & Integrity Locks from the user's EXACT prompt
 * without rewriting, summarizing, or truncating a single character.
 */
export function extractPromptIntegritySpec(rawPrompt: string): PromptIntegritySpec {
  const cleanPrompt = String(rawPrompt ?? '').trim();
  const pLower = cleanPrompt.toLowerCase();

  // Strip explicit negation clauses before extracting required subjects so "no people" / "no rain"
  // never get mistakenly parsed as requested subjects!
  const positiveText = cleanPrompt
    .replace(/\b(?:no|without|zero|exclude|excluding|avoid)\s+(?:people|humans?|persons?|man|woman|rain|snow|clouds?|trees?|forest|city|buildings?|cars?|vehicles?|boats?|birds?|fog|smoke|steam|text|words?|letters?)\b/gi, ' ');

  const requiredElementGroups = SUBJECT_RULES.filter((r) => r.re.test(positiveText)).map((r) => ({
    cue: r.cue,
    acceptedTypes: r.acceptedTypes,
  }));
  const subjects = requiredElementGroups.map((g) => g.cue);
  const quantities = parseQuantities(positiveText);
  const colors = extractMatches(cleanPrompt, COLOR_CUE_RE);
  const clothing = extractMatches(cleanPrompt, CLOTHING_RE);
  const positions = parsePositions(cleanPrompt);
  const actions = extractMatches(cleanPrompt, ACTION_RE);
  const settings = extractMatches(cleanPrompt, SETTING_RE);
  const lighting = extractMatches(cleanPrompt, LIGHTING_RE);
  const style = parseStyleDirective(cleanPrompt);
  const camera = parseCameraDirective(cleanPrompt);
  const speed = parseSpeedDirective(cleanPrompt, camera.isStatic);

  // Derive strict forbidden unrequested objects based on scene environment,
  // then carve out any element explicitly requested by the user (unless explicitly negated).
  const forbiddenSet = new Set<MotionVectorElement['type']>();
  const asksSpace = /\b(space|galaxy|cosmos|nebula|milky way|deep space|starfield|astral|planet)\b|মহাকাশ/.test(pLower);
  if (asksSpace) {
    ['tree', 'pineRow', 'umbrellaPerson', 'vehicle', 'wetRoad', 'jetty', 'cityRow', 'building', 'boat', 'rain'].forEach((t) =>
      forbiddenSet.add(t as MotionVectorElement['type'])
    );
  }
  const asksUnderwater = /\b(underwater|submerged|deep sea|coral reef|ocean floor|submarine)\b/.test(pLower);
  if (asksUnderwater) {
    ['cityRow', 'building', 'vehicle', 'wetRoad', 'umbrellaPerson', 'rain', 'pineRow', 'tree'].forEach((t) =>
      forbiddenSet.add(t as MotionVectorElement['type'])
    );
  }
  const asksDesert = /\b(desert|sahara|sand dune|sand dunes)\b|মরুভূমি/.test(pLower);
  if (asksDesert) {
    ['cityRow', 'building', 'pineRow', 'snow', 'rain', 'wetRoad', 'boat', 'jetty'].forEach((t) =>
      forbiddenSet.add(t as MotionVectorElement['type'])
    );
  }
  const asksNoPeople = /\b(no people|empty|without people|deserted|no humans?|uninhabited|nobody)\b/.test(pLower);
  const asksNoRain = /\b(no rain|dry|clear sky|sunny|without rain)\b/.test(pLower);
  const explicitlyNegated = new Set<MotionVectorElement['type']>();
  if (asksNoPeople) {
    forbiddenSet.add('umbrellaPerson');
    explicitlyNegated.add('umbrellaPerson');
  }
  if (asksNoRain) {
    forbiddenSet.add('rain');
    forbiddenSet.add('wetRoad');
    explicitlyNegated.add('rain');
    explicitlyNegated.add('wetRoad');
  }
  // Never forbid any element explicitly requested by the user's positive subjects or quantities
  // unless an explicit negation ("no people", "no rain") forbids it.
  for (const req of requiredElementGroups) {
    for (const t of req.acceptedTypes) {
      if (!explicitlyNegated.has(t)) forbiddenSet.delete(t);
    }
  }
  for (const q of quantities) {
    for (const t of q.mappedTypes) {
      if (!explicitlyNegated.has(t)) forbiddenSet.delete(t);
    }
  }

  const forbidRandomText = !/\b(text|words?|letters?|signage|typography|logo|banner text)\b/.test(pLower);

  const lockedAxes: PromptLockedAxes = {
    camera: camera.mode !== null,
    style: style.artStyle !== null,
    lighting: lighting.length > 0,
    color: colors.length > 0,
    framing: positions.length > 0,
    speed: speed.kind !== 'normal',
    motionDirection:
      camera.directionX !== 0 ||
      camera.directionY !== 0 ||
      /\b(moving left|moving right|going left|going right|toward left|toward right|left to right|right to left|upward|downward)\b/.test(
        pLower
      ),
  };

  return {
    rawPrompt: cleanPrompt,
    charCount: cleanPrompt.length,
    subjects,
    requiredElementGroups,
    quantities,
    colors,
    clothing,
    positions,
    actions,
    settings,
    lighting,
    style,
    camera,
    speed,
    forbiddenElements: Array.from(forbiddenSet),
    forbidRandomText,
    lockedAxes,
  };
}

/**
 * Verifies the exact prompt string being transmitted has NOT been truncated or rewritten.
 */
export function verifyPromptIntegrity(
  originalPrompt: string,
  transmittedPrompt: string
): { intact: boolean; reason: string | null } {
  const orig = String(originalPrompt ?? '').trim();
  const tx = String(transmittedPrompt ?? '').trim();
  if (orig === tx) {
    return { intact: true, reason: null };
  }
  if (tx.length < orig.length) {
    return {
      intact: false,
      reason: `Prompt was truncated (${orig.length} -> ${tx.length} chars)`,
    };
  }
  return {
    intact: false,
    reason: 'Prompt text was modified before transmission',
  };
}

/**
 * Generates highest-weight PRIMARY DIRECTIVE instructions forcing 100% strict adherence
 * to every Key Element extracted from the user prompt.
 */
export function buildStrictPromptAdherenceLines(spec: PromptIntegritySpec): string[] {
  if (!spec.rawPrompt) return [];
  const lines: string[] = [
    '=== PRIMARY DIRECTIVE — 100% STRICT PROMPT ADHERENCE (HIGHEST WEIGHT, NON-NEGOTIABLE) ===',
    `VERBATIM USER PROMPT (DO NOT rewrite, omit, soften, or reinterpret a single detail): """${spec.rawPrompt}"""`,
    'ZERO HALLUCINATION & EXACT SUBJECT FIDELITY RULES:',
    '- Illustrate EVERY explicit subject, exact quantity, exact color, clothing/appearance, spatial position, environment, and action stated in the prompt.',
    '- NEVER add unrequested objects, extra people, stray buildings, unrequested trees, random text, or mismatched backgrounds.',
  ];

  if (spec.subjects.length > 0) {
    lines.push(`- REQUIRED SUBJECTS (ALL MUST appear clearly): ${spec.subjects.join(', ')}`);
  }
  if (spec.quantities.length > 0) {
    lines.push(
      `- EXACT QUANTITIES (respect exact counts — do NOT add extras or omit any): ${spec.quantities
        .map((q) => `${q.count}× ${q.item} ("${q.raw}")`)
        .join(' | ')}`
    );
  }
  if (spec.colors.length > 0) {
    lines.push(
      `- LOCKED COLORS (use accurate #RRGGBB hex tones matching these EXACT colors): ${spec.colors.join(', ')}`
    );
  }
  if (spec.clothing.length > 0) {
    lines.push(`- CLOTHING / APPEARANCE DETAILS (preserve verbatim): ${spec.clothing.join(', ')}`);
  }
  if (spec.positions.length > 0) {
    lines.push(
      `- LOCKED SPATIAL POSITIONING (do NOT mirror/flip horizontally!): ${spec.positions.join(', ')}`
    );
  }
  if (spec.actions.length > 0) {
    lines.push(`- REQUIRED ACTIONS / SUBJECT MOTION: ${spec.actions.join(', ')}`);
  }
  if (spec.settings.length > 0) {
    lines.push(`- REQUIRED SETTING / ENVIRONMENT: ${spec.settings.join(', ')}`);
  }
  if (spec.lighting.length > 0) {
    lines.push(`- LOCKED LIGHTING (must override random lighting defaults): ${spec.lighting.join(', ')}`);
  }
  if (spec.style.rawMatch && spec.style.artStyle) {
    lines.push(
      `- LOCKED VISUAL STYLE (explicitly requested by user): "${spec.style.rawMatch}" -> artStyle="${spec.style.artStyle}"`
    );
  }
  if (spec.camera.mode) {
    if (spec.camera.isStatic) {
      lines.push(
        `- LOCKED CAMERA (STATIC TRIPOD): "${spec.camera.rawMatch}" -> MUST set cameraMode="static", cameraDriftX=0, cameraDriftY=0, cameraZoom=0, cameraRollDeg=0.`
      );
    } else {
      const dirHint =
        spec.camera.directionX < 0
          ? ', cameraDriftX MUST be negative (pan left)'
          : spec.camera.directionX > 0
            ? ', cameraDriftX MUST be positive (pan right)'
            : spec.camera.directionY < 0
              ? ', cameraDriftY MUST be negative (tilt/crane up)'
              : spec.camera.directionY > 0
                ? ', cameraDriftY MUST be positive (tilt/crane down)'
                : '';
      lines.push(
        `- LOCKED CAMERA MOVEMENT (explicitly requested by user): "${spec.camera.rawMatch}" -> MUST set cameraMode="${spec.camera.mode}"${dirHint}.`
      );
    }
  }
  if (spec.speed.kind !== 'normal') {
    lines.push(
      `- LOCKED MOTION SPEED: "${spec.speed.rawMatch || spec.speed.kind}" -> pacing MUST match "${spec.speed.kind}" (${
        spec.speed.kind === 'slow'
          ? 'low drift/zoom, gentle anim cycles: 1'
          : spec.speed.kind === 'fast'
            ? 'energetic drift/zoom, higher anim cycles: 2..4'
            : 'locked still camera'
      }).`
    );
  }
  if (spec.forbiddenElements.length > 0) {
    lines.push(
      `- STRICTLY FORBIDDEN UNREQUESTED ELEMENTS (must be ZERO instances): ${spec.forbiddenElements.join(', ')}`
    );
  }
  if (spec.forbidRandomText) {
    lines.push('- ZERO random text, captions, watermarks, or letters inside the artwork.');
  }
  lines.push('=== END PRIMARY DIRECTIVE ===');
  return lines;
}

/**
 * Audits a generated MotionVectorScene strictly against the extracted PromptIntegritySpec.
 */
export function auditVectorSceneAgainstPromptSpec(
  vs: MotionVectorScene | null | undefined,
  spec: PromptIntegritySpec
): PromptIntegrityAuditResult {
  if (!spec.rawPrompt) {
    return { ok: true, score: 100, issues: [], checkedElements: [] };
  }
  if (!vs || !Array.isArray(vs.elements) || vs.elements.length === 0) {
    return {
      ok: false,
      score: 0,
      issues: ['Generated vectorScene is missing or empty'],
      checkedElements: [],
    };
  }

  const issues: string[] = [];
  const checkedElements: string[] = [];
  let score = 100;

  const counts = new Map<MotionVectorElement['type'], number>();
  for (const el of vs.elements) {
    counts.set(el.type, (counts.get(el.type) || 0) + 1);
  }

  // 1. Check forbidden hallucinated elements
  for (const forbidden of spec.forbiddenElements) {
    const found = counts.get(forbidden) || 0;
    if (found > 0) {
      issues.push(`Forbidden off-prompt element "${forbidden}" appeared (${found}×)`);
      score -= 24;
    }
  }

  // 2. Check required explicit subject elements
  for (const req of spec.requiredElementGroups) {
    const matched = req.acceptedTypes.some((t) => (counts.get(t) || 0) > 0);
    if (matched) {
      checkedElements.push(req.cue);
    } else {
      issues.push(`Missing requested subject "${req.cue}" (expected one of: ${req.acceptedTypes.join('/')})`);
      score -= 18;
    }
  }

  // 3. Check exact numeric quantities for countable standalone elements
  for (const q of spec.quantities) {
    const totalMatching = q.mappedTypes.reduce((sum, t) => sum + (counts.get(t) || 0), 0);
    // Container/procedural row types (e.g. lanterns, pineRow, cityRow, mountainRange) store count inside el.count
    const containerItemCount = vs.elements
      .filter((el) => q.mappedTypes.includes(el.type))
      .reduce((sum, el) => {
        if (
          el.type === 'lanterns' ||
          el.type === 'pineRow' ||
          el.type === 'cityRow' ||
          el.type === 'mountainRange'
        ) {
          return sum + Math.max(1, el.count ?? 1);
        }
        return sum + 1;
      }, 0);

    if (totalMatching === 0) {
      issues.push(`Missing requested quantity "${q.raw}" (0 ${q.item} found)`);
      score -= 20;
    } else if (
      q.count <= 6 &&
      !['lantern', 'tree', 'building', 'mountain'].includes(q.item) &&
      containerItemCount > q.count + 1
    ) {
      issues.push(
        `Quantity mismatch for "${q.raw}": prompt asked for ${q.count} ${q.item}, scene has ${containerItemCount}`
      );
      score -= 14;
    } else {
      checkedElements.push(`${q.count}× ${q.item}`);
    }
  }

  // 4. Check explicit camera mode
  if (spec.camera.mode) {
    if (spec.camera.isStatic) {
      if (vs.cameraMode !== 'static' || Math.abs(vs.cameraDriftX) > 0.5 || Math.abs(vs.cameraDriftY) > 0.5 || vs.cameraZoom > 0.002) {
        issues.push(
          `Camera mismatch: prompt requested static tripod ("${spec.camera.rawMatch}"), got mode=${vs.cameraMode}, drift=(${vs.cameraDriftX},${vs.cameraDriftY}), zoom=${vs.cameraZoom}`
        );
        score -= 20;
      } else {
        checkedElements.push('camera:static');
      }
    } else if (vs.cameraMode !== spec.camera.mode) {
      issues.push(
        `Camera mismatch: prompt requested "${spec.camera.rawMatch}" (${spec.camera.mode}), got "${vs.cameraMode}"`
      );
      score -= 16;
    } else {
      checkedElements.push(`camera:${spec.camera.mode}`);
    }
  }

  // 5. Check explicit style
  if (spec.style.artStyle && vs.artStyle !== spec.style.artStyle) {
    issues.push(
      `Style mismatch: prompt requested "${spec.style.rawMatch}" (${spec.style.artStyle}), got "${vs.artStyle}"`
    );
    score -= 14;
  } else if (spec.style.artStyle) {
    checkedElements.push(`style:${spec.style.artStyle}`);
  }

  // 6. Check horizontal mirror lock when spatial positioning is specified
  if (spec.lockedAxes.framing && vs.mirrorX) {
    issues.push('Composition was mirrored (mirrorX=true) despite explicit left/right prompt positioning');
    score -= 16;
  }

  const finalScore = Math.max(0, Math.min(100, score));
  return {
    ok: issues.length === 0 && finalScore >= 75,
    score: finalScore,
    issues,
    checkedElements: Array.from(new Set(checkedElements)),
  };
}

/**
 * Enforces explicit camera mode, direction, speed, style, and horizontal orientation
 * onto a MotionVectorScene so neither randomizers nor LLM drift can override user intent.
 */
export function enforcePromptLocksOnVectorScene(
  vs: MotionVectorScene,
  spec: PromptIntegritySpec
): MotionVectorScene {
  let next: MotionVectorScene = { ...vs };

  if (spec.style.artStyle) {
    next.artStyle = spec.style.artStyle;
  }

  if (spec.lockedAxes.framing) {
    next.mirrorX = false;
  }

  if (spec.camera.mode) {
    next.cameraMode = spec.camera.mode;
    if (spec.camera.isStatic) {
      next.cameraDriftX = 0;
      next.cameraDriftY = 0;
      next.cameraZoom = 0;
      next.cameraRollDeg = 0;
    } else {
      if (spec.camera.directionX !== 0) {
        const mag = Math.max(14, Math.abs(next.cameraDriftX) || 22);
        next.cameraDriftX = spec.camera.directionX * mag;
      }
      if (spec.camera.directionY !== 0) {
        const mag = Math.max(10, Math.abs(next.cameraDriftY) || 14);
        next.cameraDriftY = spec.camera.directionY * mag;
      }
    }
  }

  if (spec.speed.kind === 'slow' && !spec.camera.isStatic) {
    next.cameraDriftX = Math.round(Math.sign(next.cameraDriftX || 1) * Math.min(Math.abs(next.cameraDriftX), 18));
    next.cameraDriftY = Math.round(Math.sign(next.cameraDriftY || 1) * Math.min(Math.abs(next.cameraDriftY), 10));
    next.cameraZoom = Number(Math.min(next.cameraZoom || 0.018, 0.024).toFixed(3));
    next.elements = next.elements.map((el) =>
      el.anim && el.anim.kind !== 'none'
        ? { ...el, anim: { ...el.anim, cycles: 1 } }
        : el
    );
  } else if (spec.speed.kind === 'fast' && !spec.camera.isStatic) {
    next.cameraDriftX = Math.round(Math.sign(next.cameraDriftX || 1) * Math.max(Math.abs(next.cameraDriftX), 28));
    next.cameraDriftY = Math.round(Math.sign(next.cameraDriftY || 1) * Math.max(Math.abs(next.cameraDriftY), 16));
    next.cameraZoom = Number(Math.max(next.cameraZoom || 0.055, 0.052).toFixed(3));
    next.elements = next.elements.map((el) =>
      el.anim && el.anim.kind !== 'none'
        ? { ...el, anim: { ...el.anim, cycles: Math.max(2, Math.min(4, el.anim.cycles ?? 2)) } }
        : el
    );
  }

  return next;
}

export function buildPromptIntegritySummary(
  spec: PromptIntegritySpec,
  audit: PromptIntegrityAuditResult,
  intact: boolean
): PromptIntegritySummary {
  const lockedList = Object.entries(spec.lockedAxes)
    .filter(([, v]) => v)
    .map(([k]) => k);
  return {
    intact,
    char_count: spec.charCount,
    locked_axes: lockedList,
    extracted_subjects: spec.subjects,
    extracted_quantities: spec.quantities.map((q) => `${q.count}× ${q.item}`),
    extracted_camera: spec.camera.mode ? `${spec.camera.mode}${spec.camera.rawMatch ? ` ("${spec.camera.rawMatch}")` : ''}` : null,
    extracted_speed: spec.speed.kind,
    extracted_style: spec.style.artStyle ? `${spec.style.artStyle}${spec.style.rawMatch ? ` ("${spec.style.rawMatch}")` : ''}` : null,
    extracted_lighting: spec.lighting,
    extracted_colors: spec.colors,
    extracted_actions: spec.actions,
    extracted_positions: spec.positions,
    fidelity_score: audit.score,
    fidelity_issues: audit.issues,
  };
}
