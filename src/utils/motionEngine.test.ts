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

test('estimateExportSizeMb scales properly with 4K stock pro bitrate', () => {
  const size8sPro = estimateExportSizeMb('4k', 8, 'stock_pro');
  assert.equal(QUALITY_PRESET_MAP.stock_pro.bitrates['4k'], 50_000_000);
  assert.ok(size8sPro >= 45 && size8sPro <= 55);
  assert.ok(estimateExportSizeMb('4k', 8, 'cinema_master') > size8sPro);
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

test('buildLocalMotionSceneFromPrompt produces distinct seeds, palettes, and layouts across different users', async () => {
  const { buildLocalMotionSceneFromPrompt } = await import('./motionEngine');
  const scenes = Array.from({ length: 12 }, (_, idx) =>
    buildLocalMotionSceneFromPrompt({
      prompt: 'golden luxury ambient background',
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
