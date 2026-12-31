import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDiversificationBlueprint,
  buildDiversificationDirectiveLines,
  buildUniqueProceduralVectorScene,
  computePromptHash,
  evaluateAntiSimilarityGate,
  generateMotionRequestId,
  MOTION_STYLE_VARIATION_PROFILES,
  scoreDiversificationSimilarity,
  type DiversificationSignatureRecord,
} from './motionDiversifier.ts';
import { sanitizeMotionScene } from './motionEngine.ts';

function toRecord(
  bp: ReturnType<typeof buildDiversificationBlueprint>,
  elementKey = 'waveRibbon,bokeh'
): DiversificationSignatureRecord {
  return {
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
    element_key: elementKey,
    created_at: Date.now(),
  };
}

test('Rule 1: different prompts never inherit the previous prompt camera, lighting, framing, color grade, or motion vector', () => {
  const globalHistory: DiversificationSignatureRecord[] = [];
  const prompts = [
    'futuristic neon city rain at night',
    'calm sunrise over misty alpine mountains',
    'luxury frosted glass corporate wave background',
    'deep space nebula glowing ring orbit',
  ];

  const results = prompts.map((prompt) => {
    const bp = buildDiversificationBlueprint({
      prompt,
      globalHistory,
    });
    const rec = toRecord(bp, `el-${bp.composition_variant}`);
    globalHistory.unshift(rec);
    return bp;
  });

  assert.equal(new Set(results.map((r) => r.request_id)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.seed)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.prompt_hash)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.applied_style_mode)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.camera_mode)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.lighting_profile)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.framing_profile)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.color_grade)).size, prompts.length);
  assert.equal(new Set(results.map((r) => r.motion_vector)).size, prompts.length);
});

test('Rule 2: repeating the EXACT same prompt 6 times rotates style, camera, lighting, framing, grade, motion vector, and bg type', () => {
  const samePrompt = 'minimalist abstract golden silk wave loop';
  const samePromptHistory: DiversificationSignatureRecord[] = [];
  const globalHistory: DiversificationSignatureRecord[] = [];

  const runs = Array.from({ length: 6 }, () => {
    const bp = buildDiversificationBlueprint({
      prompt: samePrompt,
      nonce: 12345, // even with identical caller nonce!
      samePromptHistory,
      globalHistory,
    });
    const rec = toRecord(bp, `silk-${bp.composition_variant}`);
    samePromptHistory.unshift(rec);
    globalHistory.unshift(rec);
    return bp;
  });

  assert.equal(new Set(runs.map((r) => r.request_id)).size, 6);
  assert.equal(new Set(runs.map((r) => r.seed)).size, 6);
  assert.equal(new Set(runs.map((r) => r.applied_style_mode)).size, 6);
  assert.equal(new Set(runs.map((r) => r.camera_mode)).size, 6);
  assert.equal(new Set(runs.map((r) => r.lighting_profile)).size, 6);
  assert.equal(new Set(runs.map((r) => r.framing_profile)).size, 6);
  assert.equal(new Set(runs.map((r) => r.color_grade)).size, 6);
  assert.equal(new Set(runs.map((r) => r.motion_vector)).size, 6);

  // Confirm bg_type alternates every single consecutive call
  for (let i = 1; i < runs.length; i++) {
    assert.notEqual(runs[i].bg_type, runs[i - 1].bg_type);
  }
});

test('Rule 2b: locked artStyle stays respected while rotating all secondary cinematic axes', () => {
  const prompt = 'modern architectural glass atrium daylight';
  const samePromptHistory: DiversificationSignatureRecord[] = [];

  const runs = Array.from({ length: 4 }, () => {
    const bp = buildDiversificationBlueprint({
      prompt,
      requestedArtStyle: '2d_vector',
      artStyleLocked: true,
      samePromptHistory,
    });
    samePromptHistory.unshift(toRecord(bp, `arch-${bp.composition_variant}`));
    return bp;
  });

  for (const bp of runs) {
    assert.equal(bp.art_style, '2d_vector');
  }
  assert.equal(new Set(runs.map((r) => r.request_id)).size, 4);
  assert.equal(new Set(runs.map((r) => r.seed)).size, 4);
  assert.equal(new Set(runs.map((r) => r.camera_mode)).size, 4);
  assert.equal(new Set(runs.map((r) => r.lighting_profile)).size, 4);
  assert.equal(new Set(runs.map((r) => r.framing_profile)).size, 4);
  assert.equal(new Set(runs.map((r) => r.motion_vector)).size, 4);
});

