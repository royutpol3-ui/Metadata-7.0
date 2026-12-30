import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeFocalXForCopySpace,
  countActiveSceneLayers,
  detectArchetypeFromText,
  detectCopySpaceFromText,
  detectHeroSubjectFromText,
  enrichMotionSceneFromPrompt,
  estimateExportSizeMb,
  QUALITY_PRESET_MAP,
  RESOLUTION_MAP,
  sanitizeMotionScene,
  STARTER_MOTION_SCENES,
} from './motionEngine';

test('detectArchetypeFromText maps different prompts to distinct visual archetypes', () => {
  assert.equal(detectArchetypeFromText('neon cyber hexagon tunnel portal'), 'tunnel');
  assert.equal(detectArchetypeFromText('digital matrix rain falling storm'), 'rain');
  assert.equal(detectArchetypeFromText('golden ramadan sacred mandala lotus'), 'mandala');
  assert.equal(detectArchetypeFromText('medical science 3d dna helix strand'), 'dna');
  assert.equal(detectArchetypeFromText('deep underwater ocean bubbles caustics'), 'ocean');
  assert.equal(detectArchetypeFromText('cherry blossom falling petals autumn leaves'), 'leaves_petals');
  assert.equal(detectArchetypeFromText('diwali new year fireworks burst night'), 'fireworks');
  assert.equal(detectArchetypeFromText('aurora borealis northern lights galaxy'), 'aurora');
  assert.equal(detectArchetypeFromText('golden hour misty mountain valley'), 'landscape');
  assert.equal(detectArchetypeFromText('abstract 3d glass crystal triangles'), 'geometric');
  assert.equal(detectArchetypeFromText('retro synthwave cyber grid network'), 'matrix_grid');
});

test('sanitizeMotionScene enforces safe bounds and fallback palette', () => {
  const scene = sanitizeMotionScene({
    title: 'My Loop',
    archetype: 'mandala',
    palette: ['not-a-color', '#112233'],
    vignetteOpacity: 99,
    particles: [{ kind: 'invalid', count: 999, minSize: 0, maxSize: 500 }],
    waves: [{ color: '#0099e5', amplitude: 100, cycles: 0 }],
  });

  assert.equal(scene.title, 'My Loop');
  assert.equal(scene.archetype, 'mandala');
  assert.deepEqual(scene.palette, ['#0b1220', '#163056', '#0099e5']);
  assert.equal(scene.vignetteOpacity, 0.85);
  assert.equal(scene.particles[0].kind, 'bokeh');
  assert.equal(scene.particles[0].count, 120);
  assert.equal(scene.waves[0].cycles, 1);
});

test('enrichMotionSceneFromPrompt keeps prompt-specific archetypes distinct', () => {
  const base = sanitizeMotionScene({
    title: 'AI Generated',
    palette: ['#050816', '#0ea5e9', '#a855f7'],
  });
  const dna = enrichMotionSceneFromPrompt(base, 'medical 3d dna helix strand');
  const rain = enrichMotionSceneFromPrompt(base, 'falling neon matrix rain');
  const mandala = enrichMotionSceneFromPrompt(base, 'golden ramadan lotus mandala');

  assert.equal(dna.archetype, 'dna');
  assert.equal(rain.archetype, 'rain');
  assert.equal(mandala.archetype, 'mandala');
  assert.ok(dna.filmGrain >= 0.045);
});

test('estimateExportSizeMb keeps 8s 4K presets within 28-35 MB', () => {
  const size8sStd = estimateExportSizeMb('4k', 8, 'standard');
  const size8sPro = estimateExportSizeMb('4k', 8, 'stock_pro');
  const size8sMax = estimateExportSizeMb('4k', 8, 'cinema_master');
  assert.equal(QUALITY_PRESET_MAP.stock_pro.bitrates['4k'], 33_000_000);
  assert.ok(size8sStd >= 28 && size8sStd <= 35, `standard=${size8sStd}`);
  assert.ok(size8sPro >= 28 && size8sPro <= 35, `stock_pro=${size8sPro}`);
  assert.ok(size8sMax >= 28 && size8sMax <= 35, `cinema_master=${size8sMax}`);
  assert.ok(size8sMax > size8sPro && size8sPro > size8sStd);
});

