import assert from 'node:assert/strict';
import test from 'node:test';
import piexif from 'piexifjs';
import { buildXmpPacket } from './jpegMetadata';
import {
  detectOfflineSeoFormat,
  embedFullSeoIntoFile,
  embedFullSeoIntoJpeg,
  embedSeoIntoAi,
  embedSeoIntoEps,
  embedSeoIntoSvg,
} from './seoEmbedder';

// Minimal valid 1x1 JPEG bytes
const TINY_JPEG_B64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

test('buildXmpPacket includes Windows & Adobe 5-star rating, author, and copyright', () => {
  const xml = buildXmpPacket('Test Title', 'Test Desc', ['alpha', 'beta'], false, 5, {
    author: 'Utpal Roy',
    copyright: '© 2026 Roy Studio',
  });
  assert.match(xml, /xmlns:MicrosoftPhoto="http:\/\/ns\.microsoft\.com\/photo\/1\.0\/"/);
  assert.match(xml, /xmp:Rating="5"/);
  assert.match(xml, /MicrosoftPhoto:Rating="99"/);
  assert.match(xml, /<dc:creator>[\s\S]*?<rdf:li>Utpal Roy<\/rdf:li>/);
  assert.match(xml, /xmpRights:Marked="True"/);
  assert.match(xml, /<dc:rights>[\s\S]*?© 2026 Roy Studio/);
});

test('buildXmpPacket omits rating attributes when rating is 0 or omitted', () => {
  const xmlNone = buildXmpPacket('Test', 'Desc', ['tag']);
  const xmlZero = buildXmpPacket('Test', 'Desc', ['tag'], false, 0);
  assert.doesNotMatch(xmlNone, /xmp:Rating=/);
  assert.doesNotMatch(xmlNone, /MicrosoftPhoto:Rating=/);
  assert.doesNotMatch(xmlZero, /xmp:Rating=/);
  assert.doesNotMatch(xmlZero, /MicrosoftPhoto:Rating=/);
});

test('embedFullSeoIntoJpeg embeds BOTH EXIF 5-star Rating/RatingPercent and XMP 5-star ratings', async () => {
  const srcBytes = Buffer.from(TINY_JPEG_B64, 'base64');
  const srcBlob = new Blob([srcBytes], { type: 'image/jpeg' });

  const result = await embedFullSeoIntoJpeg(srcBlob, {
    title: 'Golden Sunset Beach',
    description: 'Golden sunset beach commercial photo',
    keywords: ['sunset', 'beach', 'ocean'],
    author: 'Roy',
    copyright: '2026 Roy',
    rating: 5,
  });

  assert.equal(result.exifApplied, true);
  assert.equal(result.xmpApplied, true);

  const outBuf = Buffer.from(await result.blob.arrayBuffer());
  const parsedExif = piexif.load(outBuf.toString('binary'));
  assert.equal(parsedExif['0th']?.[piexif.ImageIFD.Rating], 5);
  assert.equal(parsedExif['0th']?.[piexif.ImageIFD.RatingPercent], 99);

  const outUtf8 = outBuf.toString('utf8');
  assert.match(outUtf8, /xmp:Rating="5"/);
  assert.match(outUtf8, /MicrosoftPhoto:Rating="99"/);
  assert.match(outUtf8, /<dc:creator>[\s\S]*?<rdf:li>Roy<\/rdf:li>/);
});

test('embedSeoIntoEps embeds DSC comments and XMP packet and is idempotent on re-embed', async () => {
  const sampleEps = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    '%%Creator: Adobe Illustrator(R) 28.0',
    '%%Title: (old_title.eps)',
    '%%BoundingBox: 0 0 1000 1000',
    '%%EndComments',
    '0 0 moveto 100 100 lineto stroke',
    '%%EOF',
    '',
  ].join('\n');

  const first = await embedSeoIntoEps(
    new Blob([sampleEps], { type: 'application/postscript' }),
    'geometric-pattern.eps',
    {
      title: 'Minimal Geometric Vector Pattern',
      description: 'Clean minimal abstract vector artwork',
      keywords: ['geometric', 'vector', 'pattern'],
      author: 'Utpal Roy',
      copyright: '© 2026 Roy',
      rating: 5,
    }
  );

  assert.equal(first.xmpApplied, true);
  assert.equal(first.dscApplied, true);
  assert.equal(first.method, 'eps-dsc-xmp');

  const text1 = await first.blob.text();
  assert.match(text1, /%%Title: \(Minimal Geometric Vector Pattern\)/);
  assert.match(text1, /%%Keywords: \(geometric, vector, pattern\)/);
  assert.match(text1, /%%Creator: Utpal Roy/);
  assert.match(text1, /%begin_xml_packet: \d+/);
  assert.match(text1, /xmp:Rating="5"/);
  assert.match(text1, /0 0 moveto 100 100 lineto stroke/);

  // Re-embed again and ensure only ONE %begin_xml_packet exists
  const second = await embedSeoIntoEps(first.blob, 'geometric-pattern.eps', {
    title: 'Updated Vector Title',
    description: 'Updated description',
    keywords: ['updated', 'vector'],
    rating: 4,
  });
  const text2 = await second.blob.text();
  assert.equal((text2.match(/%begin_xml_packet:/g) ?? []).length, 1);
  assert.match(text2, /%%Title: \(Updated Vector Title\)/);
  assert.match(text2, /xmp:Rating="4"/);
  assert.match(text2, /0 0 moveto 100 100 lineto stroke/);
});