test('Rule 3: anti-similarity gate rejects colliding candidates and approves truly diversified candidates', () => {
  const bp1 = buildDiversificationBlueprint({ prompt: 'glowing ocean waves at dusk' });
  const rec1 = toRecord(bp1, 'ocean,water,sun');

  // Exact clone must be rejected immediately
  const sameGate = evaluateAntiSimilarityGate(rec1, [rec1], [rec1]);
  assert.equal(sameGate.rejected, true);
  assert.ok(sameGate.worstScore >= 90);
  assert.ok(sameGate.reasons.length >= 2);

  // Truly diversified second run for same prompt must pass
  const bp2 = buildDiversificationBlueprint({
    prompt: 'glowing ocean waves at dusk',
    samePromptHistory: [rec1],
    globalHistory: [rec1],
  });
  const rec2 = toRecord(bp2, 'boat,water,particles,moon');
  const diffGate = evaluateAntiSimilarityGate(rec2, [rec1], [rec1]);
  assert.equal(diffGate.rejected, false);
  assert.ok(scoreDiversificationSimilarity(rec2, rec1) < 38);
});

test('Rule 3b: procedural fallback synthesizer never produces static identical scenes for repeated prompts', () => {
  const prompt = 'abstract luxury tech backdrop';
  const samePromptHistory: DiversificationSignatureRecord[] = [];
  const scenes = [];

  for (let i = 0; i < 4; i++) {
    const bp = buildDiversificationBlueprint({
      prompt,
      samePromptHistory,
    });
    const vs = buildUniqueProceduralVectorScene({
      prompt,
      blueprint: bp,
      palette: ['#0f172a', '#1e3a5f', '#38bdf8', '#f59e0b'],
    });
    assert.ok(vs.elements.length >= 5);
    assert.equal(vs.cameraMode, bp.camera_mode);
    assert.equal(vs.bgAngleDeg, bp.bg_angle_deg);
    scenes.push(vs);
    samePromptHistory.unshift(toRecord(bp, vs.elements.map((e) => e.type).sort().join(',')));
  }

  // Verify structural / coordinate serialization is unique for every single run
  const serialized = scenes.map((s) => JSON.stringify(s));
  assert.equal(new Set(serialized).size, 4);
});

test('Rule 4: directive lines & sanitizeMotionScene preserve request_id, seed, and applied_style_mode', () => {
  const reqId = generateMotionRequestId();
  assert.match(reqId, /^ml-/);
  const bp = buildDiversificationBlueprint({ prompt: 'editorial portrait studio backdrop', requestId: reqId });
  const directives = buildDiversificationDirectiveLines(bp, [], [], 2);
  const joined = directives.join('\n');
  assert.ok(joined.includes(reqId));
  assert.ok(joined.includes(String(bp.seed)));
  assert.ok(joined.includes(bp.applied_style_mode));
  assert.ok(joined.includes('RETRY ESCALATION'));

  const sanitized = sanitizeMotionScene({
    title: 'Studio Test',
    archetype: 'liquid_silk',
    seed: bp.seed,
    request_id: reqId,
    applied_style_mode: bp.applied_style_mode,
    diversificationMeta: {
      request_id: reqId,
      seed: bp.seed,
      applied_style_mode: bp.applied_style_mode,
      applied_style_label: bp.applied_style_label,
      art_style: bp.art_style,
      camera_mode: bp.camera_mode,
      lighting_profile: bp.lighting_profile,
      framing_profile: bp.framing_profile,
      color_grade: bp.color_grade,
      motion_vector: bp.motion_vector,
      bg_type: bp.bg_type,
      bg_angle_deg: bp.bg_angle_deg,
      prompt_hash: computePromptHash('editorial portrait studio backdrop'),
      style_locked: false,
      attempt_count: 1,
      similarity_score: 0,
      generated_at: new Date().toISOString(),
      source: 'ai_director',
    },
  });

  assert.equal(sanitized.request_id, reqId);
  assert.equal(sanitized.seed, bp.seed);
  assert.equal(sanitized.applied_style_mode, bp.applied_style_mode);
  assert.equal(sanitized.diversificationMeta?.request_id, reqId);
  assert.ok(MOTION_STYLE_VARIATION_PROFILES.some((p) => p.id === sanitized.applied_style_mode));
});