test('RESOLUTION_MAP provides true 4K UHD dimensions and H.264 High Profile codec', () => {
  assert.equal(RESOLUTION_MAP['4k'].width, 3840);
  assert.equal(RESOLUTION_MAP['4k'].height, 2160);
  assert.equal(RESOLUTION_MAP['4k'].h264Codec, 'avc1.640033');
});

test('STARTER_MOTION_SCENES use unique archetypes', () => {
  const archetypes = new Set(STARTER_MOTION_SCENES.map((p) => p.scene.archetype));
  assert.equal(archetypes.size, STARTER_MOTION_SCENES.length);
  for (const preset of STARTER_MOTION_SCENES) {
    assert.ok(countActiveSceneLayers(preset.scene).length >= 1);
  }
});

test('detectHeroSubjectFromText maps prompt subjects accurately', () => {
  assert.equal(detectHeroSubjectFromText('golden ramadan crescent moon and lantern'), 'crescent_lantern');
  assert.equal(detectHeroSubjectFromText('medical red heart ecg heartbeat pulse line'), 'heart_pulse');
  assert.equal(detectHeroSubjectFromText('3d rotating earth globe wireframe orbit'), 'globe_wireframe');
  assert.equal(detectHeroSubjectFromText('luxury clock gears mechanical countdown'), 'clock_gears');
  assert.equal(detectHeroSubjectFromText('neon music equalizer soundwave beat'), 'soundwave_eq');
  assert.equal(detectHeroSubjectFromText('snowy christmas pine tree holiday ornaments'), 'christmas_tree');
  assert.equal(detectHeroSubjectFromText('blooming pink lotus flower zen'), 'lotus_flower');
  assert.equal(detectHeroSubjectFromText('bold red flash sale sunburst promo'), 'sunburst_rays');
  assert.equal(detectHeroSubjectFromText('green tactical radar scanner hud'), 'radar_hud');
  assert.equal(detectHeroSubjectFromText('minimal soft blue gradient waves'), 'none');
});

test('copy-space detection shifts focal X away from buyer text zone', () => {
  assert.equal(detectCopySpaceFromText('ramadan lantern with left copy space'), 'left');
  assert.equal(detectCopySpaceFromText('golden waves, empty right side for text'), 'right');
  assert.equal(detectCopySpaceFromText('floral frame with center copy space'), 'center');
  assert.equal(computeFocalXForCopySpace('left'), 71);
  assert.equal(computeFocalXForCopySpace('right'), 29);

  const scene = enrichMotionSceneFromPrompt(
    sanitizeMotionScene({ title: 'Ramadan Gold', palette: ['#022c22', '#065f46', '#fbbf24'] }),
    'emerald ramadan crescent lantern with left copy space'
  );
  assert.equal(scene.heroSubject, 'crescent_lantern');
  assert.equal(scene.copySpaceSide, 'left');
  assert.equal(scene.focalX, 71);
});

