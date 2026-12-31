import assert from 'node:assert/strict';
import test from 'node:test';
import {
  enrichMotionSceneFromPrompt,
  sanitizeMotionScene,
} from './motionEngine';
import {
  ALL_VECTOR_CAMERA_MODES,
  diversifyVectorScene,
  getVectorSceneLayers,
  getVectorSceneSignature,
  isValidVectorScene,
  sanitizeVectorScene,
  scoreVectorSceneSimilarity,
  type VectorCameraMode,
} from './vectorSceneRenderer';

test('sanitizeVectorScene preserves diverse procedural 4K elements, named layers, blend modes, and strips unsafe SVG paths', () => {
  const raw = {
    artStyle: '2d_vector',
    bgType: 'linear',
    bgAngleDeg: 180,
    bgColors: ['#060812', '#12182b', '#1e1b4b'],
    cameraDriftX: 16,
    cameraDriftY: 4,
    cameraZoom: 0.025,
    layers: ['Sky & Far City', 'Rain Slicked Road', 'Buildings & Pedestrians', 'Rain & Steam'],
    elements: [
      { type: 'cityRow', layer: 'Sky & Far City', x: -40, y: 760, w: 2000, h: 480, count: 10, fill: '#111827', accentColor: '#f59e0b' },
      { type: 'wetRoad', layer: 'Rain Slicked Road', x: 0, y: 760, w: 1920, h: 320, fill: '#0b101b', colors: ['#ec4899', '#a855f7', '#06b6d4'] },
      { type: 'neonSign', layer: 'Buildings & Pedestrians', x: 420, y: 420, w: 160, h: 64, stroke: '#ec4899', glow: 1 },
      { type: 'umbrellaPerson', layer: 'Buildings & Pedestrians', cx: 680, y: 780, h: 120, accentColor: '#a855f7', direction: 1, speed: 1 },
      { type: 'rain', layer: 'Rain & Steam', count: 120, angleDeg: 18, speed: 2, fill: '#cbd5e1' },
      { type: 'steam', layer: 'Rain & Steam', cx: 920, cy: 790, r: 52, h: 240, count: 7, fill: '#e2e8f0' },
      { type: 'bokeh', layer: 'Rain & Steam', count: 16, blendMode: 'screen', colors: ['#ec4899', '#38bdf8'] },
      { type: 'polygon', layer: 'Sky & Far City', pts: '0,600 400,300 800,600', fill: '#334155' },
      { type: 'path', layer: 'Rain & Steam', d: 'M 0 0 L 10 10" onload="alert(1)', fill: '#fff' }, // must be dropped
    ],
  };

  const vs = sanitizeVectorScene(raw);
  assert.ok(vs);
  assert.equal(vs.elements.length, 8);
  assert.equal(isValidVectorScene(vs), true);
  assert.deepEqual(getVectorSceneLayers(vs), [
    'Sky & Far City',
    'Rain Slicked Road',
    'Buildings & Pedestrians',
    'Rain & Steam',
  ]);
  const poly = vs.elements.find((e) => e.type === 'polygon');
  assert.deepEqual(poly?.points, [[0, 600], [400, 300], [800, 600]]);
  const road = vs.elements.find((e) => e.type === 'wetRoad');
  assert.deepEqual(road?.colors, ['#ec4899', '#a855f7', '#06b6d4']);
  assert.equal(vs.elements.some((e) => e.type === 'path'), false);
});

test('sanitizeVectorScene supports diverse non-urban genres (forest sunburst, frosted glass waves, biotech helix)', () => {
  const forest = sanitizeVectorScene({
    bgColors: ['#fbcfe8', '#fde68a'],
    elements: [
      { type: 'rays', layer: 'Sunburst', cx: 960, cy: 720, r: 1400, count: 18, blendMode: 'screen', fill: '#fb923c' },
      { type: 'mountainRange', layer: 'Peaks', y: 740, h: 280, count: 7, fill: '#64748b', accentColor: '#f8fafc' },
      { type: 'pineRow', layer: 'Forest', y: 880, h: 220, count: 24, fill: '#1e3a2f' },
      { type: 'fogBand', layer: 'Mist', y: 680, h: 200, fill: '#fef3c7' },
      { type: 'waveRibbon', layer: 'Ribbons', y: 540, h: 72, amp: 80, freq: 2, fill: '#06b6d4', accentColor: '#67e8f9' },
      { type: 'helix', layer: 'Bio', cx: 960, cy: 540, w: 1200, amp: 130, count: 22, fill: '#22d3ee', accentColor: '#a855f7' },
      { type: 'ringOrbit', layer: 'Orbit', cx: 960, cy: 540, rx: 320, ry: 110, count: 3, stroke: '#38bdf8' },
      { type: 'lanterns', layer: 'Lanterns', count: 16, fill: '#f59e0b' },
      { type: 'particles', layer: 'FX', count: 50, shape: 'petal', colors: ['#fbcfe8', '#fda4af'] },
      { type: 'repeat', layer: 'Pattern', x: 100, y: 500, dx: 90, count: 10, shape: 'rect', size: 28, h: 80 },
    ],
  });
  assert.ok(forest);
  assert.equal(forest.elements.length, 10);
  assert.equal(getVectorSceneLayers(forest).length, 10);
});

