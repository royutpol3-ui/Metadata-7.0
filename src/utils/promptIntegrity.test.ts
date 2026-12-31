import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditVectorSceneAgainstPromptSpec,
  buildPromptIntegritySummary,
  buildStrictPromptAdherenceLines,
  enforcePromptLocksOnVectorScene,
  extractPromptIntegritySpec,
  verifyPromptIntegrity,
} from './promptIntegrity.ts';
import {
  buildDiversificationBlueprint,
  buildDiversificationDirectiveLines,
  evaluateAntiSimilarityGate,
  type DiversificationSignatureRecord,
} from './motionDiversifier.ts';
import { sanitizeMotionScene } from './motionEngine.ts';
import type { MotionVectorScene } from './vectorSceneRenderer.ts';

function makeBaseVectorScene(overrides: Partial<MotionVectorScene> = {}): MotionVectorScene {
  return {
    bgType: 'linear',
    bgColors: ['#0f172a', '#1e293b'],
    bgAngleDeg: 180,
    artStyle: '2d_vector',
    cameraMode: 'pan_horizontal',
    cameraDriftX: 20,
    cameraDriftY: 0,
    cameraZoom: 0.03,
    cameraRollDeg: 0,
    mirrorX: false,
    elements: [
      { type: 'sun', x: 50, y: 30, size: 120, fill: '#fbbf24' },
      { type: 'water', x: 0, y: 65, w: 100, h: 35, fill: '#0ea5e9' },
    ],
    ...overrides,
  };
}

test('extractPromptIntegritySpec parses English & Bengali subjects, quantities, colors, clothing, positions, actions, lighting, style, camera, speed', () => {
  const prompt =
    'A cinematic live-action scene of two red lanterns glowing above a calm lake with one person wearing a black coat standing on the left, golden hour lighting, static tripod camera, slow drifting mist';
  const spec = extractPromptIntegritySpec(prompt);

  assert.equal(spec.charCount, prompt.length);
  assert.ok(spec.subjects.includes('lantern'));
  assert.ok(spec.subjects.includes('ocean/water'));
  assert.ok(spec.subjects.includes('person/umbrella'));
  assert.ok(spec.subjects.includes('fog/mist/smoke'));

  assert.ok(spec.quantities.some((q) => q.item === 'lantern' && q.count === 2));
  assert.ok(spec.quantities.some((q) => q.item === 'person' && q.count === 1));

  assert.ok(spec.colors.includes('red'));
  assert.ok(spec.colors.includes('black'));
  assert.ok(spec.clothing.some((c) => c.includes('coat')));
  assert.ok(spec.positions.includes('left'));
  assert.ok(spec.actions.includes('glowing'));
  assert.ok(spec.actions.includes('drifting'));
  assert.ok(spec.lighting.includes('golden hour'));

  assert.equal(spec.style.artStyle, '3d_render');
  assert.equal(spec.style.styleModeHint, 'cinematic_live_action');

  assert.equal(spec.camera.mode, 'static');
  assert.equal(spec.camera.isStatic, true);
  assert.equal(spec.speed.kind, 'static');

  assert.equal(spec.lockedAxes.camera, true);
  assert.equal(spec.lockedAxes.style, true);
  assert.equal(spec.lockedAxes.lighting, true);
  assert.equal(spec.lockedAxes.color, true);
  assert.equal(spec.lockedAxes.framing, true);
  assert.equal(spec.lockedAxes.speed, true);

  // Bengali quantities & camera
  const bnSpec = extractPromptIntegritySpec('তিনটি লাল ফানুস এবং একটি নৌকা, বাম পাশে স্থির ক্যামেরা, সোনালি আলো');
  assert.ok(bnSpec.quantities.some((q) => q.item === 'lantern' && q.count === 3));
  assert.ok(bnSpec.quantities.some((q) => q.item === 'boat' && q.count === 1));
  assert.ok(bnSpec.colors.includes('লাল'));
  assert.ok(bnSpec.positions.includes('left'));
  assert.equal(bnSpec.camera.mode, 'static');
  assert.equal(bnSpec.camera.isStatic, true);
  assert.ok(bnSpec.lighting.some((l) => l.includes('সোনালি আলো')));
});

