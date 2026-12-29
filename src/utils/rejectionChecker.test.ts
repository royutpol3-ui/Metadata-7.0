import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRejectionReportCsv,
  buildRiskFixPrompt,
  calculateMegapixels,
  DEFAULT_VECTOR_CHECKLIST,
  evaluateRejectionEntry,
  formatAspectRatioLabel,
  getRiskTier,
  parseMetadataCsvForChecker,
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
    assert.ok(csv.includes('Fix Prompt (At-Risk Only)'));
    assert.ok(csv.includes('test_asset.jpg'));
    assert.ok(csv.includes('Safe to Submit'));
  });
});