test('buildLocalMotionSceneFromPrompt diversifies generic prompts across users', async () => {
  const { buildLocalMotionSceneFromPrompt } = await import('./motionEngine');
  const scenes = Array.from({ length: 12 }, (_, idx) =>
    buildLocalMotionSceneFromPrompt({
      prompt: 'modern ambient abstract backdrop',
      motionStyle: 'smooth',
      entropySalt: `user-${idx}-session`,
      nonce: 10000 + idx * 7919,
    })
  );

  const uniqueSeeds = new Set(scenes.map((s) => s.seed));
  const uniquePalettes = new Set(scenes.map((s) => s.palette.join(',')));
  const uniqueAngles = new Set(scenes.map((s) => s.backgroundAngleDeg));
  const uniqueVariants = new Set(scenes.map((s) => s.layoutVariant));
  const uniqueArchetypes = new Set(scenes.map((s) => s.archetype));

  assert.equal(uniqueSeeds.size, 12);
  assert.equal(uniquePalettes.size, 12);
  assert.ok(uniqueAngles.size >= 10);
  assert.ok(uniqueVariants.size >= 5);
  assert.ok(uniqueArchetypes.size >= 3);
  for (const s of scenes) {
    assert.ok(s.palette.length >= 4);
    assert.ok(s.meshBlobs.length >= 2);
    assert.ok(s.particles.length >= 1);
  }
});

test('explicit prompts preserve faithful archetypes while remaining visually unique per user', async () => {
  const { buildLocalMotionSceneFromPrompt, hasExplicitPromptArchetype } = await import('./motionEngine');
  const cases: Array<[string, string]> = [
    ['golden luxury silk wave background', 'liquid_silk'],
    ['neon hexagon portal tunnel', 'tunnel'],
    ['emerald ramadan mandala lotus', 'mandala'],
    ['medical glowing dna helix', 'dna'],
    ['deep underwater ocean caustics', 'ocean'],
    ['northern lights aurora night sky', 'aurora'],
    ['festival fireworks celebration night', 'fireworks'],
    ['autumn leaves and sakura petals falling', 'leaves_petals'],
    ['golden hour misty mountain valley sunset', 'landscape'],
    ['cyberpunk neon synthwave grid network', 'matrix_grid'],
    ['minimal glass prism crystal geometric', 'geometric'],
    ['falling matrix digital rain storm', 'rain'],
  ];

  for (const [prompt, expectedArch] of cases) {
    assert.equal(hasExplicitPromptArchetype(prompt), true, `Expected cue for: ${prompt}`);
    const runs = Array.from({ length: 10 }, (_, idx) =>
      buildLocalMotionSceneFromPrompt({
        prompt,
        motionStyle: 'auto',
        entropySalt: `creator-${idx}`,
        nonce: 2000 + idx * 3571,
        avoidArchetypes: [expectedArch as never],
      })
    );
    assert.ok(
      runs.every((s) => s.archetype === expectedArch),
      `Expected all runs for "${prompt}" to stay ${expectedArch}`
    );
    assert.equal(new Set(runs.map((s) => s.seed)).size, 10);
    assert.equal(new Set(runs.map((s) => s.palette.join(','))).size, 10);
    assert.ok(new Set(runs.map((s) => s.layoutVariant)).size >= 4);
    assert.ok(runs.every((s) => (s.promptMatchScore ?? 0) >= 90));
  }
});

test('reference imageCue guides faithful Remix structure and Exact Match cinema light rays', async () => {
  const { buildLocalMotionSceneFromPrompt } = await import('./motionEngine');
  const remix = buildLocalMotionSceneFromPrompt({
    prompt: 'ambient background',
    motionStyle: 'smooth',
    entropySalt: 'remix-user-1',
    nonce: 5511,
    customPalette: ['#071929', '#0e7490', '#67e8f9'],
    imageCue: {
      focalX: 74,
      focalY: 36,
      orientationFlow: 'horizontal',
      brightnessMood: 'moody dark',
      suggestedArchetype: 'ocean',
      suggestedCopySpace: 'left',
      motionEnergy: 'calm',
    },
  });
  assert.equal(remix.archetype, 'ocean');
  assert.equal(remix.copySpaceSide, 'left');
  assert.equal(remix.palette.length, 4);
  assert.ok((remix.matchedElements ?? []).includes('Image Structure Match'));

  const exact = buildLocalMotionSceneFromPrompt({
    prompt: 'reference photo',
    motionStyle: 'smooth',
    entropySalt: 'exact-user-1',
    nonce: 8821,
    customPalette: ['#1c0b04', '#d97706', '#fde68a'],
    isExactImageMatch: true,
    imageCue: {
      focalX: 48,
      focalY: 38,
      orientationFlow: 'radial',
      suggestedArchetype: 'mandala',
    },
  });
  assert.equal(exact.heroSubject, 'none');
  assert.ok(exact.lightRays !== null);
});