test('extractPromptIntegritySpec parses directional camera movements & forbidden elements', () => {
  const spaceSpec = extractPromptIntegritySpec('Deep space nebula with stars, slow pan left, no people, no rain');
  assert.equal(spaceSpec.camera.mode, 'pan_horizontal');
  assert.equal(spaceSpec.camera.directionX, -1);
  assert.equal(spaceSpec.speed.kind, 'slow');
  assert.equal(spaceSpec.lockedAxes.motionDirection, true);
  assert.ok(spaceSpec.forbiddenElements.includes('tree'));
  assert.ok(spaceSpec.forbiddenElements.includes('umbrellaPerson'));
  assert.ok(spaceSpec.forbiddenElements.includes('rain'));
  assert.equal(spaceSpec.forbidRandomText, true);

  const zoomSpec = extractPromptIntegritySpec('Modern city skyline at dusk, fast zoom in');
  assert.equal(zoomSpec.camera.mode, 'dolly_in');
  assert.equal(zoomSpec.speed.kind, 'fast');

  const orbitSpec = extractPromptIntegritySpec('Snowy mountain peak with drone orbit');
  assert.equal(orbitSpec.camera.mode, 'orbit');
});

test('verifyPromptIntegrity accepts exact prompt and flags truncation or modification', () => {
  const orig = 'Two crimson boats drifting on a moonlit ocean with slow pan right';
  assert.deepEqual(verifyPromptIntegrity(orig, orig), { intact: true, reason: null });

  const truncated = verifyPromptIntegrity(orig, orig.slice(0, 25));
  assert.equal(truncated.intact, false);
  assert.match(truncated.reason || '', /truncated/i);

  const modified = verifyPromptIntegrity(orig, orig.replace('crimson', 'blue') + ' extra words');
  assert.equal(modified.intact, false);
  assert.match(modified.reason || '', /modified/i);
});

test('buildStrictPromptAdherenceLines includes verbatim prompt, quantities, locked axes, and forbidden rules', () => {
  const prompt = 'Deep space galaxy with two glowing rings, 2D vector style, slow pan left, neon glow lighting';
  const spec = extractPromptIntegritySpec(prompt);
  const lines = buildStrictPromptAdherenceLines(spec).join('\n');

  assert.ok(lines.includes('PRIMARY DIRECTIVE'));
  assert.ok(lines.includes(`"""${prompt}"""`));
  assert.ok(lines.includes('2× ringOrbit'));
  assert.ok(lines.includes('artStyle="2d_vector"'));
  assert.ok(lines.includes('cameraMode="pan_horizontal"'));
  assert.ok(lines.includes('cameraDriftX MUST be negative'));
  assert.ok(lines.includes('LOCKED MOTION SPEED'));
  assert.ok(lines.includes('STRICTLY FORBIDDEN UNREQUESTED ELEMENTS'));
  assert.ok(lines.includes('ZERO random text'));
});

test('buildDiversificationBlueprint strictly respects every locked prompt axis while rotating unlocked ones', () => {
  const prompt =
    'A glowing blue moon on the left side over ocean water, 2D vector style, moonlight lighting, static tripod camera';
  const spec = extractPromptIntegritySpec(prompt);
  const samePromptHistory: DiversificationSignatureRecord[] = [];

  const runs = Array.from({ length: 3 }, () => {
    const bp = buildDiversificationBlueprint({
      prompt,
      promptSpec: spec,
      samePromptHistory,
    });
    samePromptHistory.unshift({
      request_id: bp.request_id,
      seed: bp.seed,
      prompt_hash: bp.prompt_hash,
      applied_style_mode: bp.applied_style_mode,
      art_style: bp.art_style,
      camera_mode: bp.camera_mode,
      lighting_profile: bp.lighting_profile,
      framing_profile: bp.framing_profile,
      color_grade: bp.color_grade,
      motion_vector: bp.motion_vector,
      bg_type: bp.bg_type,
      bg_angle_deg: bp.bg_angle_deg,
      created_at: Date.now(),
    });
    return bp;
  });

  for (const bp of runs) {
    assert.equal(bp.camera_mode, 'static');
    assert.equal(bp.camera_drift_x, 0);
    assert.equal(bp.camera_drift_y, 0);
    assert.equal(bp.camera_zoom, 0);
    assert.equal(bp.camera_roll_deg, 0);
    assert.equal(bp.art_style, '2d_vector');
    assert.equal(bp.mirror_x, false);
    assert.ok(bp.focal_quadrant === 'top_left' || bp.focal_quadrant === 'lower_left');
    assert.ok(bp.lighting_profile.includes('moonlight'));
    assert.ok(bp.color_grade.includes('blue'));
    assert.ok(bp.framing_profile.includes('left'));
  }

  // Unlocked axes still diversify!
  assert.equal(new Set(runs.map((r) => r.seed)).size, 3);
  assert.equal(new Set(runs.map((r) => r.bg_angle_deg)).size, 3);

  // Directive lines mark locked axes cleanly
  const directives = buildDiversificationDirectiveLines(runs[0], [], [], 1).join('\n');
  assert.ok(directives.includes('SECONDARY DIVERSIFICATION DIRECTIVE'));

  // Anti-similarity gate must NOT falsely reject user-locked style/camera
  const rec0 = samePromptHistory[0];
  const rec1 = {
    ...samePromptHistory[1],
    bg_angle_deg: (rec0.bg_angle_deg + 120) % 360,
  };
  const gate = evaluateAntiSimilarityGate(rec0, [rec1], [rec1], {
    styleLocked: true,
    lockedAxes: spec.lockedAxes,
  });
  assert.equal(gate.rejected, false);
});

