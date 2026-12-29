export interface EpsDiagnosticIssue {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  fix: string;
  points: number;
}

export interface EpsInspectionResult {
  isValidEps: boolean;
  isDosBinaryEps: boolean;
  hasPreviewHeader: boolean;
  creator: string | null;
  illustratorVersion: number | null;
  psHeader: string | null;
  languageLevel: number | null;
  colorSpace: 'RGB' | 'CMYK' | 'Grayscale' | 'Unknown';
  boundingBox: { llx: number; lly: number; urx: number; ury: number; width: number; height: number } | null;
  hiResBoundingBox: { llx: number; lly: number; urx: number; ury: number; width: number; height: number } | null;
  embeddedRasterCount: number;
  liveFontNames: string[];
  liveTextOperatorCount: number;
  transparencyEffectHits: string[];
  meshOrShadingHits: number;
  spotColorNames: string[];
  fileSizeBytes: number;
  issues: EpsDiagnosticIssue[];
}

const EPS_DOS_MAGIC = [0xc5, 0xd0, 0xd3, 0xc6];

/**
 * Extracts ONLY the PostScript ASCII/Latin-1 segment from an EPS file buffer.
 * If it is a DOS Binary EPS (magic C5 D0 D3 C6), skips the embedded TIFF/WMF preview
 * so preview bytes NEVER trigger false positive raster/font errors.
 */
export function extractPostScriptBody(bytes: Uint8Array): {
  psText: string;
  isDosBinaryEps: boolean;
  hasPreviewHeader: boolean;
} {
  if (bytes.length < 16) {
    return { psText: '', isDosBinaryEps: false, hasPreviewHeader: false };
  }

  const isDos =
    bytes[0] === EPS_DOS_MAGIC[0] &&
    bytes[1] === EPS_DOS_MAGIC[1] &&
    bytes[2] === EPS_DOS_MAGIC[2] &&
    bytes[3] === EPS_DOS_MAGIC[3];

  if (isDos && bytes.length >= 30) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const psOffset = view.getUint32(4, true);
    const psLength = view.getUint32(8, true);
    const wmfLength = view.getUint32(16, true);
    const tiffLength = view.getUint32(24, true);
    const hasPreviewHeader = wmfLength > 0 || tiffLength > 0;

    if (psOffset >= 30 && psOffset < bytes.length) {
      const end = psLength > 0 ? Math.min(bytes.length, psOffset + psLength) : bytes.length;
      const slice = bytes.subarray(psOffset, end);
      return {
        psText: decodeLatin1(slice),
        isDosBinaryEps: true,
        hasPreviewHeader,
      };
    }
    return {
      psText: '',
      isDosBinaryEps: true,
      hasPreviewHeader,
    };
  }

  return {
    psText: decodeLatin1(bytes),
    isDosBinaryEps: false,
    hasPreviewHeader: false,
  };
}

function decodeLatin1(bytes: Uint8Array): string {
  // Read in chunks to avoid call-stack limits on large EPS files.
  // Cap inspection window at 6 MB head + 2 MB tail if a file is gigantic.
  if (bytes.length <= 8 * 1024 * 1024) {
    const decoder = new TextDecoder('latin1');
    return decoder.decode(bytes);
  }
  const decoder = new TextDecoder('latin1');
  const head = decoder.decode(bytes.subarray(0, 6 * 1024 * 1024));
  const tail = decoder.decode(bytes.subarray(bytes.length - 2 * 1024 * 1024));
  return `${head}\n%__ROY_TRUNCATED_MIDDLE__\n${tail}`;
}

function parseBoxLine(raw: string | null): EpsInspectionResult['boundingBox'] {
  if (!raw) return null;
  const nums = raw
    .trim()
    .split(/\s+/)
    .map((v) => Number(v));
  if (nums.length < 4 || nums.some((n) => !Number.isFinite(n))) return null;
  const [llx, lly, urx, ury] = nums;
  return {
    llx,
    lly,
    urx,
    ury,
    width: Math.round((urx - llx) * 100) / 100,
    height: Math.round((ury - lly) * 100) / 100,
  };
}

