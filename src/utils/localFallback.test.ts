import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLocalStockMetadata,
  defaultVisualAnalysis,
  inferMotionFromImageStats,
} from './localFallback';

test('inferMotionFromImageStats detects warm horizontal sunset as landscape with copy space', () => {
  const res = inferMotionFromImageStats({
    avgLum: 132,
    stdLum: 58,
    avgSat: 0.42,
    avgWarm: 38,
    topLum: 175,
    bottomLum: 72,
    centerLum: 140,
    edgeLum: 128,
    gradH: 120,
    gradV: 320,
    gradDiag: 140,
    edgeRatio: 0.14,
    leftBusy: 0.08,
    rightBusy: 0.24,
    focalX: 72,
    focalY: 46,
    greenShare: 0.05,
    blueShare: 0.04,
    redWarmShare: 0.52,
  });

  assert.equal(res.orientationFlow, 'horizontal');
  assert.equal(res.suggestedArchetype, 'landscape');
  assert.equal(res.suggestedCopySpace, 'left');
  assert.equal(res.focalX, 72);
  assert.ok(res.horizonRatio > 0.5);
});

test('inferMotionFromImageStats detects bright radial center on dark bg as tunnel', () => {
  const res = inferMotionFromImageStats({
    avgLum: 56,
    stdLum: 74,
    avgSat: 0.62,
    avgWarm: -24,
    topLum: 48,
    bottomLum: 52,
    centerLum: 178,
    edgeLum: 24,
    gradH: 220,
    gradV: 220,
    gradDiag: 260,
    edgeRatio: 0.28,
    leftBusy: 0.22,
    rightBusy: 0.21,
    focalX: 50,
    focalY: 50,
    greenShare: 0.04,
    blueShare: 0.48,
    redWarmShare: 0.08,
  });

  assert.equal(res.orientationFlow, 'radial');
  assert.equal(res.suggestedArchetype, 'tunnel');
  assert.equal(res.motionEnergy, 'dynamic');
  assert.equal(res.edgeDensity, 'high');
});

test('inferMotionFromImageStats detects dark vertical cool sky-lit streaks as aurora', () => {
  const res = inferMotionFromImageStats({
    avgLum: 62,
    stdLum: 49,
    avgSat: 0.48,
    avgWarm: -28,
    topLum: 86,
    bottomLum: 28,
    centerLum: 70,
    edgeLum: 55,
    gradH: 310,
    gradV: 120,
    gradDiag: 140,
    edgeRatio: 0.13,
    leftBusy: 0.18,
    rightBusy: 0.17,
    focalX: 48,
    focalY: 34,
    greenShare: 0.26,
    blueShare: 0.42,
    redWarmShare: 0.02,
  });

  assert.equal(res.orientationFlow, 'vertical');
  assert.equal(res.suggestedArchetype, 'aurora');
  assert.equal(res.focalY, 34);
});

test('buildLocalStockMetadata generates natural titles and clean relevant keywords without unrelated junk', () => {
  const visual = {
    ...defaultVisualAnalysis(),
    colorNames: ['emerald green', 'slate gray', 'warm cream'],
    edgeDensity: 'high' as const,
    suggestedArchetype: 'geometric' as const,
    suggestedCopySpace: 'none' as const,
    brightnessMood: 'balanced natural' as const,
  };

  const coffeeMeta = buildLocalStockMetadata({
    visual,
    filename: 'espresso_coffee_cup_wooden_table.jpg',
    assetType: 'photo',
    maxTitleLength: 85,
    keywordCount: 30,
  });

  assert.equal(/^[A-Z][a-z]/.test(coffeeMeta.title), true);
  assert.equal(/\bin [A-Z]/.test(coffeeMeta.title), false, `Unexpected title casing: ${coffeeMeta.title}`);
  assert.equal(coffeeMeta.title.includes('composition'), false);
  assert.equal(coffeeMeta.keywords.includes('espresso'), true);
  assert.equal(coffeeMeta.keywords.includes('coffee'), true);
  assert.equal(coffeeMeta.keywords.includes('wallpaper'), false);
  assert.equal(coffeeMeta.keywords.includes('horizon'), false);
  assert.equal(coffeeMeta.keywords.includes('studio'), false);
  assert.equal(coffeeMeta.keywords.includes('obsidian'), false);
  assert.equal(coffeeMeta.keywords.includes('slate'), false);
  assert.equal(coffeeMeta.keywords.includes('copy space'), false);
  assert.equal(coffeeMeta.keywords.includes('green'), true);
  assert.equal(coffeeMeta.adobeCategoryId, 7);
});