test('auditVectorSceneAgainstPromptSpec catches forbidden elements, missing subjects, quantity mismatch, camera/style mismatch, and mirrorX flip', () => {
  const prompt = 'Deep space stars with two boats, static tripod camera, 2D vector style, subject on the left';
  const spec = extractPromptIntegritySpec(prompt);

  // Bad scene violating every rule
  const badScene = makeBaseVectorScene({
    artStyle: '3d_render',
    cameraMode: 'orbit',
    cameraDriftX: 25,
    cameraZoom: 0.04,
    mirrorX: true,
    elements: [
      { type: 'tree', x: 10, y: 70, size: 100, fill: '#22c55e' }, // forbidden in space!
      { type: 'boat', x: 20, y: 75, size: 80, fill: '#fff' },
      { type: 'boat', x: 40, y: 75, size: 80, fill: '#fff' },
      { type: 'boat', x: 60, y: 75, size: 80, fill: '#fff' },
      { type: 'boat', x: 80, y: 75, size: 80, fill: '#fff' }, // 4 boats vs 2 requested
    ],
  });

  const badAudit = auditVectorSceneAgainstPromptSpec(badScene, spec);
  assert.equal(badAudit.ok, false);
  assert.ok(badAudit.score < 50);
  assert.ok(badAudit.issues.some((i) => i.includes('Forbidden off-prompt element "tree"')));
  assert.ok(badAudit.issues.some((i) => i.includes('Missing requested subject "stars"')));
  assert.ok(badAudit.issues.some((i) => i.includes('Quantity mismatch')));
  assert.ok(badAudit.issues.some((i) => i.includes('Camera mismatch')));
  assert.ok(badAudit.issues.some((i) => i.includes('Style mismatch')));
  assert.ok(badAudit.issues.some((i) => i.includes('mirrored')));

  // Compliant scene passes with 100% score
  const goodScene = makeBaseVectorScene({
    artStyle: '2d_vector',
    cameraMode: 'static',
    cameraDriftX: 0,
    cameraDriftY: 0,
    cameraZoom: 0,
    cameraRollDeg: 0,
    mirrorX: false,
    elements: [
      { type: 'stars', count: 60, colors: ['#ffffff'] },
      { type: 'boat', x: 25, y: 60, size: 80, fill: '#e2e8f0' },
      { type: 'boat', x: 38, y: 62, size: 70, fill: '#cbd5e1' },
    ],
  });
  const goodAudit = auditVectorSceneAgainstPromptSpec(goodScene, spec);
  assert.equal(goodAudit.ok, true);
  assert.equal(goodAudit.score, 100);
  assert.equal(goodAudit.issues.length, 0);

  // Container el.count respected for lanterns
  const lanternSpec = extractPromptIntegritySpec('Three glowing lanterns floating at night');
  const lanternScene = makeBaseVectorScene({
    elements: [{ type: 'lanterns', count: 3, colors: ['#f59e0b'] }],
  });
  const lanternAudit = auditVectorSceneAgainstPromptSpec(lanternScene, lanternSpec);
  assert.equal(lanternAudit.ok, true);
  assert.equal(lanternAudit.score, 100);
});