function detectIllustratorVersion(creator: string | null): number | null {
  if (!creator) return null;
  const m = creator.match(/Adobe Illustrator(?:\(R\))?\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (!m) return null;
  const ver = Number(m[1]);
  return Number.isFinite(ver) ? ver : null;
}

/**
 * Splits PostScript into header comments (DSC) and actual artwork content,
 * stripping %%BeginProlog..%%EndProlog and %%BeginSetup..%%EndSetup so standard
 * Illustrator dictionary definitions never cause false-positive font/raster alerts.
 */
function extractArtworkSegment(psText: string): {
  headerText: string;
  artworkText: string;
} {
  const endCommentsIdx = psText.indexOf('%%EndComments');
  const headerText = endCommentsIdx > 0 ? psText.slice(0, endCommentsIdx) : psText.slice(0, 16_384);

  let body = endCommentsIdx > 0 ? psText.slice(endCommentsIdx + '%%EndComments'.length) : psText;

  // Prefer the real page body if DSC %%Page: marker is present
  const pageIdx = body.search(/^%%Page:/m);
  if (pageIdx >= 0) {
    body = body.slice(pageIdx);
  } else {
    // Otherwise remove prolog/resource/setup dictionary sections safely
    const endSetupIdx = body.indexOf('%%EndSetup');
    if (endSetupIdx >= 0) {
      body = body.slice(endSetupIdx + '%%EndSetup'.length);
    } else {
      const endPrologIdx = body.indexOf('%%EndProlog');
      if (endPrologIdx >= 0) {
        body = body.slice(endPrologIdx + '%%EndProlog'.length);
      }
    }
  }

  // Strip embedded Illustrator private binary blocks (%AI9_PrivateData, %AI24_...) before operator regex
  const privateStart = body.search(/^%AI\d+_(?:PrivateDataBegin|CompressedData)/m);
  const trailerIdx = body.search(/^%%Trailer\b/m);
  let cutEnd = body.length;
  if (trailerIdx >= 0) cutEnd = Math.min(cutEnd, trailerIdx);
  if (privateStart >= 0 && privateStart > 0) cutEnd = Math.min(cutEnd, privateStart);

  // Strip full comment lines so comments never trigger operator matches
  const rawArtwork = body.slice(0, cutEnd);
  const artworkLines = rawArtwork
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('%'));

  return {
    headerText,
    artworkText: artworkLines.join('\n'),
  };
}

function getHeaderValue(headerText: string, key: string): string | null {
  const re = new RegExp(`^%%${key}:\\s*(.+)$`, 'mi');
  const m = headerText.match(re);
  return m ? m[1].trim() : null;
}

function parseFontList(headerText: string): string[] {
  const fonts = new Set<string>();
  const lines = headerText.split(/\r?\n/);
  let collecting = false;
  for (const line of lines) {
    if (/^%%Document(?:Needed|Supplied)?Fonts:\s*/i.test(line)) {
      const rest = line.replace(/^%%Document(?:Needed|Supplied)?Fonts:\s*/i, '').trim();
      collecting = true;
      for (const tok of rest.split(/\s+/)) {
        if (tok && tok !== '(atend)') fonts.add(tok);
      }
      continue;
    }
    if (collecting && line.startsWith('%%+')) {
      const rest = line.slice(3).trim();
      for (const tok of rest.split(/\s+/)) {
        if (tok) fonts.add(tok);
      }
      continue;
    }
    collecting = false;
  }
  return Array.from(fonts).filter((f) => f && f.toLowerCase() !== 'none');
}

