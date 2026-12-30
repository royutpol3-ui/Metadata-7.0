import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_CAMERA_PRESETS,
  ALL_EASING_PRESETS,
  ALL_LAYOUT_TEMPLATES,
  ALL_TEXTURE_KINDS,
  ALL_TRANSITION_KINDS,
  computeVariationCameraState,
  CURATED_COLOR_SURFACES,
  evalMotionEasing,
  getContrastRatio,
  type MotionVariationHistoryEntry,
  sanitizeMotionVariationConfig,
  selectContextLayoutTemplate,
  selectUniqueMotionVariation,
  createSeededRng,
} from './motionVariationSystem';

describe('motionVariationSystem', () => {
  it('never repeats the same layout on two consecutive generations across 20 runs', () => {
    const history: MotionVariationHistoryEntry[] = [];
    for (let i = 0; i < 20; i++) {
      const cfg = selectUniqueMotionVariation({
        prompt: 'Modern corporate fintech analytics dashboard promo video',
        seed: 1000 + i * 37,
        history,
      });
      if (history.length > 0) {
        assert.notEqual(cfg.layout, history[0].layout, `Run ${i} repeated layout ${cfg.layout}`);
      }
      history.unshift({
        seed: cfg.seed,
        layout: cfg.layout,
        paletteId: cfg.palette.id,
        motionPreset: cfg.motionPreset,
        texture: cfg.texture,
        cameraPreset: cfg.cameraPreset,
        transition: cfg.transition,
        createdAt: new Date().toISOString(),
      });
    }
    const uniqueLayouts = new Set(history.map((h) => h.layout));
    const uniquePalettes = new Set(history.map((h) => h.paletteId));
    const uniqueEasings = new Set(history.map((h) => h.motionPreset));
    assert.ok(uniqueLayouts.size >= 5, 'Should cycle through almost all layout templates');
    assert.ok(uniquePalettes.size >= 8, 'Should cycle through rich distinct palettes');
    assert.equal(uniqueEasings.size, ALL_EASING_PRESETS.length, 'Should use every easing preset');
  });

  it('maintains WCAG AA readable contrast (>= 4.5:1) on every curated color surface', () => {
    for (const surface of CURATED_COLOR_SURFACES) {
      const ratio = getContrastRatio(surface.surface, surface.textColor);
      assert.ok(
        ratio >= 4.5,
        `Palette ${surface.id} has insufficient contrast ratio: ${ratio.toFixed(2)}`
      );
      assert.ok(surface.contrastRatio >= 4.5);
    }
  });

  it('is deterministic for identical seed & history and avoids repeats for varied contexts', () => {
    const a = selectUniqueMotionVariation({ prompt: 'Compare two phones split screen', seed: 424242 });
    const b = selectUniqueMotionVariation({ prompt: 'Compare two phones split screen', seed: 424242 });
    assert.deepEqual(a, b);

    // Ensure context-aware selection honors Bengali & English keywords while avoiding last layout
    const rng = createSeededRng(7);
    const chosenBento = selectContextLayoutTemplate('ড্যাশবোর্ড চার্ট analytics grid', ['center_hero'], rng);
    assert.ok(ALL_LAYOUT_TEMPLATES.includes(chosenBento));
    assert.notEqual(chosenBento, 'center_hero');
  });

  it('produces valid easing curves and camera transforms for all presets', () => {
    for (const preset of ALL_EASING_PRESETS) {
      assert.equal(evalMotionEasing(preset, 0), 0);
      assert.equal(evalMotionEasing(preset, 1), 1);
      const mid = evalMotionEasing(preset, 0.5);
      assert.ok(Number.isFinite(mid));
    }

    const base = selectUniqueMotionVariation({ prompt: 'Studio promo', seed: 999 });
    for (const camPreset of ALL_CAMERA_PRESETS) {
      const state = computeVariationCameraState({ ...base, cameraPreset: camPreset }, 0.25, 1920, 1080);
      assert.ok(Number.isFinite(state.scale) && state.scale >= 0.9);
      assert.ok(Number.isFinite(state.panX));
      assert.ok(Number.isFinite(state.panY));
      assert.ok(Number.isFinite(state.rollRad));
      assert.ok(state.fgParallax > state.midParallax && state.midParallax > state.bgParallax);
    }

    assert.ok(ALL_TEXTURE_KINDS.length === 5);
    assert.ok(ALL_TRANSITION_KINDS.length === 3);
  });

  it('sanitizes malformed variation configs safely without crashing', () => {
    assert.equal(sanitizeMotionVariationConfig(null), null);
    assert.equal(sanitizeMotionVariationConfig({ layout: 'unknown' }), null);

    const valid = selectUniqueMotionVariation({ prompt: 'বাংলা মোশন ভিডিও', seed: 777 });
    const roundtrip = sanitizeMotionVariationConfig(valid);
    assert.ok(roundtrip);
    assert.equal(roundtrip.layout, valid.layout);
    assert.equal(roundtrip.palette.id, valid.palette.id);
    assert.equal(roundtrip.headlineText, valid.headlineText);
  });
});