test('getToggleableSceneLayers returns accurate separable layer keys per archetype and mode', async () => {
  const { getToggleableSceneLayers } = await import('./motionEngine');
  const valley = STARTER_MOTION_SCENES.find((p) => p.scene.archetype === 'landscape')!.scene;
  const valleyKeys = getToggleableSceneLayers(valley).map((l) => l.key);
  assert.ok(valleyKeys.includes('background'));
  assert.ok(valleyKeys.includes('mountains'));
  assert.ok(valleyKeys.includes('particles'));
  assert.ok(valleyKeys.includes('grain_vignette'));
  assert.ok(!valleyKeys.includes('hero_artwork'));

  const tunnel = STARTER_MOTION_SCENES.find((p) => p.scene.archetype === 'tunnel')!.scene;
  const tunnelKeys = getToggleableSceneLayers(tunnel).map((l) => l.key);
  assert.ok(tunnelKeys.includes('background'));
  assert.ok(tunnelKeys.includes('hero_artwork'));
  assert.ok(tunnelKeys.includes('grain_vignette'));

  const exactKeys = getToggleableSceneLayers(valley, true).map((l) => l.key);
  assert.equal(exactKeys[0], 'background');
  assert.ok(!exactKeys.includes('mountains'));
  assert.ok(exactKeys.includes('grain_vignette'));
});

test('LUXURY_COMMERCIAL_PALETTES and avoidPaletteKeys/avoidLayoutVariants prevent cross-user collisions', async () => {
  const {
    buildLocalMotionSceneFromPrompt,
    LUXURY_COMMERCIAL_PALETTES,
    paletteFamilyKey,
  } = await import('./motionEngine');
  const { paletteSimilarity } = await import('./stockUniqueness');

  assert.ok(LUXURY_COMMERCIAL_PALETTES.length >= 20);
  const usedArchetypes: string[] = [];
  const usedPaletteKeys: string[] = [];
  const usedVariants: number[] = [];
  const scenes = [];

  for (let i = 0; i < 8; i++) {
    const s = buildLocalMotionSceneFromPrompt({
      prompt: 'modern business presentation background',
      motionStyle: 'smooth',
      entropySalt: `user-global-${i}`,
      nonce: 5000 + i * 9137,
      avoidArchetypes: usedArchetypes as never,
      avoidPaletteKeys: usedPaletteKeys,
      avoidLayoutVariants: usedVariants,
    });
    scenes.push(s);
    usedArchetypes.push(s.archetype);
    usedPaletteKeys.push(paletteFamilyKey(s.palette));
    usedVariants.push(s.layoutVariant ?? 0);
  }

  assert.equal(new Set(scenes.map((s) => s.archetype)).size, 8);
  assert.equal(new Set(scenes.map((s) => s.layoutVariant)).size, 8);
  assert.equal(new Set(scenes.map((s) => paletteFamilyKey(s.palette))).size, 8);
  // Adjacent user outputs must not share near-identical palettes
  let identicalPairs = 0;
  for (let i = 0; i < scenes.length; i++) {
    for (let j = i + 1; j < scenes.length; j++) {
      if (paletteSimilarity(scenes[i].palette, scenes[j].palette) > 0.92) identicalPairs++;
    }
  }
  assert.equal(identicalPairs, 0);
});

