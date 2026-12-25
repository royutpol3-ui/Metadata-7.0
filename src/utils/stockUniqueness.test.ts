import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeMotionScene } from './motionEngine';
import {
  assessStockUniqueness,
  computeDHashFromRgba,
  diversifyMotionScene,
  hammingDistanceHex,
} from './stockUniqueness';

test('computeDHashFromRgba returns deterministic 16-char hex hash', () => {
  const rgba = new Uint8ClampedArray(9 * 8 * 4);
  for (let i = 0; i < 9 * 8; i++) {
    const val = (i % 9) * 28;
    rgba[i * 4] = val;
    rgba[i * 4 + 1] = val;
    rgba[i * 4 + 2] = val;
    rgba[i * 4 + 3] = 255;
  }
  const h = computeDHashFromRgba(rgba);
  assert.equal(h.length, 16);
  assert.equal(hammingDistanceHex(h, h), 0);
});

test('assessStockUniqueness flags identical scene as similar and distinct scene as unique', () => {
  const scene = sanitizeMotionScene({
    title: 'Neon Hex Tunnel',
    archetype: 'tunnel',
    palette: ['#030712', '#a855f7', '#22d3ee'],
  });
  const history = [
    {
      id: 'exp-1',
      title: 'Neon Hex Tunnel',
      archetype: 'tunnel',
      heroSubject: 'none',
      palette: ['#030712', '#a855f7', '#22d3ee'],
      copySpaceSide: 'none',
      dHash: 'ffffffffffffffff',
      exportedAt: '2026-12-20T00:00:00Z',
    },
  ];

  const dup = assessStockUniqueness(scene, 'ffffffffffffffff', history);
  assert.equal(dup.level, 'similar');
  assert.ok(dup.similarityPercent >= 75);

  const different = sanitizeMotionScene({
    title: 'Warm Golden Mandala',
    archetype: 'mandala',
    palette: ['#1c0f02', '#d97706', '#fde047'],
  });
  const uniq = assessStockUniqueness(different, '0011223344556677', history);
  assert.equal(uniq.level, 'unique');
  assert.ok(uniq.uniquenessPercent >= 65);
});

test('diversifyMotionScene changes seed, palette, background angle, and copy-space side', () => {
  const orig = sanitizeMotionScene({
    title: 'Cyber Grid',
    archetype: 'matrix_grid',
    palette: ['#050816', '#0ea5e9', '#a855f7'],
    seed: 1234,
    backgroundAngleDeg: 140,
  });
  const mut = diversifyMotionScene(orig, 987654);
  assert.notEqual(mut.seed, orig.seed);
  assert.notEqual(mut.backgroundAngleDeg, orig.backgroundAngleDeg);
  assert.notDeepEqual(mut.palette, orig.palette);
  assert.equal(typeof mut.layoutVariant, 'number');
  assert.equal(typeof mut.cameraRollDeg, 'number');

  const rotated = diversifyMotionScene(orig, 444555, { rotateArchetype: true });
  assert.notEqual(rotated.archetype, orig.archetype);
});

test('assessStockUniqueness flags matching layoutVariant higher and luxury diversify produces 4-stop palette', () => {
  const base = sanitizeMotionScene({
    title: 'Executive Silk',
    archetype: 'liquid_silk',
    layoutVariant: 2,
    palette: ['#040d1e', '#102a56', '#3b82f6', '#dbeafe'],
  });
  const sameVar = assessStockUniqueness(base, 'aabbccddeeff0011', [
    {
      id: 'r1',
      title: 'Other Silk',
      archetype: 'liquid_silk',
      heroSubject: 'none',
      palette: ['#040d1e', '#102a56', '#3b82f6', '#dbeafe'],
      copySpaceSide: 'none',
      layoutVariant: 2,
      dHash: 'aabbccddeeff0011',
      exportedAt: '2026-12-20T00:00:00Z',
    },
  ]);
  const diffVar = assessStockUniqueness(base, 'aabbccddeeff0011', [
    {
      id: 'r2',
      title: 'Other Silk',
      archetype: 'liquid_silk',
      heroSubject: 'none',
      palette: ['#040d1e', '#102a56', '#3b82f6', '#dbeafe'],
      copySpaceSide: 'none',
      layoutVariant: 5,
      dHash: 'aabbccddeeff0011',
      exportedAt: '2026-12-20T00:00:00Z',
    },
  ]);
  assert.ok(sameVar.similarityPercent > diffVar.similarityPercent);
  assert.ok(sameVar.reasons.includes('একই লেআউট কম্পোজিশন'));

  const lux = diversifyMotionScene(base, 777123, { useLuxuryPalette: true });
  assert.equal(lux.palette.length, 4);
  assert.notDeepEqual(lux.palette, base.palette);
});

