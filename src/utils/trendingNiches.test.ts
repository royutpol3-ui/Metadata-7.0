import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildUniquePromptDirectives,
  extractGroundedSources,
  extractJsonBlockFromText,
  getWindowEndDateIso,
  getWindowStartDateIso,
  parseNicheAssetType,
  parseTrendAssetFilter,
  parseTrendWindow,
  sanitizeNichePrompts,
  sanitizeTrendingNiches,
} from './trendingNiches.ts';
import { buildLocalNichePrompts } from './localFallback.ts';

describe('trend parameter parsers', () => {
  it('accepts only 30 or 60 day windows and defaults safely to 30', () => {
    assert.equal(parseTrendWindow(30), 30);
    assert.equal(parseTrendWindow('60'), 60);
    assert.equal(parseTrendWindow(180), 30);
    assert.equal(parseTrendWindow(90), 30);
    assert.equal(parseTrendWindow(undefined), 30);
  });

  it('normalizes asset filter and prompt medium safely', () => {
    assert.equal(parseTrendAssetFilter('vector'), 'vector');
    assert.equal(parseTrendAssetFilter('video'), 'video');
    assert.equal(parseTrendAssetFilter('invalid'), 'all');
    assert.equal(parseNicheAssetType('video'), 'video');
    assert.equal(parseNicheAssetType('unknown'), 'photo');
  });

  it('computes accurate ISO start and upcoming end dates for 30 and 60 days', () => {
    assert.equal(getWindowStartDateIso('2026-12-23', 30), '2026-11-23');
    assert.equal(getWindowStartDateIso('2026-12-23', 60), '2026-10-24');
    assert.equal(getWindowEndDateIso('2026-12-29', 30), '2027-01-28');
    assert.equal(getWindowEndDateIso('2026-12-29', 60), '2027-02-27');
  });
});

describe('extractJsonBlockFromText', () => {
  it('extracts JSON from markdown code fences and surrounding prose', () => {
    const fenced = 'Here is the analysis:\n```json\n{"marketSummary":"ok","niches":[]}\n```\nDone.';
    assert.equal(extractJsonBlockFromText(fenced), '{"marketSummary":"ok","niches":[]}');

    const prose = 'Results below: {"a": 1, "b": {"c": "hello}world"}} end.';
    assert.equal(extractJsonBlockFromText(prose), '{"a": 1, "b": {"c": "hello}world"}}');
  });
});

describe('sanitizeTrendingNiches', () => {
  it('deduplicates niche names, normalizes enums, asset types, and seed keywords', () => {
    const niches = sanitizeTrendingNiches([
      {
        name: 'Minimalist AI Workspace Flatlay',
        nameBn: 'মিনিমালিস্ট এআই ওয়ার্কস্পেস ফ্ল্যাটলে',
        category: 'Technology',
        demandLevel: 'fast rising',
        competitionLevel: 'Low',
        bestAssetTypes: ['photo', 'Video footage', 'vector'],
        marketSignal: 'ব্যবসায়িক ব্লগ ও সাইটে চাহিদা বাড়ছে',
        keywords: ['ai workspace', 'minimal desk', 'AI Workspace', 'laptop', 'remote work', 'tech', 'extra'],
      },
      {
        name: 'minimalist ai workspace flatlay', // duplicate
        category: 'Tech',
      },
      {
        name: 'x', // too short
      },
    ]);

    assert.equal(niches.length, 1);
    assert.equal(niches[0].demandLevel, 'rising');
    assert.equal(niches[0].competitionLevel, 'low');
    assert.deepEqual(niches[0].bestAssetTypes, ['photo', 'video', 'vector']);
    assert.equal(niches[0].keywords.length, 6);
    assert.equal(niches[0].keywords[0], 'ai workspace');
  });

  it('strictly caps sanitized niches to 5 by default', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      name: `Trending Stock Concept ${i + 1}`,
      category: 'Business',
    }));
    const niches = sanitizeTrendingNiches(many);
    assert.equal(niches.length, 5);
  });
});

