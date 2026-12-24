import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLocalNichePrompts,
  buildLocalReversePrompts,
  buildLocalStockMetadata,
  buildLocalTrendingNiches,
  closestNamedColor,
  defaultVisualAnalysis,
  extractFilenameTopicWords,
} from './localFallback.ts';

test('extractFilenameTopicWords keeps meaningful words and skips meaningless camera names', () => {
  assert.deepEqual(extractFilenameTopicWords('IMG_20261224_123456.jpg'), []);
  assert.deepEqual(extractFilenameTopicWords('WhatsApp Image 2026-12-24 at 10.30.jpg'), []);
  const words = extractFilenameTopicWords('Abstract_botanical_canvas_wall_art.jpg');
  assert.ok(words.includes('botanical'));
  assert.ok(words.includes('canvas'));
});

test('closestNamedColor maps RGB accurately to readable stock color names', () => {
  assert.equal(closestNamedColor(5, 150, 105), 'emerald green');
  assert.equal(closestNamedColor(248, 250, 252), 'ivory white');
});

test('buildLocalStockMetadata produces sanitized stock-compliant metadata', () => {
  const meta = buildLocalStockMetadata({
    visual: {
      ...defaultVisualAnalysis(),
      colorNames: ['sage green', 'warm cream', 'earth brown'],
      orientation: 'landscape',
    },
    filename: 'Abstract_botanical_canvas_wall_art.jpg',
    assetType: 'photo',
    maxTitleLength: 70,
    keywordCount: 30,
  });
  assert.ok(meta.title.length > 10 && meta.title.length <= 70);
  assert.ok(meta.description.length > 20);
  assert.equal(meta.keywords.length, 30);
  assert.equal(meta.isIllustration, false);
});

test('buildLocalReversePrompts outputs both Google Flow and Adobe Firefly prompts', () => {
  const out = buildLocalReversePrompts({
    visual: defaultVisualAnalysis(),
    filename: 'Minimal_coffee_desk.jpg',
    aspectRatio: '16:9',
    detailLevel: 'detailed',
  });
  assert.ok(out.googleFlow.includes('coffee'));
  assert.ok(out.adobeFirefly.includes('16:9'));
});

test('buildLocalTrendingNiches filters by window, asset type, and custom topic', () => {
  const all = buildLocalTrendingNiches({ windowDays: 30, assetFilter: 'all' });
  assert.ok(all.niches.length >= 5);
  const videoOnly = buildLocalTrendingNiches({ windowDays: 60, assetFilter: 'video' });
  assert.ok(videoOnly.niches.every((n) => n.bestAssetTypes.includes('video')));
  const custom = buildLocalTrendingNiches({
    windowDays: 30,
    assetFilter: 'photo',
    focusTopic: 'Solar Drone',
  });
  assert.ok(custom.niches[0].name.includes('Solar Drone'));
});

test('buildLocalNichePrompts creates 5 distinct commercial prompts', () => {
  const prompts = buildLocalNichePrompts({
    nicheName: 'Botanical Wall Art',
    keywords: ['botanical', 'sage', 'minimal', 'canvas'],
    assetType: 'vector',
    variationNonce: 42,
  });
  assert.equal(prompts.length, 5);
  const uniqueTitles = new Set(prompts.map((p) => p.title));
  assert.equal(uniqueTitles.size, 5);
});
