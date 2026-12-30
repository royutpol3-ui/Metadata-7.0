import assert from 'node:assert/strict';
import test from 'node:test';
import {
  promptHasSemanticColorOrMood,
  summarizeRecentSceneBlueprints,
  validateVectorSceneQualityAndFidelity,
} from './motionQualityGate.ts';
import type { MotionVectorScene, VectorSceneSignature } from './vectorSceneRenderer.ts';

function makeBaseScene(overrides: Partial<MotionVectorScene> = {}): MotionVectorScene {
  return {
    artStyle: '2d_vector',
    bgType: 'linear',
    bgAngleDeg: 145,
    bgColors: ['#090d1f', '#1e293b', '#38bdf8'],
    cameraDriftX: 18,
    cameraDriftY: 8,
    cameraZoom: 0.032,
    cameraMode: 'dolly_in',
    layers: ['Sky & Atmosphere', 'Midground', 'Hero Focal', 'Foreground FX'],
    elements: [
      { type: 'stars', layer: 'Sky & Atmosphere', count: 40, fill: '#f8fafc', anim: { kind: 'pulse', ampOpacity: 0.2, cycles: 1 } },
      { type: 'moon', layer: 'Sky & Atmosphere', cx: 1420, cy: 260, r: 90, fill: '#fef3c7', glow: 0.7 },
      { type: 'cloud', layer: 'Sky & Atmosphere', cx: 600, cy: 280, rx: 140, ry: 40, fill: '#334155', anim: { kind: 'drift', ampX: 30, cycles: 1 } },
      { type: 'mountainRange', layer: 'Midground', x: 0, y: 520, w: 1920, h: 320, count: 5, fill: '#1e293b', sideColor: '#0f172a' },
      { type: 'fogBand', layer: 'Midground', x: 0, y: 690, w: 1920, h: 120, fill: '#94a3b8', opacity: 0.25, anim: { kind: 'drift', ampX: 25, cycles: 1 } },
      { type: 'pineRow', layer: 'Hero Focal', x: 0, y: 740, w: 1920, h: 240, count: 14, fill: '#0f291e', sideColor: '#07150e' },
      { type: 'water', layer: 'Hero Focal', x: 0, y: 820, w: 1920, h: 260, fill: '#0f172a', gradTo: '#1e3a5f', accentColor: '#7dd3fc' },
      { type: 'bokeh', layer: 'Foreground FX', count: 14, colors: ['#38bdf8', '#fde68a'], blendMode: 'screen' },
      { type: 'particles', layer: 'Foreground FX', count: 24, shape: 'firefly', colors: ['#fef08a'], anim: { kind: 'float', ampY: 14, cycles: 1 } },
      { type: 'rays', layer: 'Sky & Atmosphere', cx: 1420, cy: 260, r: 780, count: 6, fill: '#fef3c7', blendMode: 'screen' },
    ],
    ...overrides,
  };
}

test('promptHasSemanticColorOrMood detects colors, biomes, times of day, and Bengali cues', () => {
  assert.equal(promptHasSemanticColorOrMood('warm golden sunset over calm ocean'), true);
  assert.equal(promptHasSemanticColorOrMood('cherry blossom sakura petals drifting in spring breeze'), true);
  assert.equal(promptHasSemanticColorOrMood('cyberpunk rainy neon night street'), true);
  assert.equal(promptHasSemanticColorOrMood('সূর্যাস্তের সোনালী আকাশ ও সমুদ্র'), true);
  assert.equal(promptHasSemanticColorOrMood('বৃষ্টি ভেজা রাতের শহর'), true);
  assert.equal(promptHasSemanticColorOrMood('modern minimal corporate motion loop'), false);
});

test('validateVectorSceneQualityAndFidelity passes rich, faithful, multi-layered scenes', () => {
  const scene = makeBaseScene();
  const res = validateVectorSceneQualityAndFidelity(
    scene,
    'moonlit mountain lake with misty pine forest and fireflies',
    'text',
    'remix'
  );
  assert.equal(res.ok, true, `Expected valid scene, got issues: ${res.issues.join('; ')}`);
  assert.ok(res.score >= 85);
});

test('validateVectorSceneQualityAndFidelity rejects sparse scenes (< 9 elements) or dead static frames', () => {
  const sparse = makeBaseScene({
    elements: makeBaseScene().elements.slice(0, 5),
  });
  const sparseRes = validateVectorSceneQualityAndFidelity(sparse, 'minimal abstract backdrop', 'text', 'remix');
  assert.equal(sparseRes.ok, false);
  assert.ok(sparseRes.issues.some((i) => i.includes('Too sparse')));

  const flatBg = makeBaseScene({
    bgColors: ['#111111', '#121212', '#131313'],
  });
  const flatRes = validateVectorSceneQualityAndFidelity(flatBg, 'modern tech loop', 'text', 'remix');
  assert.equal(flatRes.ok, false);
  assert.ok(flatRes.issues.some((i) => i.includes('contrast')));
});

test('validateVectorSceneQualityAndFidelity catches off-prompt elements (e.g. trees in space, missing rain)', () => {
  const treesInSpace = makeBaseScene();
  const spaceRes = validateVectorSceneQualityAndFidelity(
    treesInSpace,
    'deep space glowing galaxy nebula with cosmic rings',
    'text',
    'remix'
  );
  assert.equal(spaceRes.ok, false);
  assert.ok(spaceRes.issues.some((i) => i.includes('outer-space')));

  const missingRain = makeBaseScene();
  const rainRes = validateVectorSceneQualityAndFidelity(
    missingRain,
    'heavy rainy monsoon night storm over dark forest',
    'text',
    'remix'
  );
  assert.equal(rainRes.ok, false);
  assert.ok(rainRes.issues.some((i) => i.includes('rain')));
});

test('validateVectorSceneQualityAndFidelity allows exact image match without vectorScene', () => {
  const res = validateVectorSceneQualityAndFidelity(undefined, '', 'image', 'exact');
  assert.equal(res.ok, true);
  assert.equal(res.score, 100);
});

test('summarizeRecentSceneBlueprints emits concise anti-echo signatures', () => {
  const sigs: VectorSceneSignature[] = [
    {
      artStyle: '3d_render',
      bgType: 'radial',
      bgAngleDeg: 120,
      bgColors: ['#040d1e', '#1d4ed8', '#38bdf8'],
      cameraMode: 'dolly_in',
      mirrorX: false,
      elementKey: 'aurora,stars,mountainRange',
    },
  ];
  const lines = summarizeRecentSceneBlueprints(sigs);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes('3d_render'));
  assert.ok(lines[0].includes('dolly_in'));
  assert.ok(lines[0].includes('cobalt/blue'));
});