describe('sanitizeNichePrompts', () => {
  it('keeps at most 5 unique prompts, normalizes aspect ratio, and strips short junk', () => {
    const raw = [
      { title: 'Too short', prompt: 'short prompt' },
      ...Array.from({ length: 6 }, (_, i) => ({
        title: `Concept ${i + 1}`,
        prompt: `Editorial commercial scene number ${i + 1} showing sunlit modern renewable energy workspace with clean copy space`,
        styleNote: 'Natural daylight',
        aspectRatio: i === 0 ? 'invalid' : '16:9',
      })),
    ];

    const out = sanitizeNichePrompts(raw, 'video', 5);
    assert.equal(out.length, 5);
    assert.equal(out[0].aspectRatio, '16:9');
    assert.equal(out[0].assetType, 'video');
  });
});

describe('extractGroundedSources', () => {
  it('extracts unique http/https url_citation entries and ignores unsafe schemes', () => {
    const mockInteraction = {
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: 'Trend summary',
              annotations: [
                { type: 'url_citation', url: 'https://blog.adobe.com/trends', title: 'Adobe Trends' },
                { type: 'url_citation', url: 'https://blog.adobe.com/trends', title: 'Dup' },
                { type: 'url_citation', url: 'javascript:alert(1)', title: 'Bad' },
                { type: 'url_citation', url: 'https://www.shutterstock.com/blog/trends', title: 'Shutterstock' },
              ],
            },
          ],
        },
      ],
    };

    const sources = extractGroundedSources(mockInteraction, 6);
    assert.deepEqual(sources, [
      { url: 'https://blog.adobe.com/trends', title: 'Adobe Trends' },
      { url: 'https://www.shutterstock.com/blog/trends', title: 'Shutterstock' },
    ]);
  });
});

describe('per-user unique prompt diversification', () => {
  it('assigns 5 distinct creative blueprints inside a batch and differs across different users', () => {
    const userA = buildUniquePromptDirectives({
      seedStr: 'user-alpha|Sustainable Packaging|photo',
      assetType: 'photo',
      nonce: 12345,
      count: 5,
    });
    const userB = buildUniquePromptDirectives({
      seedStr: 'user-beta|Sustainable Packaging|photo',
      assetType: 'photo',
      nonce: 12345,
      count: 5,
    });

    assert.notEqual(userA.seed, userB.seed);
    assert.equal(new Set(userA.directives.map((d) => d.angle)).size, 5);
    assert.equal(new Set(userA.directives.map((d) => d.palette)).size, 5);
    assert.equal(new Set(userA.directives.map((d) => d.lighting)).size, 5);
    assert.equal(new Set(userA.directives.map((d) => d.setting)).size, 5);

    const sameOrderAngles = userA.directives.every(
      (d, idx) => d.angle === userB.directives[idx].angle
    );
    assert.equal(sameOrderAngles, false);
  });

  it('produces genuinely different fallback prompts for two different users on the exact same niche', () => {
    const promptsA = buildLocalNichePrompts({
      nicheName: 'Sustainable Zero-Waste Packaging',
      keywords: ['kraft paper', 'eco box', 'biodegradable', 'minimal'],
      assetType: 'photo',
      variationNonce: 777,
      userSeed: 'uid-alice-001',
    });
    const promptsB = buildLocalNichePrompts({
      nicheName: 'Sustainable Zero-Waste Packaging',
      keywords: ['kraft paper', 'eco box', 'biodegradable', 'minimal'],
      assetType: 'photo',
      variationNonce: 777,
      userSeed: 'uid-bob-002',
    });

    assert.equal(promptsA.length, 5);
    assert.equal(promptsB.length, 5);
    const setA = new Set(promptsA.map((p) => p.prompt));
    const exactOverlap = promptsB.filter((p) => setA.has(p.prompt)).length;
    assert.equal(exactOverlap, 0, 'Different users must not get identical prompts');
  });
});