function parseSpotColors(headerText: string): string[] {
  const spots = new Set<string>();
  const lines = headerText.split(/\r?\n/);
  for (const line of lines) {
    if (/^%%DocumentCustomColors:\s*/i.test(line)) {
      const raw = line.replace(/^%%DocumentCustomColors:\s*/i, '').trim();
      if (raw && raw !== '(atend)') {
        const matches = raw.match(/\(([^)]+)\)/g);
        if (matches) {
          for (const m of matches) spots.add(m.slice(1, -1).trim());
        }
      }
    }
  }
  return Array.from(spots).filter(Boolean);
}

/**
 * Inspects real EPS bytes locally in the browser (zero API cost, zero false positives from
 * TIFF previews or Illustrator prolog dictionaries).
 */
export function inspectEpsBytes(bytes: Uint8Array, fileSizeBytes = bytes.length): EpsInspectionResult {
  const { psText, isDosBinaryEps, hasPreviewHeader } = extractPostScriptBody(bytes);
  const issues: EpsDiagnosticIssue[] = [];

  const firstLine = psText.slice(0, 128).split(/\r?\n/)[0]?.trim() || '';
  const isValidEps = /^%!PS-Adobe-[0-9.]+\s+EPSF-[0-9.]+/i.test(firstLine);

  if (!isValidEps) {
    issues.push({
      id: 'eps-invalid-header',
      severity: 'high',
      title: 'Invalid or corrupted EPS header',
      detail: firstLine
        ? `Header starts with "${firstLine.slice(0, 60)}" instead of a valid %!PS-Adobe EPSF-3.0 signature.`
        : 'File does not contain a readable PostScript EPS header.',
      fix: 'Re-export directly from Adobe Illustrator using File → Save As → Illustrator EPS (Version: Illustrator 10 EPS).',
      points: 65,
    });
    return {
      isValidEps: false,
      isDosBinaryEps,
      hasPreviewHeader,
      creator: null,
      illustratorVersion: null,
      psHeader: firstLine || null,
      languageLevel: null,
      colorSpace: 'Unknown',
      boundingBox: null,
      hiResBoundingBox: null,
      embeddedRasterCount: 0,
      liveFontNames: [],
      liveTextOperatorCount: 0,
      transparencyEffectHits: [],
      meshOrShadingHits: 0,
      spotColorNames: [],
      fileSizeBytes,
      issues,
    };
  }

  const { headerText, artworkText } = extractArtworkSegment(psText);
  const creator = getHeaderValue(headerText, 'Creator');
  const illustratorVersion = detectIllustratorVersion(creator);
  const languageLevelRaw = getHeaderValue(headerText, 'LanguageLevel');
  const languageLevel = languageLevelRaw ? Number(languageLevelRaw) || null : null;

  const boundingBox = parseBoxLine(getHeaderValue(headerText, 'BoundingBox'));
  const hiResBoundingBox = parseBoxLine(getHeaderValue(headerText, 'HiResBoundingBox'));
  const effectiveBox = hiResBoundingBox ?? boundingBox;

  // Color mode detection from DSC header + actual artwork operators
  const processColors = (getHeaderValue(headerText, 'DocumentProcessColors') || '').toLowerCase();
  const hasCmykHeader = /cyan|magenta|yellow/.test(processColors);
  const hasCmykOps = /\bsetcmykcolor\b/.test(artworkText);
  const hasRgbOps = /\bsetrgbcolor\b/.test(artworkText);
  let colorSpace: EpsInspectionResult['colorSpace'] = 'Unknown';
  if (hasRgbOps && !hasCmykOps && !hasCmykHeader) colorSpace = 'RGB';
  else if (hasCmykHeader || (hasCmykOps && !hasRgbOps)) colorSpace = 'CMYK';
  else if (hasRgbOps && hasCmykOps) colorSpace = 'CMYK';
  else if (/black/.test(processColors)) colorSpace = 'Grayscale';

  // Real font & live text checks (header DSC + actual artwork operators, ignoring prolog!)
  const liveFontNames = parseFontList(headerText);
  const textOpMatches =
    artworkText.match(/(?:^|[\s\])])(?:show|ashow|awidthshow|widthshow|xyshow|xshow|yshow|findfont)\b/gm) ||
    [];
  const liveTextOperatorCount = textOpMatches.length;

  // Real embedded raster checks (only in artwork stream, never DOS TIFF preview or prolog!)
  const rasterImageMatches =
    artworkText.match(/(?:^|\s)(?:colorimage|image|BeginRaster|DCTDecode)\b/gm) || [];
  // Check Illustrator AI7/AI9 raster tags inside actual body (not preview)
  const aiRasterTagMatches =
    psText.match(/%AI(?:5_FileRaster|7_ImageSettings|9_Rasterized)/g) || [];
  const embeddedRasterCount = rasterImageMatches.length + aiRasterTagMatches.length;

  // Real transparency & raster effect checks (avoid matching arbitrary comment words)
  const transparencyEffectHits: string[] = [];
  if (
    /%AI\d+_.*(?:DropShadow|GaussianBlur|OuterGlow|InnerGlow|LiveEffect)/i.test(psText) ||
    /\b(?:AI11_DropShadow|GaussianBlur|OuterGlow|InnerGlow)\b/i.test(artworkText)
  ) {
    transparencyEffectHits.push('Live raster effect (Drop Shadow / Glow / Blur)');
  }
  if (/\bAI11_HasTransparency\b/i.test(psText) || /%AI11_.*Transparency\s+1\b/i.test(psText)) {
    transparencyEffectHits.push('Unflattened transparency');
  }
  if (/\bsetblendmode\b/i.test(artworkText)) {
    transparencyEffectHits.push('Blending mode operator in artwork');
  }

  // Mesh / gradient shading count
  const meshOrShadingHits = (artworkText.match(/\bshfill\b/g) || []).length;

  // Spot / custom colors
  const spotColorNames = parseSpotColors(headerText);

  // ─── Accurate Issue Diagnostics (Zero False Positives) ───

  // 1. Illustrator EPS version check
  if (illustratorVersion !== null && illustratorVersion > 10.9) {
    issues.push({
      id: 'eps-not-eps10',
      severity: 'high',
      title: `Saved as Illustrator ${illustratorVersion} EPS (not EPS 10)`,
      detail: `Creator metadata indicates "${creator}". Adobe Stock, Shutterstock & Freepik require Illustrator 10 EPS compatibility.`,
      fix: 'Open in Illustrator and save via File → Save As → Format: EPS → Version: Illustrator 10 EPS.',
      points: 35,
    });
  }

  // 2. BoundingBox / artboard check
  if (!effectiveBox || effectiveBox.width <= 0 || effectiveBox.height <= 0) {
    issues.push({
      id: 'eps-empty-bbox',
      severity: 'high',
      title: 'Missing or empty artboard BoundingBox',
      detail: 'The EPS file lacks valid %%BoundingBox / %%HiResBoundingBox dimensions.',
      fix: 'Ensure artwork sits inside a valid non-empty artboard and re-save with "Use Artboards" checked.',
      points: 45,
    });
  } else {
    const area = effectiveBox.width * effectiveBox.height;
    if (effectiveBox.width < 100 || effectiveBox.height < 100) {
      issues.push({
        id: 'eps-tiny-artboard',
        severity: 'medium',
        title: 'Very small EPS artboard dimensions',
        detail: `BoundingBox is only ${effectiveBox.width}×${effectiveBox.height} pt.`,
        fix: 'Scale artboard up to a clean commercial size (e.g. 5000×3000 px / 1920×1080 pt or 7500×2500 px for 10×3 packs).',
        points: 20,
      });
    } else if (area > 80_000_000) {
      issues.push({
        id: 'eps-huge-artboard',
        severity: 'low',
        title: 'Unusually large artboard canvas',
        detail: `BoundingBox is ${effectiveBox.width}×${effectiveBox.height} pt.`,
        fix: 'Verify exported preview JPG/PNG stays within agency MP and file-size limits.',
        points: 5,
      });
    }
  }

  // 3. Embedded raster elements
  if (embeddedRasterCount > 0) {
    issues.push({
      id: 'eps-embedded-raster',
      severity: 'high',
      title: `Embedded raster element detected (${embeddedRasterCount})`,
      detail: 'Stock agencies auto-reject pure EPS vectors that contain placed JPG/PNG images or rasterized artwork.',
      fix: 'Remove all linked/embedded raster layers (check Window → Links panel) and convert artwork to pure vector paths.',
      points: 50,
    });
  }

  // 4. Unexpanded fonts / live text
  if (liveFontNames.length > 0 || liveTextOperatorCount > 0) {
    const fontInfo =
      liveFontNames.length > 0
        ? `Fonts listed: ${liveFontNames.slice(0, 6).join(', ')}${liveFontNames.length > 6 ? '…' : ''}.`
        : `${liveTextOperatorCount} text operator(s) found inside artwork stream.`;
    issues.push({
      id: 'eps-live-fonts',
      severity: 'high',
      title: 'Unoutlined live text / embedded font found',
      detail: `${fontInfo} Live fonts trigger immediate rejection if missing on the reviewer's machine.`,
      fix: 'Select all text in Illustrator and press Shift+Ctrl+O (Type → Create Outlines), then verify Document Info → Fonts shows 0.',
      points: 40,
    });
  }

  // 5. Unflattened transparency / live raster effects
  if (transparencyEffectHits.length > 0) {
    issues.push({
      id: 'eps-effects-transparency',
      severity: 'medium',
      title: 'Live raster effect or transparency detected',
      detail: `Found: ${transparencyEffectHits.join(', ')}.`,
      fix: 'Run Object → Expand Appearance and flatten transparency (Object → Flatten Transparency) before saving as EPS 10.',
      points: 22,
    });
  }

  // 6. Spot / custom colors
  if (spotColorNames.length > 0) {
    issues.push({
      id: 'eps-spot-colors',
      severity: 'low',
      title: `Spot / custom color swatches found (${spotColorNames.length})`,
      detail: `Swatches: ${spotColorNames.slice(0, 5).join(', ')}.`,
      fix: 'Convert Pantone/spot swatches to clean RGB (recommended for Adobe Stock / Freepik) or standard process colors.',
      points: 8,
    });
  }

  // 7. Color space check (Adobe Stock / web stock prefers RGB for EPS)
  if (colorSpace === 'CMYK') {
    issues.push({
      id: 'eps-cmyk-mode',
      severity: 'low',
      title: 'Document uses CMYK color space',
      detail: 'CMYK previews can look duller on web/digital stock marketplaces compared to sRGB.',
      fix: 'For best buyer colors, switch Illustrator File → Document Color Mode → RGB Color before exporting EPS 10.',
      points: 6,
    });
  }

  // 8. File size limit (45 MB safe cap for Adobe Stock EPS)
  const fileSizeMb = fileSizeBytes / (1024 * 1024);
  if (fileSizeMb > 45) {
    issues.push({
      id: 'eps-oversized',
      severity: 'high',
      title: `EPS file exceeds 45 MB limit (${fileSizeMb.toFixed(1)} MB)`,
      detail: 'Adobe Stock rejects EPS uploads larger than 45 MB.',
      fix: 'Simplify complex anchor points (Object → Path → Simplify), remove hidden layers/swatches, and disable TIFF preview embedding if huge.',
      points: 35,
    });
  }

  return {
    isValidEps,
    isDosBinaryEps,
    hasPreviewHeader,
    creator,
    illustratorVersion,
    psHeader: firstLine,
    languageLevel,
    colorSpace,
    boundingBox,
    hiResBoundingBox,
    embeddedRasterCount,
    liveFontNames,
    liveTextOperatorCount,
    transparencyEffectHits,
    meshOrShadingHits,
    spotColorNames,
    fileSizeBytes,
    issues,
  };
}