test('enrichMotionSceneFromPrompt preserves valid custom vectorScene without adding preset waves or blobs', () => {
  const scene = sanitizeMotionScene(
    {
      title: 'Neon Rain Tracking Shot',
      description: 'Rain-slicked neon city night with umbrella pedestrians and steam.',
      archetype: 'rain',
      palette: ['#060812', '#ec4899', '#a855f7', '#06b6d4'],
      vectorScene: {
        artStyle: '2d_vector',
        bgColors: ['#060812', '#12182b'],
        layers: ['Sky & Far City', 'Rain Slicked Road', 'Buildings & Pedestrians', 'Rain & Steam'],
        elements: [
          { type: 'cityRow', layer: 'Sky & Far City', y: 760, h: 460, count: 9 },
          { type: 'wetRoad', layer: 'Rain Slicked Road', y: 760, h: 320, colors: ['#ec4899', '#06b6d4'] },
          { type: 'neonSign', layer: 'Buildings & Pedestrians', x: 520, y: 420, w: 140, h: 60, stroke: '#ec4899' },
          { type: 'umbrellaPerson', layer: 'Buildings & Pedestrians', cx: 640, y: 780, h: 118, accentColor: '#a855f7' },
          { type: 'rain', layer: 'Rain & Steam', count: 100 },
          { type: 'steam', layer: 'Rain & Steam', cx: 960, cy: 790, r: 48 },
        ],
      },
    },
    'auto'
  );

  const enriched = enrichMotionSceneFromPrompt(
    scene,
    'rainy neon street at night with umbrellas and manhole steam',
    false
  );
  assert.equal(isValidVectorScene(enriched.vectorScene), true);
  assert.equal(enriched.vectorScene?.elements.length, 6);
  assert.equal(enriched.waves.length, 0);
  assert.equal(enriched.mountains.length, 0);
});

test('sanitizeVectorScene preserves all 9 cameraMode values (including static) and clamps cameraZoom safely', () => {
  assert.equal(ALL_VECTOR_CAMERA_MODES.length, 9);
  assert.ok(ALL_VECTOR_CAMERA_MODES.includes('static'));
  for (const mode of ALL_VECTOR_CAMERA_MODES) {
    const vs = sanitizeVectorScene({
      cameraMode: mode,
      cameraRollDeg: 5,
      mirrorX: true,
      cameraZoom: 0.085,
      bgColors: ['#0f172a', '#1e293b'],
      elements: [
        { type: 'waveRibbon', y: 540, h: 80, fill: '#38bdf8' },
        { type: 'fogBand', y: 680, h: 160, fill: '#1e293b' },
        { type: 'particles', count: 32, shape: 'dust', colors: ['#38bdf8'] },
        { type: 'bokeh', count: 14, colors: ['#38bdf8'] },
      ],
    });
    assert.ok(vs);
    assert.equal(vs.cameraMode, mode);
    assert.equal(vs.mirrorX, true);
    assert.equal(vs.cameraZoom, 0.085);
  }
});

