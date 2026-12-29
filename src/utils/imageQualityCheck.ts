export interface PixelQualityReport {
  sharpnessScore: number; // Laplacian variance (lower = blurrier)
  meanBrightness: number; // 0-255
  contrastStd: number; // 0-128
  blownHighlightsPct: number; // 0-100 (% pixels >= 252)
  crushedShadowsPct: number; // 0-100 (% pixels <= 5)
  issues: Array<{
    id: string;
    severity: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    fix: string;
    points: number;
  }>;
}

/**
 * Pure pixel-level analyzer (testable with raw RGBA buffers, zero API cost).
 * Measures blur (Laplacian variance), exposure clipping, and dynamic range.
 */
export function evaluateRgbaPixelQuality(
  data: Uint8ClampedArray,
  width: number,
  height: number
): PixelQualityReport {
  if (width < 16 || height < 16 || data.length < width * height * 4) {
    return {
      sharpnessScore: 0,
      meanBrightness: 0,
      contrastStd: 0,
      blownHighlightsPct: 0,
      crushedShadowsPct: 0,
      issues: [],
    };
  }

  const pixelCount = width * height;
  const luma = new Float32Array(pixelCount);
  let sum = 0;
  let blown = 0;
  let crushed = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = y;
    sum += y;
    if (r >= 252 && g >= 252 && b >= 252) blown += 1;
    if (r <= 5 && g <= 5 && b <= 5) crushed += 1;
  }

  const meanBrightness = sum / pixelCount;
  let varSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = luma[i] - meanBrightness;
    varSum += d * d;
  }
  const contrastStd = Math.sqrt(varSum / pixelCount);

  // Discrete 3x3 Laplacian variance on grayscale luminance
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = rowOffset + x;
      const lap =
        luma[i - width] +
        luma[i + width] +
        luma[i - 1] +
        luma[i + 1] -
        4 * luma[i];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const sharpnessScore = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  const blownHighlightsPct = Math.round(((blown / pixelCount) * 100) * 10) / 10;
  const crushedShadowsPct = Math.round(((crushed / pixelCount) * 100) * 10) / 10;

  const issues: PixelQualityReport['issues'] = [];

  // Note: Skip blur/exposure warnings for pure white studio backgrounds with crisp subjects
  const isPureWhiteStudio = blownHighlightsPct > 20 && sharpnessScore >= 60;

  if (sharpnessScore < 18 && contrastStd > 8) {
    issues.push({
      id: 'pixel-severe-blur',
      severity: 'high',
      title: 'Soft focus / blur detected in pixels',
      detail: `Measured edge sharpness score is very low (${Math.round(sharpnessScore)}). Stock agencies frequently reject blurry or out-of-focus files.`,
      fix: 'Use a sharper original export or regenerate with crisp studio focus and zero motion blur.',
      points: 34,
    });
  } else if (sharpnessScore < 42 && contrastStd > 10) {
    issues.push({
      id: 'pixel-soft-focus',
      severity: 'medium',
      title: 'Slightly soft detail / low edge sharpness',
      detail: `Measured edge sharpness score is ${Math.round(sharpnessScore)}. Check the image at 100% zoom before submitting.`,
      fix: 'Inspect the main subject at 100% zoom and sharpen gently without creating halos.',
      points: 16,
    });
  }

  if (contrastStd < 12) {
    issues.push({
      id: 'pixel-flat-contrast',
      severity: 'medium',
      title: 'Very flat / low dynamic range image',
      detail: `Measured tonal contrast is unusually low (${contrastStd.toFixed(1)}). Flat washed-out visuals often fail commercial quality review.`,
      fix: 'Balance highlights, midtones, and shadows cleanly so the subject pops naturally.',
      points: 20,
    });
  }

  if (!isPureWhiteStudio && blownHighlightsPct > 28) {
    issues.push({
      id: 'pixel-overexposed',
      severity: 'medium',
      title: `Overexposed / blown highlights (${blownHighlightsPct}%)`,
      detail: `${blownHighlightsPct}% of pixels are clipped pure white, risking lost texture rejection.`,
      fix: 'Recover highlights or regenerate with balanced diffused lighting.',
      points: 18,
    });
  }

  if (crushedShadowsPct > 35) {
    issues.push({
      id: 'pixel-underexposed',
      severity: 'medium',
      title: `Underexposed / crushed black shadows (${crushedShadowsPct}%)`,
      detail: `${crushedShadowsPct}% of pixels are clipped near black, which often triggers exposure rejection.`,
      fix: 'Lift shadow detail gently without adding noise, or regenerate with brighter even lighting.',
      points: 18,
    });
  }

  return {
    sharpnessScore: Math.round(sharpnessScore * 10) / 10,
    meanBrightness: Math.round(meanBrightness * 10) / 10,
    contrastStd: Math.round(contrastStd * 10) / 10,
    blownHighlightsPct,
    crushedShadowsPct,
    issues,
  };
}

/**
 * Loads a Blob/File onto a downscaled canvas (max 512px) and computes pixel-level QA metrics.
 */
export async function analyzeImageBlobQuality(blob: Blob): Promise<PixelQualityReport | null> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image decode failed'));
      el.src = objectUrl;
    });

    const maxDim = 256;
    let w = img.naturalWidth || 0;
    let h = img.naturalHeight || 0;
    if (w < 16 || h < 16) return null;

    if (w > maxDim || h > maxDim) {
      if (w > h) {
        h = Math.max(16, Math.round((h * maxDim) / w));
        w = maxDim;
      } else {
        w = Math.max(16, Math.round((w * maxDim) / h));
        h = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    return evaluateRgbaPixelQuality(imageData.data, w, h);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
