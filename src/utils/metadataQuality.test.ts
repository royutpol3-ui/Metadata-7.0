import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isMeaninglessFilename,
  sanitizeAndRankKeywords,
  sanitizeStockDescription,
  sanitizeStockTitle,
} from './metadataQuality.ts';

describe('isMeaninglessFilename', () => {
  it('flags generic camera, export, WhatsApp, and hash filenames', () => {
    assert.equal(isMeaninglessFilename('IMG_1234.jpg'), true);
    assert.equal(isMeaninglessFilename('DSC_0045.JPG'), true);
    assert.equal(isMeaninglessFilename('VID_20261223_102030.mp4'), true);
    assert.equal(isMeaninglessFilename('WhatsApp Image 2026-12-23 at 1.37.33 PM.jpeg'), true);
    assert.equal(isMeaninglessFilename('Screenshot_125.png'), true);
    assert.equal(isMeaninglessFilename('untitled.png'), true);
    assert.equal(isMeaninglessFilename('a9f3c2d1e4b50987.jpg'), true);
    assert.equal(isMeaninglessFilename('20261223_145022.jpg'), true);
  });

  it('keeps genuinely descriptive filenames', () => {
    assert.equal(isMeaninglessFilename('golden-sunset-beach-palms.jpg'), false);
    assert.equal(isMeaninglessFilename('barista_pouring_latte_art.mp4'), false);
    assert.equal(isMeaninglessFilename('minimal_leaf_logo_vector.eps'), false);
  });
});

describe('sanitizeStockTitle', () => {
  it('removes 4K/HD/royalty-free/stock spam, duplicate words, and trailing punctuation', () => {
    const cleaned = sanitizeStockTitle(
      '  golden  golden retriever running on sunny beach | 4K royalty free stock photo. ',
      75
    );
    assert.equal(cleaned, 'Golden retriever running on sunny beach');
  });

  it('truncates cleanly on word boundary without trailing stop words', () => {
    const cleaned = sanitizeStockTitle(
      'Young businesswoman working carefully on a modern laptop computer in the bright sunlit office',
      60
    );
    assert.ok(cleaned.length <= 60, `Expected <= 60 chars, got ${cleaned.length}: "${cleaned}"`);
    assert.equal(/\b(in|the|of|a|on|with|and|for)$/i.test(cleaned), false);
    assert.equal(/[.,;:\-]$/.test(cleaned), false);
  });
});

describe('sanitizeStockDescription', () => {
  it('falls back to title when raw description is too short', () => {
    const desc = sanitizeStockDescription('nice.', 'Barista pouring steamed milk into ceramic coffee cup', 180);
    assert.equal(desc, 'Barista pouring steamed milk into ceramic coffee cup');
  });
});