test('embedSeoIntoEps preserves DOS EPSF binary header and shifts trailing TIFF preview offset accurately', async () => {
  const psText =
    '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 200 200\n%%EndComments\nnewpath 0 0 50 0 360 arc fill\n%%EOF\n';
  const psBuf = Buffer.from(psText, 'latin1');
  const fakeTiff = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0xde, 0xad, 0xbe, 0xef, 0xca, 0xfe]);

  const header = Buffer.alloc(30);
  header[0] = 0xc5;
  header[1] = 0xd0;
  header[2] = 0xd3;
  header[3] = 0xc6;
  header.writeUInt32LE(30, 4); // psOffset
  header.writeUInt32LE(psBuf.length, 8); // psLength
  header.writeUInt32LE(0, 12); // wmfOffset
  header.writeUInt32LE(0, 16); // wmfLength
  header.writeUInt32LE(30 + psBuf.length, 20); // tiffOffset
  header.writeUInt32LE(fakeTiff.length, 24); // tiffLength
  header.writeUInt16LE(0xffff, 28);

  const combined = Buffer.concat([header, psBuf, fakeTiff]);
  const res = await embedSeoIntoEps(new Blob([combined]), 'dos-preview.eps', {
    title: 'DOS Header EPS Test',
    description: 'Vector with embedded TIFF preview',
    keywords: ['eps', 'dos', 'tiff'],
    rating: 5,
  });

  assert.equal(res.method, 'eps-dos-dsc-xmp');
  const out = Buffer.from(await res.blob.arrayBuffer());
  assert.deepEqual(Array.from(out.subarray(0, 4)), [0xc5, 0xd0, 0xd3, 0xc6]);

  const newPsOffset = out.readUInt32LE(4);
  const newPsLength = out.readUInt32LE(8);
  const newTiffOffset = out.readUInt32LE(20);
  const newTiffLength = out.readUInt32LE(24);

  assert.equal(newPsOffset, 30);
  assert.equal(newTiffOffset, newPsOffset + newPsLength);
  assert.equal(newTiffLength, fakeTiff.length);
  assert.deepEqual(out.subarray(newTiffOffset, newTiffOffset + newTiffLength), fakeTiff);
  assert.match(out.subarray(newPsOffset, newPsOffset + newPsLength).toString('utf8'), /DOS Header EPS Test/);
});

function buildMinimalPdf(extraCatalogEntry = '', extraObj?: string): Buffer {
  const chunks: string[] = [];
  const offsets: number[] = [0]; // obj 0 free
  const push = (s: string) => chunks.push(s);
  const currentLen = () => Buffer.byteLength(chunks.join(''), 'latin1');

  push('%PDF-1.5\n');
  offsets.push(currentLen());
  push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R${extraCatalogEntry} >>\nendobj\n`);
  offsets.push(currentLen());
  push(`2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n`);
  if (extraObj) {
    offsets.push(currentLen());
    push(extraObj);
  }

  const xrefPos = currentLen();
  const size = offsets.length;
  push(`xref\n0 ${size}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i < size; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);
  return Buffer.from(chunks.join(''), 'latin1');
}

test('embedSeoIntoAi performs valid ISO 32000 incremental update on PDF-based .ai files without XMP', async () => {
  const srcPdf = buildMinimalPdf();
  const res = await embedSeoIntoAi(
    new Blob([new Uint8Array(srcPdf)], { type: 'application/illustrator' }),
    'logo-pack.ai',
    {
      title: 'Modern Brand Logo Pack',
      description: 'Scalable vector logo collection for Adobe Illustrator',
      keywords: ['logo', 'vector', 'brand'],
      author: 'Roy Studio',
      copyright: '© 2026 Roy',
      rating: 5,
    }
  );

  assert.equal(res.xmpApplied, true);
  assert.equal(res.method, 'ai-pdf-incremental-update');
  const out = Buffer.from(await res.blob.arrayBuffer());
  // Original PDF prefix bytes MUST be 100% untouched
  assert.deepEqual(out.subarray(0, srcPdf.length), srcPdf);
  const tailText = out.subarray(srcPdf.length).toString('utf8');
  assert.match(tailText, /\/Type \/Metadata \/Subtype \/XML/);
  assert.match(tailText, /\/Metadata 3 0 R/);
  assert.match(tailText, /Modern Brand Logo Pack/);
  assert.match(tailText, /xmp:Rating="5"/);
  assert.match(tailText, /\/Prev \d+/);
  assert.match(tailText, /startxref\n\d+\n%%EOF/);
});