test('diversifyVectorScene lowers similarity while preserving requested element types across 8 consecutive runs', () => {
  const base = sanitizeVectorScene({
    cameraMode: 'orbit',
    bgType: 'linear',
    bgAngleDeg: 180,
    bgColors: ['#060812', '#12182b'],
    mirrorX: false,
    layers: ['Sky', 'City', 'Road', 'Rain'],
    elements: [
      { type: 'cityRow', layer: 'City', y: 760, h: 420, count: 9, fill: '#111827' },
      { type: 'wetRoad', layer: 'Road', y: 760, h: 320, colors: ['#ec4899', '#06b6d4'] },
      { type: 'umbrellaPerson', layer: 'Road', cx: 640, y: 780, h: 118, direction: 1 },
      { type: 'rain', layer: 'Rain', count: 90 },
      { type: 'bokeh', layer: 'Rain', count: 14, colors: ['#ec4899', '#38bdf8'] },
    ],
  })!;

  const baseSig = getVectorSceneSignature(base);
  assert.equal(scoreVectorSceneSimilarity(baseSig, baseSig), 100);

  const usedModes: VectorCameraMode[] = [baseSig.cameraMode];
  const usedAngles: number[] = [baseSig.bgAngleDeg];
  const baseTypes = base.elements.map((e) => e.type).sort();

  for (let i = 0; i < 7; i++) {
    const next = diversifyVectorScene(base, 1200 + i * 7919, {
      cameraModes: usedModes,
      bgAngles: usedAngles,
      flipMirror: i % 2 === 0,
    });
    const sig = getVectorSceneSignature(next);
    assert.ok(!usedModes.includes(sig.cameraMode), `Run ${i} repeated cameraMode ${sig.cameraMode}`);
    assert.deepEqual(
      next.elements.map((e) => e.type).sort(),
      baseTypes,
      'Must preserve requested element types'
    );
    const sim = scoreVectorSceneSimilarity(sig, baseSig);
    assert.ok(sim < 70, `Expected diversified similarity < 70, got ${sim}`);
    usedModes.push(sig.cameraMode);
    usedAngles.push(sig.bgAngleDeg);
  }
  assert.equal(new Set(usedModes).size, 8);
});

test('diversifyVectorScene rotates artStyle and applies fresh paletteOverride across consecutive runs', () => {
  const base = sanitizeVectorScene({
    artStyle: '2d_vector',
    cameraMode: 'orbit',
    bgType: 'linear',
    bgAngleDeg: 120,
    bgColors: ['#040d1e', '#102a56', '#3b82f6'],
    elements: [
      { type: 'waveRibbon', y: 420, h: 90, fill: '#3b82f6', gradTo: '#67e8f9' },
      { type: 'particles', count: 40, shape: 'dot', colors: ['#dbeafe'] },
      { type: 'bokeh', count: 14, colors: ['#3b82f6', '#dbeafe'] },
      { type: 'fogBand', y: 740, h: 160, fill: '#102a56' },
    ],
  })!;

  const sameStyleSig = getVectorSceneSignature(base);
  const diffStyleSig = { ...sameStyleSig, artStyle: 'ui_mesh' as const };
  assert.ok(
    scoreVectorSceneSimilarity(sameStyleSig, diffStyleSig) < scoreVectorSceneSimilarity(sameStyleSig, sameStyleSig),
    'Changing artStyle must lower similarity score'
  );

  const brightOverride = ['#fff7e6', '#fde1a3', '#ea580c', '#7c2d12'];
  const next = diversifyVectorScene(base, 4411, {
    avoidArtStyles: ['2d_vector'],
    paletteOverride: brightOverride,
    cameraModes: ['orbit'],
    bgAngles: [120],
  });

  assert.notEqual(next.artStyle, '2d_vector');
  assert.deepEqual(next.bgColors, ['#fff7e6', '#fde1a3', '#ea580c']);
  assert.notEqual(next.cameraMode, 'orbit');
});

test('diversifyVectorScene preserveColors keeps prompt sunset/mood colors untouched while varying camera & motion', () => {
  const sunsetBase = sanitizeVectorScene({
    artStyle: '2d_vector',
    cameraMode: 'orbit',
    bgType: 'linear',
    bgAngleDeg: 175,
    bgColors: ['#2a0b05', '#c2410c', '#fbbf24'],
    elements: [
      { type: 'sun', cx: 960, cy: 480, r: 120, fill: '#fef08a', glowColor: '#f59e0b' },
      { type: 'mountainRange', y: 580, h: 280, count: 4, fill: '#7c2d12', sideColor: '#431407' },
      { type: 'water', y: 780, h: 300, fill: '#7c2d12', gradTo: '#fb923c', accentColor: '#fef08a' },
      { type: 'particles', count: 20, shape: 'dust', colors: ['#fde68a'] },
    ],
  })!;

  const diversified = diversifyVectorScene(sunsetBase, 9137, {
    cameraModes: ['orbit'],
    bgAngles: [175],
    paletteOverride: ['#022c22', '#047857', '#10b981', '#a7f3d0'],
    preserveColors: true,
  });

  assert.deepEqual(diversified.bgColors, sunsetBase.bgColors);
  assert.equal(diversified.elements[0].fill, '#fef08a');
  assert.equal(diversified.elements[2].gradTo, '#fb923c');
  assert.notEqual(diversified.cameraMode, 'orbit');
  assert.notEqual(diversified.bgAngleDeg, 175);
});