test('enforcePromptLocksOnVectorScene locks static camera, pan direction, speed pacing, style, and mirrorX', () => {
  // Static tripod lock
  const staticSpec = extractPromptIntegritySpec('Calm sun over ocean on the left, static tripod, 2D vector');
  const lockedStatic = enforcePromptLocksOnVectorScene(
    makeBaseVectorScene({
      artStyle: '3d_render',
      cameraMode: 'orbit',
      cameraDriftX: 35,
      cameraDriftY: -18,
      cameraZoom: 0.06,
      cameraRollDeg: 3.5,
      mirrorX: true,
    }),
    staticSpec
  );
  assert.equal(lockedStatic.artStyle, '2d_vector');
  assert.equal(lockedStatic.mirrorX, false);
  assert.equal(lockedStatic.cameraMode, 'static');
  assert.equal(lockedStatic.cameraDriftX, 0);
  assert.equal(lockedStatic.cameraDriftY, 0);
  assert.equal(lockedStatic.cameraZoom, 0);
  assert.equal(lockedStatic.cameraRollDeg, 0);

  // Slow pan left lock
  const panLeftSpec = extractPromptIntegritySpec('Ocean waves at sunset, slow pan left');
  const lockedPanLeft = enforcePromptLocksOnVectorScene(
    makeBaseVectorScene({
      cameraMode: 'dolly_out',
      cameraDriftX: 34,
      cameraDriftY: 22,
      cameraZoom: 0.06,
      elements: [
        { type: 'water', x: 0, y: 60, w: 100, h: 40, fill: '#0284c7', anim: { kind: 'drift', ampX: 10, cycles: 3 } },
      ],
    }),
    panLeftSpec
  );
  assert.equal(lockedPanLeft.cameraMode, 'pan_horizontal');
  assert.ok(lockedPanLeft.cameraDriftX < 0);
  assert.ok(Math.abs(lockedPanLeft.cameraDriftX) <= 18);
  assert.ok(lockedPanLeft.cameraZoom <= 0.024);
  assert.equal(lockedPanLeft.elements[0].anim?.cycles, 1);

  // Fast zoom in lock
  const fastSpec = extractPromptIntegritySpec('City skyline at night, fast zoom in');
  const lockedFast = enforcePromptLocksOnVectorScene(
    makeBaseVectorScene({
      cameraMode: 'pan_horizontal',
      cameraDriftX: 12,
      cameraDriftY: 5,
      cameraZoom: 0.02,
      elements: [
        { type: 'cityRow', fill: '#0f172a', anim: { kind: 'pulse', ampScale: 0.05, cycles: 1 } },
      ],
    }),
    fastSpec
  );
  assert.equal(lockedFast.cameraMode, 'dolly_in');
  assert.ok(Math.abs(lockedFast.cameraDriftX) >= 28);
  assert.ok(lockedFast.cameraZoom >= 0.052);
  assert.ok((lockedFast.elements[0].anim?.cycles ?? 0) >= 2);
});

test('buildPromptIntegritySummary & sanitizeMotionScene preserve promptIntegrity metadata end-to-end', () => {
  const prompt = 'Two red lanterns over water, static tripod, 2D vector style';
  const spec = extractPromptIntegritySpec(prompt);
  const vs = makeBaseVectorScene({
    artStyle: '2d_vector',
    cameraMode: 'static',
    cameraDriftX: 0,
    cameraDriftY: 0,
    cameraZoom: 0,
    cameraRollDeg: 0,
    elements: [
      { type: 'lanterns', count: 2, colors: ['#ef4444'] },
      { type: 'water', x: 0, y: 65, w: 100, h: 35, fill: '#0ea5e9' },
    ],
  });
  const audit = auditVectorSceneAgainstPromptSpec(vs, spec);
  const summary = buildPromptIntegritySummary(spec, audit, true);

  assert.equal(summary.intact, true);
  assert.equal(summary.fidelity_score, 100);
  assert.ok(summary.locked_axes.includes('camera'));
  assert.ok(summary.locked_axes.includes('style'));
  assert.ok(summary.extracted_quantities.includes('2× lantern'));

  const sanitized = sanitizeMotionScene({
    title: 'Lantern Lake',
    archetype: 'floating_lanterns',
    promptIntegrity: summary,
  });
  assert.deepEqual(sanitized.promptIntegrity, summary);
});
