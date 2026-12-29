import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inspectEpsBytes } from './epsInspector';
import { evaluateRgbaPixelQuality } from './imageQualityCheck';
import {
  buildRejectionReportCsv,
  buildRiskFixPrompt,
  calculateMegapixels,
  computeDHashFromRgbaLite,
  DEFAULT_VECTOR_CHECKLIST,
  evaluateRejectionEntry,
  findClosestBatchSimilar,
  formatAspectRatioLabel,
  getRiskTier,
  hammingDistanceHexLite,
  parseMetadataCsvForChecker,
  resolveSimilarContentAssessment,
  RISK_PROMPT_THRESHOLD,
} from './rejectionChecker';

describe('rejectionChecker', () => {
  it('flags clean Adobe Stock photo as Safe to Submit (0–25)', () => {
    const res = evaluateRejectionEntry({
      id: '1',
      filename: 'minimalist_ceramic_coffee_mug_morning_light.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 3_200_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Minimalist white ceramic coffee mug on warm oak table in morning sunlight',
      keywords:
        'coffee, mug, ceramic, minimalist, morning, sunlight, oak, table, beverage, cafe, warm, cozy, cup, breakfast, wooden, lifestyle, interior, shadow, drink, espresso, latte, studio, clean, simple, peaceful, modern, aesthetic',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(res.riskTier, 'safe');
    assert.equal(res.riskScore, 0);
    assert.equal(res.issues.length, 0);
    assert.equal(buildRiskFixPrompt(res, 0), null);
    assert.equal(calculateMegapixels(4000, 2667), 10.67);
  });

  it('flags low MP, trademark brands, duplicates, spam, and excessive keywords', () => {
    const manyKws = Array.from({ length: 52 }, (_, i) => `term${i}`).join(', ');
    const res = evaluateRejectionEntry({
      id: '2',
      filename: 'IMG_1023.jpg',
      width: 1200,
      height: 800,
      fileSizeBytes: 1_500_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Nike iPhone shoes',
      keywords: `${manyKws}, term1, 4k, hd, coca-cola, gucci, ferrari`,
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: true,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(res.riskTier, 'high');
    assert.ok(res.riskScore >= 61);
    const ids = res.issues.map((i) => i.id);
    assert.ok(ids.includes('tech-low-mp'));
    assert.ok(ids.includes('title-short'));
    assert.ok(ids.includes('kw-excessive'));
    assert.ok(ids.includes('kw-duplicates'));
    assert.ok(ids.includes('kw-spam'));
    assert.ok(ids.includes('ip-trademark'));
    assert.ok(ids.includes('ai-disclosure-missing'));

    const fix0 = buildRiskFixPrompt(res, 0);
    const fix1 = buildRiskFixPrompt(res, 1);
    assert.ok(fix0 && fix1);
    assert.equal(fix0.source, 'auto');
    assert.equal(/nike|iphone|coca-cola|gucci|ferrari/i.test(fix0.prompt), false);
    assert.notEqual(fix0.prompt, fix1.prompt);
  });

  it('accepts 10x3 and 10x4 panoramic vector icon pack sizes without aspect ratio warning', () => {
    assert.equal(formatAspectRatioLabel(7500, 2500), '3:1 (10×3 Pack)');
    assert.equal(formatAspectRatioLabel(5000, 3000), '5:3');
    const pack = evaluateRejectionEntry({
      id: '3',
      filename: 'eco_energy_vector_icon_pack.png',
      width: 7500,
      height: 2500,
      fileSizeBytes: 2_100_000,
      format: 'png',
      mimeType: 'image/png',
      title: 'Set of thirty minimalist eco energy outline vector icons on white background',
      keywords:
        'eco, energy, icon, set, pack, outline, green, solar, wind, recycling, leaf, clean, power, sustainable, ecology, symbol, glyph, collection, bundle, minimal, line, flat, editable, grid, nature, electricity, badge, environment',
      platform: 'adobe',
      assetType: 'vector_pack',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: {
        pathsExpanded: true,
        noRasterElements: true,
        cleanCopySpace: true,
        eps10Compatible: true,
      },
    });
    assert.equal(pack.riskTier, 'safe');
    assert.equal(pack.issues.some((i) => i.id === 'tech-aspect-ratio'), false);
    assert.equal(pack.issues.some((i) => i.id === 'vector-checklist-incomplete'), false);
    assert.equal(buildRiskFixPrompt(pack, 0), null);
  });

  it('prefers AI Vision alternativePrompt on variation 0 for at-risk files', () => {
    const risky = evaluateRejectionEntry({
      id: '3b',
      filename: 'hand_holding_cup.jpg',
      width: 1200,
      height: 800,
      fileSizeBytes: 1_000_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Close up hand holding coffee cup',
      keywords: 'coffee, cup, hand, morning',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
      aiScan: {
        checkedAt: '2026-12-28T00:00:00.000Z',
        summary: 'Extra finger detected.',
        artifactRisk: 'high',
        artifactsFound: ['Distorted hand anatomy'],
        visibleBrandsOrCharacters: [],
        textQualityIssues: [],
        metadataMismatch: [],
        suggestedFixes: ['Regenerate without close-up hands.'],
        scoreAdjustment: 35,
        alternativePrompt: 'Overhead studio shot of a plain ceramic coffee cup on stone table, no hands, soft daylight.',
      },
    });
    const p0 = buildRiskFixPrompt(risky, 0);
    const p1 = buildRiskFixPrompt(risky, 1);
    assert.equal(p0?.source, 'ai');
    assert.equal(p0?.prompt, 'Overhead studio shot of a plain ceramic coffee cup on stone table, no hands, soft daylight.');
    assert.equal(p1?.source, 'auto');
  });

  it('warns high risk for Generative AI on Shutterstock', () => {
    const res = evaluateRejectionEntry({
      id: '4',
      filename: 'sunset_beach_ai_render.jpg',
      width: 4000,
      height: 3000,
      fileSizeBytes: 4_000_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Golden hour tropical beach sunset with gentle turquoise ocean waves and palm trees',
      keywords:
        'beach, sunset, ocean, waves, tropical, palm, golden, hour, nature, travel, coast, paradise, vacation, sea, sand, sky, horizon, reflection, calm, summer, island, water, peaceful, dusk, shoreline',
      platform: 'shutterstock',
      assetType: 'photo_ai',
      containsGenerativeAI: true,
      aiDisclosedConfirmed: true,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(res.riskTier, 'high');
    assert.ok(res.issues.some((i) => i.id === 'ai-platform-disallowed'));
  });

  it('parses both Adobe comma CSV and Freepik semicolon CSV accurately', () => {
    const adobeRows = parseMetadataCsvForChecker(
      '\uFEFFFilename,Title,Keywords,Category\n"hero_01.jpg","Clean studio desk setup","desk, office, laptop",3'
    );
    assert.equal(adobeRows.length, 1);
    assert.equal(adobeRows[0].filename, 'hero_01.jpg');
    assert.equal(adobeRows[0].keywords, 'desk, office, laptop');

    const freepikRows = parseMetadataCsvForChecker(
      'File name;Title;Keywords;Prompt\nicon_pack.png;Flat business icons set;icon, business, vector;clean flat'
    );
    assert.equal(freepikRows.length, 1);
    assert.equal(freepikRows[0].filename, 'icon_pack.png');
    assert.equal(freepikRows[0].title, 'Flat business icons set');
  });

  it('exports valid escaped audit CSV report and maps risk tiers correctly', () => {
    assert.equal(getRiskTier(0), 'safe');
    assert.equal(getRiskTier(25), 'safe');
    assert.equal(getRiskTier(26), 'review');
    assert.equal(getRiskTier(60), 'review');
    assert.equal(getRiskTier(61), 'high');
    assert.equal(getRiskTier(100), 'high');

    const entry = evaluateRejectionEntry({
      id: '5',
      filename: 'test_asset.jpg',
      width: 3000,
      height: 2000,
      fileSizeBytes: 2_500_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Clean workspace with laptop and notebook',
      keywords: 'workspace, laptop, notebook, desk, office, minimal, study, modern, coffee',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    const csv = buildRejectionReportCsv([entry]);
    assert.ok(csv.startsWith('Filename,Platform,Asset Type,'));
    assert.ok(csv.includes('Fix Prompt (50-100% Risk Only)'));
    assert.ok(csv.includes('test_asset.jpg'));
    assert.ok(csv.includes('Safe to Submit'));
  });

  it('gives zero false-positive penalty when Title and Keywords are blank', () => {
    const cleanDrop = evaluateRejectionEntry({
      id: 'blank-1',
      filename: 'modern_workspace_scene.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 2_800_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(cleanDrop.metadataProvided, false);
    assert.equal(cleanDrop.riskScore, 0);
    assert.equal(cleanDrop.riskTier, 'safe');
    assert.equal(cleanDrop.issues.length, 0);
    assert.equal(buildRiskFixPrompt(cleanDrop, 0), null);
  });

  it('strictly shows fix prompt only at 50-100% riskScore threshold', () => {
    assert.equal(RISK_PROMPT_THRESHOLD, 50);

    const borderLow = evaluateRejectionEntry({
      id: 'thresh-low',
      filename: 'clean_coffee_table.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 2_500_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Coffee table with cup',
      keywords: 'coffee, table, cup, morning',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    // short title (14) + too few keywords (16) = 30 (< 50)
    assert.ok(borderLow.riskScore > 0 && borderLow.riskScore < 50);
    assert.equal(buildRiskFixPrompt(borderLow, 0), null);

    const lowMp = evaluateRejectionEntry({
      id: 'thresh-high',
      filename: 'small_thumbnail_photo.jpg',
      width: 1000,
      height: 800,
      fileSizeBytes: 350_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.ok(lowMp.riskScore >= 50);
    const fix = buildRiskFixPrompt(lowMp, 0);
    assert.ok(fix !== null);
    assert.ok(fix.prompt.length > 40);
  });

  it('validates video format, resolution, and duration accurately', () => {
    const cleanVideo = evaluateRejectionEntry({
      id: 'vid-ok',
      filename: 'ocean_waves_aerial_loop.mp4',
      width: 1920,
      height: 1080,
      durationSec: 12,
      fileSizeBytes: 28_000_000,
      format: 'mp4',
      mimeType: 'video/mp4',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'video',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(cleanVideo.riskScore, 0);
    assert.equal(cleanVideo.riskTier, 'safe');
    assert.equal(buildRiskFixPrompt(cleanVideo, 0), null);

    const badVideo = evaluateRejectionEntry({
      id: 'vid-bad',
      filename: 'short_clip.webm',
      width: 854,
      height: 480,
      durationSec: 3,
      fileSizeBytes: 2_000_000,
      format: 'webm',
      mimeType: 'video/webm',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'video',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
    });
    assert.equal(badVideo.riskTier, 'high');
    assert.ok(badVideo.riskScore >= 50);
    const ids = badVideo.issues.map((i) => i.id);
    assert.ok(ids.includes('video-format-unsupported'));
    assert.ok(ids.includes('video-low-res'));
    assert.ok(ids.includes('video-too-short'));
  });

  it('integrates real EPS inspection with zero false positives on clean EPS 10', () => {
    const cleanEpsText = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      '%%Creator: Adobe Illustrator(R) 10.0',
      '%%BoundingBox: 0 0 1920 1080',
      '%%HiResBoundingBox: 0 0 1920 1080',
      '%%LanguageLevel: 2',
      '%%EndComments',
      '%%BeginProlog',
      '/f { findfont } def /img { image } def',
      '%%EndProlog',
      '%%Page: 1 1',
      '0.1 0.5 0.3 setrgbcolor',
      '10 10 m 100 10 l 100 100 l f',
      '%%EOF',
    ].join('\n');
    const cleanBytes = new TextEncoder().encode(cleanEpsText);
    const epsRes = inspectEpsBytes(cleanBytes, cleanBytes.byteLength);

    const entry = evaluateRejectionEntry({
      id: 'eps-clean',
      filename: 'minimal_eco_icon_pack.eps',
      width: 1920,
      height: 1080,
      fileSizeBytes: cleanBytes.byteLength,
      format: 'eps',
      mimeType: 'application/postscript',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'vector_pack',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
      epsInspection: epsRes,
    });
    assert.equal(entry.riskScore, 0);
    assert.equal(entry.riskTier, 'safe');
    assert.equal(entry.issues.length, 0);
    assert.equal(buildRiskFixPrompt(entry, 0), null);
  });

  it('catches blurry/low-contrast pixels and underexposed frames locally', () => {
    // 32x32 dark flat/washed gradient buffer (low sharpness + underexposed)
    const w = 32;
    const h = 32;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const v = Math.round((x / w) * 30);
        buf[i] = v;
        buf[i + 1] = v;
        buf[i + 2] = v;
        buf[i + 3] = 255;
      }
    }
    const pq = evaluateRgbaPixelQuality(buf, w, h);
    assert.ok(pq.issues.some((i) => i.id === 'pixel-flat-contrast'));
    assert.ok(pq.issues.length >= 1);

    const entry = evaluateRejectionEntry({
      id: 'pq-1',
      filename: 'blurry_dark_shot.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 2_000_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: false,
      aiDisclosedConfirmed: false,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
      pixelQuality: pq,
      checked: true,
    });
    assert.ok(entry.riskScore > 0);
    assert.ok(entry.issues.some((i) => i.id === 'pixel-flat-contrast'));
  });

  it('respects AI likely_reject verdict, release risks, and 0-90 visual score cap', () => {
    const entry = evaluateRejectionEntry({
      id: 'ai-strict',
      filename: 'portrait_ai_scene.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 3_000_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: 'Businesswoman smiling in bright office holding tablet',
      keywords: 'business, woman, office, tablet, smiling, work, corporate, portrait',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: true,
      aiDisclosedConfirmed: true,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
      checked: true,
      aiVisionStatus: 'verified',
      aiScan: {
        checkedAt: '2026-12-28T00:00:00.000Z',
        summary: 'Extra finger on tablet edge and recognizable face without release.',
        verdict: 'likely_reject',
        artifactRisk: 'high',
        artifactsFound: ['Six fingers visible on right hand holding tablet'],
        visibleBrandsOrCharacters: [],
        textQualityIssues: [],
        releaseRisks: ['Recognizable human face requires model release'],
        metadataMismatch: [],
        suggestedFixes: ['Regenerate without close-up hands on screen.'],
        scoreAdjustment: 78,
        alternativePrompt: 'Clean over-the-shoulder commercial shot of minimalist office desk with blank tablet and sunlit coffee cup, natural lighting, no distorted hands, generous copy space.',
      },
    });
    assert.equal(entry.riskTier, 'high');
    assert.ok(entry.riskScore >= 78);
    assert.ok(entry.issues.some((i) => i.id === 'ai-vision-release'));
    const fix = buildRiskFixPrompt(entry, 0);
    assert.equal(fix?.source, 'ai');
    assert.ok(fix?.prompt.includes('over-the-shoulder'));
  });

  it('computes deterministic 64-bit dHash and detects near-duplicate images in same batch', () => {
    const makeGradientRgba = (flip = false) => {
      const w = 9;
      const h = 8;
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const v = flip ? (w - 1 - x) * 28 : x * 28;
          rgba[i] = v;
          rgba[i + 1] = v;
          rgba[i + 2] = v;
          rgba[i + 3] = 255;
        }
      }
      return rgba;
    };

    const h1 = computeDHashFromRgbaLite(makeGradientRgba(false), 9, 8);
    const h2 = computeDHashFromRgbaLite(makeGradientRgba(false), 9, 8);
    const hFlip = computeDHashFromRgbaLite(makeGradientRgba(true), 9, 8);
    assert.equal(h1.length, 16);
    assert.equal(h1, h2);
    assert.equal(hammingDistanceHexLite(h1, h2), 0);
    assert.equal(hammingDistanceHexLite(h1, hFlip), 64);

    const makeEntry = (id: string, filename: string, dHash: string) =>
      evaluateRejectionEntry({
        id,
        filename,
        width: 4000,
        height: 2667,
        fileSizeBytes: 2_500_000,
        format: 'jpg',
        mimeType: 'image/jpeg',
        title: '',
        keywords: '',
        platform: 'adobe',
        assetType: 'photo_ai',
        containsGenerativeAI: false,
        aiDisclosedConfirmed: false,
        vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
        dHash,
      });

    const a = makeEntry('a', 'coffee_v1.jpg', '0123456789abcdef');
    const bNear = makeEntry('b', 'coffee_v2.jpg', '0123456789abcdee');
    const cFar = makeEntry('c', 'mountain.jpg', 'fedcba9876543210');

    const match = findClosestBatchSimilar(a, [a, bNear, cFar]);
    assert.ok(match);
    assert.equal(match.filename, 'coffee_v2.jpg');
    assert.ok(match.matchPercent >= 95);
    assert.equal(findClosestBatchSimilar(cFar, [a, bNear, cFar]), null);
  });

  it('resolves similar content likelihood from AI scan and boosts when batch duplicate exists', () => {
    const baseEntry = evaluateRejectionEntry({
      id: 'sim-1',
      filename: 'sunset_beach_01.jpg',
      width: 4000,
      height: 2667,
      fileSizeBytes: 2_500_000,
      format: 'jpg',
      mimeType: 'image/jpeg',
      title: '',
      keywords: '',
      platform: 'adobe',
      assetType: 'photo_ai',
      containsGenerativeAI: true,
      aiDisclosedConfirmed: true,
      vectorChecklist: DEFAULT_VECTOR_CHECKLIST,
      checked: true,
    });

    assert.equal(resolveSimilarContentAssessment(baseEntry, null), null);

    const withAiLow = {
      ...baseEntry,
      aiScan: {
        checkedAt: '2026-12-29T00:00:00.000Z',
        summary: 'Unique editorial framing.',
        artifactRisk: 'low' as const,
        artifactsFound: [],
        visibleBrandsOrCharacters: [],
        textQualityIssues: [],
        metadataMismatch: [],
        suggestedFixes: [],
        scoreAdjustment: 0,
        similarContentRisk: {
          likelihood: 'low' as const,
          percent: 22,
          reason: 'Uncommon angle and lighting setup.',
          tip: 'Keep distinct props for future series.',
        },
      },
    };
    const lowRes = resolveSimilarContentAssessment(withAiLow, null);
    assert.equal(lowRes?.likelihood, 'low');
    assert.equal(lowRes?.percent, 22);
    assert.equal(lowRes?.batchDuplicate, null);

    const boosted = resolveSimilarContentAssessment(withAiLow, {
      filename: 'sunset_beach_02.jpg',
      matchPercent: 89,
    });
    assert.equal(boosted?.likelihood, 'high');
    assert.equal(boosted?.percent, 89);
    assert.equal(boosted?.batchDuplicate?.filename, 'sunset_beach_02.jpg');

    const dupOnly = resolveSimilarContentAssessment(baseEntry, {
      filename: 'sunset_beach_02.jpg',
      matchPercent: 84,
    });
    assert.equal(dupOnly?.likelihood, 'high');
    assert.equal(dupOnly?.percent, 84);
    assert.equal(dupOnly?.batchDuplicate?.filename, 'sunset_beach_02.jpg');
  });
});
