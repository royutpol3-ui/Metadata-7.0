import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inspectEpsBytes } from './epsInspector';

const enc = new TextEncoder();

function makeCleanEps10(extraHeader = '', extraArtwork = ''): Uint8Array {
  const ps = `%!PS-Adobe-3.0 EPSF-3.0
%%Creator: Adobe Illustrator(R) 10.0
%%BoundingBox: 0 0 5000 3000
%%HiResBoundingBox: 0 0 5000 3000
%%LanguageLevel: 2
%%DocumentProcessColors: Black
${extraHeader}
%%EndComments
%%BeginProlog
% Dictionary definitions containing words like findfont and image MUST NOT trigger false positives!
/myFontDef { findfont scalefont setfont } def
/myImgDef { image } def
%%EndProlog
%%BeginSetup
%%EndSetup
%%Page: 1 1
0 0 0 setrgbcolor
newpath 10 10 moveto 100 10 lineto 100 100 lineto closepath fill
${extraArtwork}
%%Trailer
%%EOF
`;
  return enc.encode(ps);
}

describe('epsInspector', () => {
  it('passes a clean outlined RGB Illustrator 10 EPS with zero false positives (ignoring prolog)', () => {
    const res = inspectEpsBytes(makeCleanEps10());
    assert.equal(res.isValidEps, true);
    assert.equal(res.illustratorVersion, 10);
    assert.equal(res.colorSpace, 'RGB');
    assert.equal(res.boundingBox?.width, 5000);
    assert.equal(res.boundingBox?.height, 3000);
    assert.equal(res.embeddedRasterCount, 0);
    assert.equal(res.liveFontNames.length, 0);
    assert.equal(res.liveTextOperatorCount, 0);
    assert.equal(res.issues.length, 0);
  });

  it('skips DOS Binary EPS TIFF preview header without triggering false raster warnings', () => {
    const psBytes = makeCleanEps10();
    const fakeTiff = enc.encode('II*\x00 fake tiff preview image colorimage findfont bytes');
    const total = new Uint8Array(30 + psBytes.length + fakeTiff.length);
    const dv = new DataView(total.buffer);
    total[0] = 0xc5;
    total[1] = 0xd0;
    total[2] = 0xd3;
    total[3] = 0xc6;
    dv.setUint32(4, 30, true); // PS offset
    dv.setUint32(8, psBytes.length, true); // PS length
    dv.setUint32(20, 30 + psBytes.length, true); // TIFF offset
    dv.setUint32(24, fakeTiff.length, true); // TIFF length
    total.set(psBytes, 30);
    total.set(fakeTiff, 30 + psBytes.length);

    const res = inspectEpsBytes(total);
    assert.equal(res.isValidEps, true);
    assert.equal(res.isDosBinaryEps, true);
    assert.equal(res.hasPreviewHeader, true);
    assert.equal(res.embeddedRasterCount, 0);
    assert.equal(res.issues.length, 0);
  });

  it('detects live unoutlined fonts, embedded rasters, wrong Illustrator version, and transparency effects', () => {
    const bad = makeCleanEps10(
      '%%DocumentNeededFonts: Helvetica-Bold\n%%DocumentCustomColors: (PANTONE 185 C)',
      '(Hello) show\n10 10 8 [1 0 0 1 0 0] colorimage\nAI11_DropShadow'
    );
    const text = new TextDecoder('latin1').decode(bad).replace('Illustrator(R) 10.0', 'Illustrator(R) 27.0');
    const res = inspectEpsBytes(enc.encode(text));
    const ids = res.issues.map((i) => i.id);
    assert.ok(ids.includes('eps-not-eps10'));
    assert.ok(ids.includes('eps-live-fonts'));
    assert.ok(ids.includes('eps-embedded-raster'));
    assert.ok(ids.includes('eps-effects-transparency'));
    assert.ok(ids.includes('eps-spot-colors'));
  });

  it('flags invalid non-EPS file clearly', () => {
    const res = inspectEpsBytes(enc.encode('not an eps file at all'));
    assert.equal(res.isValidEps, false);
    assert.ok(res.issues.some((i) => i.id === 'eps-invalid-header'));
  });
});