describe('sanitizeAndRankKeywords', () => {
  it('prioritizes concrete topKeywords and demotes weak fillers out of Top 5', () => {
    const result = sanitizeAndRankKeywords({
      topKeywords: ['background', 'golden retriever', 'concept', 'running', 'beautiful'],
      keywords: [
        'autumn leaves',
        'city park',
        'morning light',
        'happy dog',
        'pet',
        'nature',
        'outdoor',
        'golden retriever', // dup
        '4k', // spam
        'free download', // spam
        'shutterstock', // brand
        'midjourney', // ai tool
        'vector', // medium conflict for photo
      ],
      title: 'Golden retriever running through autumn leaves in city park',
      assetType: 'photo',
      targetCount: 15,
    });

    assert.deepEqual(result.slice(0, 5), [
      'golden retriever',
      'running',
      'autumn leaves',
      'city park',
      'morning light',
    ]);
    assert.equal(result.includes('4k'), false);
    assert.equal(result.includes('free download'), false);
    assert.equal(result.includes('shutterstock'), false);
    assert.equal(result.includes('midjourney'), false);
    assert.equal(result.includes('vector'), false);
    assert.equal(result.includes('beautiful'), false);
    // Weak fillers like background/concept are kept after Top 5 rather than dropped arbitrarily
    assert.ok(result.indexOf('background') >= 5);
    assert.ok(result.indexOf('concept') >= 5);
  });

  it('prevents photography terms on vector assets and vector/tech terms on video assets', () => {
    const vectorResult = sanitizeAndRankKeywords({
      topKeywords: ['flat icon', 'rocket', 'startup', 'launch', 'spacecraft'],
      keywords: ['photograph', 'dslr', 'raw photo', 'orange', 'minimal', '4k', 'eps10'],
      title: 'Flat rocket launch icon illustration',
      assetType: 'vector',
      targetCount: 15,
    });
    assert.equal(vectorResult.includes('photograph'), false);
    assert.equal(vectorResult.includes('dslr'), false);
    assert.equal(vectorResult.includes('raw photo'), false);
    assert.equal(vectorResult.includes('eps10'), false);

    const videoResult = sanitizeAndRankKeywords({
      topKeywords: ['ocean wave', 'aerial', 'coastline', 'turquoise water', 'foam'],
      keywords: ['4k video', 'hd', 'mp4', 'vector', 'photograph', 'still photo', 'beach', 'summer'],
      title: 'Aerial view of turquoise ocean waves hitting coastline',
      assetType: 'video',
      targetCount: 15,
    });
    assert.equal(videoResult.includes('4k video'), false);
    assert.equal(videoResult.includes('hd'), false);
    assert.equal(videoResult.includes('mp4'), false);
    assert.equal(videoResult.includes('vector'), false);
    assert.equal(videoResult.includes('photograph'), false);
    assert.equal(videoResult.includes('still photo'), false);
  });

  it('removes trivial singular/plural duplicates and respects user banned words', () => {
    const result = sanitizeAndRankKeywords({
      topKeywords: ['apple', 'apples', 'basket', 'orchard', 'harvest'],
      keywords: ['business', 'news', 'glass', 'red fruit', 'nike shoes', 'nike', 'fresh'],
      title: 'Fresh red apples in woven basket at orchard',
      assetType: 'photo',
      bannedList: ['orchard', 'fresh'],
      targetCount: 15,
    });
    assert.equal(result.filter((k) => k === 'apple' || k === 'apples').length, 1);
    assert.equal(result.includes('orchard'), false);
    assert.equal(result.includes('fresh'), false);
    assert.equal(result.includes('nike'), false);
    assert.equal(result.includes('business'), true);
    assert.equal(result.includes('news'), true);
    assert.equal(result.includes('glass'), true);
  });

  it('backfills Top 5 gracefully when asset genuinely has mostly abstract/filler terms', () => {
    const result = sanitizeAndRankKeywords({
      topKeywords: ['background', 'abstract', 'modern', 'gradient', 'blue'],
      keywords: ['wave', 'glow'],
      title: 'Abstract modern blue gradient wave background',
      assetType: 'video',
      targetCount: 10,
    });
    assert.equal(result.slice(0, 5).includes('gradient'), true);
    assert.equal(result.slice(0, 5).includes('blue'), true);
    assert.equal(result.slice(0, 5).includes('wave'), true);
    assert.equal(result.slice(0, 5).includes('glow'), true);
    assert.equal(result.slice(0, 5).length, 5);
  });

  it('deduplicates flowers/leaves/trees, blocks 3-word banned phrases, rejects spam phrases & alphanumeric junk, and preserves valid terms like stock market / gluten free / 3d', () => {
    const result = sanitizeAndRankKeywords({
      topKeywords: ['flower', 'flowers', 'leaf', 'leaves', 'tree', 'trees'],
      keywords: [
        'nike running shoes',
        'octane render',
        'best quality',
        '1080p video',
        'stock footage',
        'freebie',
        'a1',
        '12px',
        '16x9',
        'v2',
        '3d',
        'stock market',
        'gluten free',
        'photographic', // should be blocked for vector even if title says "photo"
        'garden',
        'botanical',
      ],
      title: 'Minimal photo-inspired garden botanical illustration',
      assetType: 'vector',
      bannedList: ['nike'],
      targetCount: 20,
    });

    assert.equal(result.filter((k) => k === 'flower' || k === 'flowers').length, 1);
    assert.equal(result.filter((k) => k === 'leaf' || k === 'leaves').length, 1);
    assert.equal(result.filter((k) => k === 'tree' || k === 'trees').length, 1);
    assert.equal(result.includes('nike running shoes'), false);
    assert.equal(result.includes('octane render'), false);
    assert.equal(result.includes('best quality'), false);
    assert.equal(result.includes('1080p video'), false);
    assert.equal(result.includes('stock footage'), false);
    assert.equal(result.includes('freebie'), false);
    assert.equal(result.includes('a1'), false);
    assert.equal(result.includes('12px'), false);
    assert.equal(result.includes('16x9'), false);
    assert.equal(result.includes('v2'), false);
    assert.equal(result.includes('photographic'), false);
    assert.equal(result.includes('3d'), true);
    assert.equal(result.includes('stock market'), true);
    assert.equal(result.includes('gluten free'), true);
  });

  it('normalizes ALL-CAPS titles preserving acronyms and removes stray commas after stripping inline spam', () => {
    assert.equal(
      sanitizeStockTitle('MODERN 3D AI ELECTRIC EV CHARGING STATION AT NIGHT', 80),
      'Modern 3D AI electric EV charging station at night'
    );
    assert.equal(
      sanitizeStockTitle('Sunset beach, 4K, royalty free, palm trees - Adobe Stock', 80),
      'Sunset beach, palm trees'
    );
    assert.equal(
      sanitizeStockTitle('Ceramic coffee mug on oak table, ultra realistic octane render', 80),
      'Ceramic coffee mug on oak table'
    );
  });
});
