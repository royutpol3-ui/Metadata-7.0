import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COPYRIGHT_SAFE_CLAUSE,
  ensureCopyrightSafePrompt,
  enhanceStockPrompt,
  hasFullCopyrightSafety,
} from './promptSafety.ts';
import { buildLocalNichePrompts, buildLocalReversePrompts } from './localFallback.ts';
import { sanitizeNichePrompts } from './trendingNiches.ts';

describe('promptSafety copyright enforcement', () => {
  it('appends full copyright safety clause when missing', () => {
    const out = ensureCopyrightSafePrompt('Minimalist ceramic vase on oak desk in morning light.');
    assert.equal(hasFullCopyrightSafety(out), true);
    assert.match(out, /no human faces/i);
    assert.match(out, /no identifiable people/i);
    assert.match(out, /no brands/i);
    assert.match(out, /no logos/i);
    assert.match(out, /no trademarks/i);
    assert.match(out, /no copyrighted characters/i);
    assert.match(out, /no watermarks/i);
    assert.match(out, /no readable text/i);
  });

  it('is idempotent and never duplicates clauses', () => {
    const first = ensureCopyrightSafePrompt('Clean workspace desk with coffee mug and notebook.');
    const second = ensureCopyrightSafePrompt(first);
    assert.equal(first, second);
    const matches = second.match(/no human faces/gi) || [];
    assert.equal(matches.length, 1);
  });

  it('adds only missing categories when partially specified', () => {
    const partial = 'Flat vector desk scene, no logos, no watermarks, no readable text.';
    const out = ensureCopyrightSafePrompt(partial);
    assert.equal(hasFullCopyrightSafety(out), true);
    assert.equal((out.match(/no logos/gi) || []).length, 1);
    assert.equal((out.match(/no watermarks/gi) || []).length, 1);
    assert.match(out, /no human faces/i);
    assert.match(out, /no brands/i);
    assert.match(out, /no trademarks/i);
    assert.match(out, /no copyrighted characters/i);
  });

  it('never truncates copyright restriction clause on long prompts', () => {
    const longPrompt = Array(160).fill('minimalist sunlit ceramic architecture composition').join(' ');
    const out = ensureCopyrightSafePrompt(longPrompt, 600);
    assert.ok(out.length <= 600);
    assert.equal(hasFullCopyrightSafety(out), true);
    assert.ok(out.endsWith(COPYRIGHT_SAFE_CLAUSE));
  });

  it('returns empty string for empty input', () => {
    assert.equal(ensureCopyrightSafePrompt('   '), '');
    assert.equal(enhanceStockPrompt(''), '');
  });
});

describe('enhanceStockPrompt quality upgrades', () => {
  it('adds sharp artifact-free quality rules tailored to photo, vector, and video', () => {
    const photo = enhanceStockPrompt('Modern wooden cafe desk with ceramic cup and plant', 'photo');
    assert.equal(hasFullCopyrightSafety(photo), true);
    assert.match(photo, /tack-sharp focus/i);
    assert.match(photo, /zero noise/i);

    const vector = enhanceStockPrompt('Eco recycling leaf emblem set on clean layout', 'vector');
    assert.equal(hasFullCopyrightSafety(vector), true);
    assert.match(vector, /scalable vector paths/i);
    assert.match(vector, /zero raster artifacts/i);

    const video = enhanceStockPrompt('Slow camera push over sunlit stone terrace at dawn', 'video');
    assert.equal(hasFullCopyrightSafety(video), true);
    assert.match(video, /stable smooth camera motion/i);
    assert.match(video, /zero flicker/i);
  });

  it('enforces copyright safety and crisp quality across local fallbacks and sanitizer', () => {
    const rev = buildLocalReversePrompts({
      visual: {
        width: 1200,
        height: 800,
        aspectRatio: '3:2',
        orientation: 'landscape',
        dominantHexes: ['#1e3250', '#e6d8c3'],
        colorNames: ['navy blue', 'warm beige'],
        brightnessMood: 'bright airy',
        contrastLevel: 'high contrast',
        colorTemp: 'warm golden',
        saturationMood: 'muted minimalist',
      },
      filename: 'modern_desk_setup.jpg',
      aspectRatio: '3:2',
      detailLevel: 'detailed',
    });
    assert.equal(hasFullCopyrightSafety(rev.googleFlow), true);
    assert.equal(hasFullCopyrightSafety(rev.adobeFirefly), true);

    const nichePrompts = buildLocalNichePrompts({
      nicheName: 'Zero-Waste Kraft Packaging',
      keywords: ['eco box', 'minimal'],
      assetType: 'photo',
      userSeed: 'test-user',
      variationNonce: 42,
    });
    assert.equal(nichePrompts.length, 5);
    for (const p of nichePrompts) {
      assert.equal(hasFullCopyrightSafety(p.prompt), true);
      assert.match(p.prompt, /tack-sharp/i);
      assert.doesNotMatch(p.prompt, /film grain/i);
    }

    const sanitized = sanitizeNichePrompts(
      [
        {
          title: 'Clean Eco Setup',
          prompt: 'Minimal kraft paper box resting on bright travertine marble surface with morning shadow',
          aspectRatio: '3:2',
        },
      ],
      'photo',
      5
    );
    assert.equal(sanitized.length, 1);
    assert.equal(hasFullCopyrightSafety(sanitized[0].prompt), true);
    assert.match(sanitized[0].prompt, /tack-sharp/i);
  });
});