test('golden LED bokeh particle frame tunnel uses pure obsidian black base and low grain', async () => {
  const { GOLD_LED_TUNNEL_PRESET } = await import('./motionEngine');
  assert.equal(detectArchetypeFromText('golden glowing led frame bokeh stage lights'), 'tunnel');
  assert.equal(GOLD_LED_TUNNEL_PRESET.scene.archetype, 'tunnel');
  assert.equal(GOLD_LED_TUNNEL_PRESET.scene.palette[0], '#000000');

  const enriched = enrichMotionSceneFromPrompt(
    sanitizeMotionScene({
      title: 'Golden LED Bokeh Particle Frame Tunnel',
      description: 'Luxury awards stage rectangular glowing dot lights on dark backdrop',
      archetype: 'tunnel',
      palette: ['#181004', '#b45309', '#ffd966'],
      filmGrain: 0.08,
    }),
    'golden glowing led frame tunnel'
  );
  assert.equal(enriched.palette[0], '#000000');
  assert.ok(enriched.filmGrain <= 0.025);
  assert.ok(enriched.vignetteOpacity >= 0.56);
});

test('varied prompts containing generic words (glow, light, gold, wave, abstract) strictly rotate without consecutive repeats', async () => {
  const { buildLocalMotionSceneFromPrompt, paletteFamilyKey } = await import('./motionEngine');
  const prompts = [
    'abstract golden light glow background',
    'luxury gold wave minimal motion loop',
    'soft blue abstract glow bokeh',
    'futuristic tech data ai light backdrop',
    'minimalist glass light wave abstract',
    'modern warm gold particle glow',
    'clean white fog minimal light motion',
    'dark night abstract glow particles',
    'elegant corporate wave light background',
    'premium abstract neon bokeh glow',
  ];

  const usedArchetypes: string[] = [];
  const usedPaletteKeys: string[] = [];
  const usedVariants: number[] = [];

  for (let i = 0; i < prompts.length; i++) {
    const s = buildLocalMotionSceneFromPrompt({
      prompt: prompts[i],
      motionStyle: 'auto',
      entropySalt: `prompt-${i}`,
      nonce: 3000 + i * 7919,
      avoidArchetypes: usedArchetypes.slice(-8) as never,
      avoidPaletteKeys: usedPaletteKeys.slice(-8),
      avoidLayoutVariants: usedVariants.slice(-6),
    });
    if (i > 0) {
      assert.notEqual(
        s.archetype,
        usedArchetypes[i - 1],
        `Prompt "${prompts[i]}" repeated previous archetype ${s.archetype}`
      );
      assert.notEqual(
        paletteFamilyKey(s.palette),
        usedPaletteKeys[i - 1],
        `Prompt "${prompts[i]}" repeated previous palette`
      );
    }
    usedArchetypes.push(s.archetype);
    usedPaletteKeys.push(paletteFamilyKey(s.palette));
    usedVariants.push(s.layoutVariant ?? 0);
  }
  assert.ok(new Set(usedArchetypes).size >= 8);
  assert.ok(new Set(usedPaletteKeys).size >= 8);
});

test('LUXURY_COMMERCIAL_PALETTES has 36 diverse color stories and rotates brightness polarity across sequential runs', async () => {
  const { LUXURY_COMMERCIAL_PALETTES, pickLuxuryCommercialPalette, paletteFamilyKey } = await import('./motionEngine');
  assert.ok(LUXURY_COMMERCIAL_PALETTES.length >= 36);

  const lumOf = (hex: string): number => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const avoid: string[] = [];
  let brightCount = 0;
  let darkCount = 0;
  for (let i = 0; i < 12; i++) {
    const pal = pickLuxuryCommercialPalette('modern commercial motion backdrop', 5000 + i * 3571, avoid);
    const l = lumOf(pal[0]);
    if (l > 0.65) brightCount += 1;
    if (l < 0.28) darkCount += 1;
    avoid.unshift(paletteFamilyKey(pal));
  }
  assert.ok(brightCount >= 2, `Expected at least 2 bright/editorial palettes in 12 runs, got ${brightCount}`);
  assert.ok(darkCount >= 2, `Expected at least 2 dark palettes in 12 runs, got ${darkCount}`);
});