test('embedSeoIntoAi replaces large uncompressed XMP packet in-place with exact byte length preserved', async () => {
  const paddedExisting =
    `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">Old</rdf:li></rdf:Alt></dc:title></rdf:Description></rdf:RDF></x:xmpmeta>\n` +
    ' '.repeat(2200) +
    `<?xpacket end="w"?>`;
  const metaStreamLen = Buffer.byteLength(paddedExisting, 'utf8');
  const extraObj = `3 0 obj\n<< /Type /Metadata /Subtype /XML /Length ${metaStreamLen} >>\nstream\n${paddedExisting}\nendstream\nendobj\n`;
  const srcPdf = buildMinimalPdf(' /Metadata 3 0 R', extraObj);

  const res = await embedSeoIntoAi(
    new Blob([new Uint8Array(srcPdf)], { type: 'application/illustrator' }),
    'flyer-template.ai',
    {
      title: 'Corporate Flyer Design',
      description: 'Editable vector flyer template',
      keywords: ['flyer', 'corporate', 'illustrator'],
      rating: 5,
    }
  );

  assert.equal(res.xmpApplied, true);
  assert.equal(res.method, 'ai-pdf-xmp-inplace');
  const out = Buffer.from(await res.blob.arrayBuffer());
  assert.equal(out.length, srcPdf.length);
  const outUtf8 = out.toString('utf8');
  assert.match(outUtf8, /Corporate Flyer Design/);
  assert.match(outUtf8, /xmp:Rating="5"/);
});

test('embedSeoIntoAi delegates legacy PostScript .ai files to EPS embedder', async () => {
  const legacyAi = '%!PS-Adobe-3.0\n%%Creator: Adobe Illustrator(R) 8.0\n%%EndComments\nstroke\n';
  const res = await embedSeoIntoAi(new Blob([legacyAi]), 'legacy-vector.ai', {
    title: 'Legacy AI Vector',
    description: 'PostScript AI artwork',
    keywords: ['legacy', 'vector'],
    rating: 4,
  });
  assert.equal(res.xmpApplied, true);
  assert.equal(res.method, 'ai-postscript-eps');
  const text = await res.blob.text();
  assert.match(text, /%%Title: \(Legacy AI Vector\)/);
  assert.match(text, /%begin_xml_packet:/);
});

test('embedSeoIntoSvg embeds title, desc, and XML-safe XMP metadata and replaces cleanly on re-embed', async () => {
  const sampleSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Old</title><circle cx="256" cy="256" r="120" fill="#0f766e"/></svg>';
  const res = await embedSeoIntoSvg(new Blob([sampleSvg], { type: 'image/svg+xml' }), 'badge.svg', {
    title: 'Teal Circle Badge',
    description: 'Minimalist teal geometric icon',
    keywords: ['badge', 'icon', 'teal'],
    author: 'Roy',
    rating: 5,
  });

  assert.equal(res.xmpApplied, true);
  assert.equal(res.method, 'svg-xmp-xml');
  const text = await res.blob.text();
  assert.match(text, /<title>Teal Circle Badge<\/title>/);
  assert.match(text, /<desc>Minimalist teal geometric icon<\/desc>/);
  assert.match(text, /<metadata>[\s\S]*?xmp:Rating="5"[\s\S]*?<\/metadata>/);
  assert.match(text, /<circle cx="256" cy="256" r="120" fill="#0f766e"\/>/);
  assert.equal((text.match(/<title>/g) ?? []).length, 1);
});

test('detectOfflineSeoFormat and embedFullSeoIntoFile dispatch correctly', async () => {
  assert.equal(detectOfflineSeoFormat('photo.jpg'), 'JPG');
  assert.equal(detectOfflineSeoFormat('art.EPS'), 'EPS');
  assert.equal(detectOfflineSeoFormat('design.ai'), 'AI');
  assert.equal(detectOfflineSeoFormat('icon.svg'), 'SVG');
  assert.equal(detectOfflineSeoFormat('clip.mp4'), null);

  const svgRes = await embedFullSeoIntoFile(
    new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/svg+xml' }),
    'test.svg',
    { title: 'Dispatch Test', description: 'SVG dispatch', keywords: ['svg'] }
  );
  assert.equal(svgRes.format, 'SVG');
  assert.equal(svgRes.xmpApplied, true);
});
