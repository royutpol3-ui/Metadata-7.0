import piexif from 'piexifjs';
import {
  buildXmpPacket,
  embedXmpIntoJpeg,
  RATING_PERCENT_MAP,
} from '../utils/jpegMetadata';

export type OfflineSeoFormat = 'JPG' | 'EPS' | 'AI' | 'SVG';

export interface SeoEmbedOptions {
  title: string;
  description: string;
  keywords: string[];
  author?: string;
  copyright?: string;
  rating?: number;
  generativeAi?: boolean;
}

export interface SeoEmbedResult {
  blob: Blob;
  format: OfflineSeoFormat;
  exifApplied: boolean;
  xmpApplied: boolean;
  dscApplied?: boolean;
  method:
    | 'jpeg-exif-xmp'
    | 'eps-dsc-xmp'
    | 'eps-dos-dsc-xmp'
    | 'ai-pdf-xmp-inplace'
    | 'ai-pdf-incremental-update'
    | 'ai-postscript-eps'
    | 'svg-xmp-xml'
    | 'sidecar-fallback';
  sidecarBlob?: Blob;
  sidecarFilename?: string;
  sidecarRequired?: boolean;
  message: string;
}

const DOS_EPS_MAGIC = [0xc5, 0xd0, 0xd3, 0xc6];

function strToUtf16LeBytes(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes.push(code & 0xff, (code >> 8) & 0xff);
  }
  bytes.push(0, 0);
  return bytes;
}

function toAsciiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapePostScriptParen(text: string): string {
  return toAsciiSafe(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function uint8ToBinaryString(bytes: Uint8Array): string {
  let out = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return out;
}

function binaryStringToUint8(bin: string): Uint8Array {
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i) & 0xff;
  }
  return out;
}

function asciiToUint8(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatUint8(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  const v = value >>> 0;
  bytes[offset] = v & 0xff;
  bytes[offset + 1] = (v >> 8) & 0xff;
  bytes[offset + 2] = (v >> 16) & 0xff;
  bytes[offset + 3] = (v >> 24) & 0xff;
}

function isDosEpsHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 30 &&
    bytes[0] === DOS_EPS_MAGIC[0] &&
    bytes[1] === DOS_EPS_MAGIC[1] &&
    bytes[2] === DOS_EPS_MAGIC[2] &&
    bytes[3] === DOS_EPS_MAGIC[3]
  );
}

function normalizeRating(rating?: number): number | null {
  return typeof rating === 'number' && rating >= 1 && rating <= 5 ? Math.round(rating) : null;
}

function stripExt(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

export function getSidecarFilename(filename: string): string {
  return `${stripExt(filename)}.xmp`;
}

export function detectOfflineSeoFormat(
  filename: string,
  mimeType = ''
): OfflineSeoFormat | null {
  const ext = filename.includes('.') ? filename.split('.').pop()?.toLowerCase() ?? '' : '';
  const mime = mimeType.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg' || mime === 'image/jpeg') return 'JPG';
  if (ext === 'eps' || mime === 'application/postscript' || mime === 'image/x-eps') return 'EPS';
  if (ext === 'ai' || mime === 'application/illustrator') return 'AI';
  if (ext === 'svg' || mime === 'image/svg+xml') return 'SVG';
  return null;
}

export function isOfflineSeoFormat(format?: string | null): format is OfflineSeoFormat {
  return format === 'JPG' || format === 'EPS' || format === 'AI' || format === 'SVG';
}

export function buildXmpSidecarBlob(opts: SeoEmbedOptions): Blob {
  const normalizedRating = normalizeRating(opts.rating);
  const xml = buildXmpPacket(
    opts.title.trim(),
    opts.description.trim() || opts.title.trim(),
    opts.keywords.map((k) => k.trim()).filter(Boolean),
    Boolean(opts.generativeAi),
    normalizedRating ?? undefined,
    { author: opts.author, copyright: opts.copyright, includeBom: true }
  );
  return new Blob([xml], { type: 'application/rdf+xml;charset=utf-8' });
}

function applyTagsToExif0th(
  ifd0: Record<number, unknown>,
  opts: SeoEmbedOptions,
  normalizedRating: number | null
): void {
  const title = opts.title.trim();
  const desc = opts.description.trim() || title;
  const kwList = opts.keywords.map((k) => k.trim()).filter(Boolean);

  if (title) {
    ifd0[piexif.ImageIFD.ImageDescription] = toAsciiSafe(desc);
    ifd0[piexif.ImageIFD.XPTitle] = strToUtf16LeBytes(title);
    ifd0[piexif.ImageIFD.XPSubject] = strToUtf16LeBytes(title);
  }
  if (desc) {
    ifd0[piexif.ImageIFD.XPComment] = strToUtf16LeBytes(desc);
  }
  if (kwList.length > 0) {
    ifd0[piexif.ImageIFD.XPKeywords] = strToUtf16LeBytes(kwList.join('; '));
  }
  if (opts.author?.trim()) {
    ifd0[piexif.ImageIFD.Artist] = toAsciiSafe(opts.author.trim());
    ifd0[piexif.ImageIFD.XPAuthor] = strToUtf16LeBytes(opts.author.trim());
  }
  if (opts.copyright?.trim()) {
    ifd0[piexif.ImageIFD.Copyright] = toAsciiSafe(opts.copyright.trim());
  }
  if (normalizedRating !== null) {
    ifd0[piexif.ImageIFD.Rating] = normalizedRating;
    ifd0[piexif.ImageIFD.RatingPercent] = RATING_PERCENT_MAP[normalizedRating] ?? 99;
  }
}

/**
 * Losslessly embeds BOTH Windows 11/macOS EXIF tags (via piexifjs, including
 * Rating + RatingPercent) AND XMP Dublin Core + xmp:Rating + MicrosoftPhoto:Rating
 * tags into a JPG copy so 5-star ratings appear reliably in Windows File Explorer,
 * Adobe Bridge, and stock agencies.
 */
export async function embedFullSeoIntoJpeg(
  file: Blob,
  opts: SeoEmbedOptions
): Promise<{ blob: Blob; exifApplied: boolean; xmpApplied: boolean; message: string }> {
  let currentBlob: Blob = file;
  let exifApplied = false;
  let xmpApplied = false;

  const normalizedRating = normalizeRating(opts.rating);

  // Step 1: Inject Windows Explorer / macOS EXIF tags
  try {
    const buf = new Uint8Array(await currentBlob.arrayBuffer());
    const bin = uint8ToBinaryString(buf);
    let dumped: string | null = null;

    try {
      const existingExif = piexif.load(bin);
      if (!existingExif['0th']) existingExif['0th'] = {};
      applyTagsToExif0th(existingExif['0th'] as Record<number, unknown>, opts, normalizedRating);
      dumped = piexif.dump(existingExif);
    } catch {
      const freshExif = { '0th': {}, Exif: {}, GPS: {}, Interop: {}, '1st': {}, thumbnail: null };
      applyTagsToExif0th(freshExif['0th'] as Record<number, unknown>, opts, normalizedRating);
      dumped = piexif.dump(freshExif);
    }

    const inserted = piexif.insert(dumped, bin);
    const outBytes = binaryStringToUint8(inserted);
    currentBlob = new Blob([toArrayBuffer(outBytes)], { type: 'image/jpeg' });
    exifApplied = true;
  } catch {
    exifApplied = false;
  }

  // Step 2: Inject XMP Dublin Core + xmp:Rating + MicrosoftPhoto:Rating packet
  try {
    const xmpResult = await embedXmpIntoJpeg(
      currentBlob,
      'image.jpg',
      opts.title.trim(),
      opts.description.trim() || opts.title.trim(),
      opts.keywords.map((k) => k.trim()).filter(Boolean),
      Boolean(opts.generativeAi),
      normalizedRating ?? undefined,
      { author: opts.author, copyright: opts.copyright }
    );
    if (xmpResult.ok && xmpResult.blob) {
      currentBlob = xmpResult.blob;
      xmpApplied = true;
    }
  } catch {
    xmpApplied = false;
  }

  const parts: string[] = [];
  if (exifApplied) parts.push('EXIF (Windows/macOS)');
  if (xmpApplied) parts.push('XMP (Adobe/Bridge)');
  const ratingText = normalizedRating ? ` • ${normalizedRating}★` : '';
  const message =
    parts.length > 0
      ? `সফলভাবে ${parts.join(' + ')}${ratingText} ট্যাগ এম্বেড হয়েছে।`
      : 'মেটাডেটা এম্বেড করা যায়নি; মূল ফাইলটি অপরিবর্তিত আছে।';

  return { blob: currentBlob, exifApplied, xmpApplied, message };
}

function detectNewline(text: string): string {
  const crlf = text.indexOf('\r\n');
  const lf = text.indexOf('\n');
  const cr = text.indexOf('\r');
  if (crlf !== -1 && (lf === -1 || crlf < lf) && (cr === -1 || crlf <= cr)) return '\r\n';
  if (cr !== -1 && (lf === -1 || cr < lf)) return '\r';
  return '\n';
}

function stripExistingXmlPacketsInPs(psBytes: Uint8Array): Uint8Array {
  const text = new TextDecoder('latin1').decode(psBytes);
  const scanLimit = Math.min(text.length, 2_500_000);
  const head = text.slice(0, scanLimit);

  // Strip Adobe Illustrator %begin_xml_packet ... %end_xml_packet blocks
  const cleaned = head.replace(
    /%begin_xml_packet[^\r\n]*(?:\r\n|\n|\r)[\s\S]*?%end_xml_packet(?:\r\n|\n|\r)?/gi,
    ''
  );
  if (cleaned.length === head.length) {
    return psBytes;
  }
  return concatUint8([asciiToUint8(cleaned), psBytes.subarray(scanLimit)]);
}

function patchPostScriptStreamWithSeo(psBytesInput: Uint8Array, opts: SeoEmbedOptions): Uint8Array {
  const psBytes = stripExistingXmlPacketsInPs(psBytesInput);
  const scanLen = Math.min(psBytes.length, 262_144);
  const headText = new TextDecoder('latin1').decode(psBytes.subarray(0, scanLen));
  const nl = detectNewline(headText);

  const normalizedRating = normalizeRating(opts.rating);
  const title = opts.title.trim();
  const desc = opts.description.trim() || title;
  const kwList = opts.keywords.map((k) => k.trim()).filter(Boolean);
  const author = opts.author?.trim() ?? '';

  const xmpXml = buildXmpPacket(
    title,
    desc,
    kwList,
    Boolean(opts.generativeAi),
    normalizedRating ?? undefined,
    { author: opts.author, copyright: opts.copyright, includeBom: true }
  );
  const xmpBytes = new TextEncoder().encode(xmpXml);
  const packetOpen = asciiToUint8(`%begin_xml_packet: ${xmpBytes.length}${nl}`);
  const packetClose = asciiToUint8(`${nl}%end_xml_packet${nl}`);
  const xmpBlockBytes = concatUint8([packetOpen, xmpBytes, packetClose]);

  const dscLines: string[] = [];
  if (title) dscLines.push(`%%Title: (${escapePostScriptParen(title)})`);
  if (kwList.length > 0) dscLines.push(`%%Keywords: (${escapePostScriptParen(kwList.join(', '))})`);
  if (author) dscLines.push(`%%Creator: ${toAsciiSafe(author)}`);

  // Find %%EndComments inside the DSC header region
  const endCommentsMatch = headText.match(/^(%%EndComments[^\r\n]*)(\r\n|\n|\r)?/m);

  if (endCommentsMatch && endCommentsMatch.index !== undefined) {
    let headerSection = headText.slice(0, endCommentsMatch.index);
    const endCommentsLine = endCommentsMatch[1] + (endCommentsMatch[2] || nl);
    const restStart = endCommentsMatch.index + endCommentsMatch[0].length;

    // Remove previous DSC metadata tags we are overriding (preserve %%Creator if no author set)
    if (title) headerSection = headerSection.replace(/^%%Title:[^\r\n]*(?:\r\n|\n|\r)?/gm, '');
    if (kwList.length > 0)
      headerSection = headerSection.replace(/^%%Keywords:[^\r\n]*(?:\r\n|\n|\r)?/gm, '');
    if (author) headerSection = headerSection.replace(/^%%Creator:[^\r\n]*(?:\r\n|\n|\r)?/gm, '');

    if (headerSection.length > 0 && !headerSection.endsWith('\n') && !headerSection.endsWith('\r')) {
      headerSection += nl;
    }
    if (dscLines.length > 0) {
      headerSection += dscLines.join(nl) + nl;
    }

    const prefixBytes = asciiToUint8(headerSection + endCommentsLine);
    const restBytes = psBytes.subarray(restStart);
    return concatUint8([prefixBytes, xmpBlockBytes, restBytes]);
  }

  // Fallback for EPS/PS files without %%EndComments: inject right after the first %! line
  const firstLineMatch = headText.match(/^(%![^\r\n]*)(\r\n|\n|\r)?/);
  if (firstLineMatch) {
    const firstLine = firstLineMatch[1] + (firstLineMatch[2] || nl);
    const restBytes = psBytes.subarray(firstLineMatch[0].length);
    const dscPrefix = dscLines.length > 0 ? `${dscLines.join(nl)}${nl}%%EndComments${nl}` : '';
    return concatUint8([asciiToUint8(firstLine + dscPrefix), xmpBlockBytes, restBytes]);
  }

  const dscPrefix = `%!PS-Adobe-3.0 EPSF-3.0${nl}${dscLines.join(nl)}${nl}%%EndComments${nl}`;
  return concatUint8([asciiToUint8(dscPrefix), xmpBlockBytes, psBytes]);
}

/**
 * Losslessly embeds Adobe XMP metadata (dc:title, dc:description, dc:subject,
 * dc:creator, dc:rights, xmp:Rating) AND PostScript DSC comments (%%Title,
 * %%Keywords, %%Creator) into ASCII or DOS binary-header EPS files without
 * altering any vector artwork paths or embedded TIFF/WMF previews.
 */
export async function embedSeoIntoEps(
  file: Blob,
  filename: string,
  opts: SeoEmbedOptions,
  targetFormat: 'EPS' | 'AI' = 'EPS'
): Promise<SeoEmbedResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const normalizedRating = normalizeRating(opts.rating);
  const ratingText = normalizedRating ? ` • ${normalizedRating}★` : '';

  if (isDosEpsHeader(bytes)) {
    const psOffset = readUint32LE(bytes, 4);
    const psLength = readUint32LE(bytes, 8);
    const wmfOffset = readUint32LE(bytes, 12);
    const wmfLength = readUint32LE(bytes, 16);
    const tiffOffset = readUint32LE(bytes, 20);
    const tiffLength = readUint32LE(bytes, 24);

    if (psOffset >= 30 && psLength > 0 && psOffset + psLength <= bytes.length) {
      const psEnd = psOffset + psLength;
      const newPsBytes = patchPostScriptStreamWithSeo(bytes.subarray(psOffset, psEnd), opts);
      const delta = newPsBytes.length - psLength;

      const header = bytes.slice(0, 30);
      writeUint32LE(header, 8, newPsBytes.length);
      if (wmfLength > 0 && wmfOffset >= psEnd) {
        writeUint32LE(header, 12, wmfOffset + delta);
      }
      if (tiffLength > 0 && tiffOffset >= psEnd) {
        writeUint32LE(header, 20, tiffOffset + delta);
      }
      // 0xFFFF tells readers to ignore the optional 16-bit header checksum
      header[28] = 0xff;
      header[29] = 0xff;

      const beforePs = bytes.subarray(30, psOffset);
      const afterPs = bytes.subarray(psEnd);
      const outBytes = concatUint8([header, beforePs, newPsBytes, afterPs]);
      const blob = new Blob([toArrayBuffer(outBytes)], { type: 'application/postscript' });
      return {
        blob,
        format: targetFormat,
        exifApplied: false,
        xmpApplied: true,
        dscApplied: true,
        method: 'eps-dos-dsc-xmp',
        sidecarBlob: buildXmpSidecarBlob(opts),
        sidecarFilename: getSidecarFilename(filename),
        message: `সফলভাবে ${targetFormat} (DOS EPSF Preview নিরাপদ রেখে) XMP + DSC${ratingText} ট্যাগ এম্বেড হয়েছে।`,
      };
    }
  }

  const outBytes = patchPostScriptStreamWithSeo(bytes, opts);
  const blob = new Blob([toArrayBuffer(outBytes)], { type: 'application/postscript' });
  return {
    blob,
    format: targetFormat,
    exifApplied: false,
    xmpApplied: true,
    dscApplied: true,
    method: targetFormat === 'AI' ? 'ai-postscript-eps' : 'eps-dsc-xmp',
    sidecarBlob: buildXmpSidecarBlob(opts),
    sidecarFilename: getSidecarFilename(filename),
    message: `সফলভাবে ${targetFormat} ফাইলে XMP (Adobe/Bridge) + DSC${ratingText} ট্যাগ এম্বেড হয়েছে।`,
  };
}

interface XpacketSpan {
  start: number;
  end: number;
  length: number;
  text: string;
}

function findUncompressedXpacketSpans(bytes: Uint8Array): XpacketSpan[] {
  const latin = new TextDecoder('latin1').decode(bytes);
  const spans: XpacketSpan[] = [];
  let cursor = 0;

  while (cursor < latin.length) {
    const start = latin.indexOf('<?xpacket begin=', cursor);
    if (start === -1) break;
    const endMarker = latin.indexOf('<?xpacket end=', start);
    if (endMarker === -1) break;
    const close = latin.indexOf('?>', endMarker);
    if (close === -1) break;
    const end = close + 2;
    const slice = latin.slice(start, end);
    // Guard against bogus matches spanning huge compressed chunks
    if (slice.length > 80 && slice.length < 512_000 && slice.includes('<x:xmpmeta')) {
      spans.push({ start, end, length: end - start, text: slice });
    }
    cursor = end;
  }
  return spans;
}

function buildPaddedXmpBytes(xmlWithoutEndPadding: string, targetByteLength: number): Uint8Array | null {
  const endMatch = xmlWithoutEndPadding.match(/<\?xpacket end="[wr]"\?>$/);
  if (!endMatch) return null;
  const endTag = endMatch[0];
  const body = xmlWithoutEndPadding.slice(0, xmlWithoutEndPadding.length - endTag.length);
  const enc = new TextEncoder();
  const bodyBytes = enc.encode(body);
  const endBytes = enc.encode(endTag);
  const padNeeded = targetByteLength - (bodyBytes.length + endBytes.length);
  if (padNeeded < 0) return null;

  const out = new Uint8Array(targetByteLength);
  out.set(bodyBytes, 0);
  out.fill(0x20, bodyBytes.length, bodyBytes.length + padNeeded);
  out.set(endBytes, bodyBytes.length + padNeeded);
  return out;
}

function findLastRegexMatch(text: string, regex: RegExp): RegExpExecArray | null {
  const globalFlags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, globalFlags);
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    last = m;
    if (m.index === re.lastIndex) re.lastIndex += 1;
  }
  return last;
}

function findObjectOffsetInClassicXrefChain(
  latin: string,
  startXrefOffset: number,
  targetObjNum: number
): number | null {
  let currentXrefOffset = startXrefOffset;
  const visited = new Set<number>();

  for (let hop = 0; hop < 16; hop++) {
    if (
      !Number.isFinite(currentXrefOffset) ||
      currentXrefOffset < 0 ||
      currentXrefOffset >= latin.length ||
      visited.has(currentXrefOffset)
    ) {
      return null;
    }
    visited.add(currentXrefOffset);

    if (!latin.slice(currentXrefOffset, currentXrefOffset + 4).startsWith('xref')) {
      return null;
    }

    const trailerIdx = latin.indexOf('trailer', currentXrefOffset);
    if (trailerIdx === -1) return null;

    const xrefSection = latin.slice(currentXrefOffset + 4, trailerIdx);
    const lines = xrefSection.split(/\r\n|\n|\r/);
    let i = 0;
    while (i < lines.length) {
      const header = lines[i].trim();
      i += 1;
      if (!header) continue;
      const hm = header.match(/^(\d+)\s+(\d+)$/);
      if (!hm) continue;
      const firstObj = parseInt(hm[1], 10);
      const count = parseInt(hm[2], 10);
      for (let k = 0; k < count && i < lines.length; k++, i++) {
        const entry = lines[i].trim();
        if (firstObj + k === targetObjNum) {
          const em = entry.match(/^(\d{10})\s+(\d{5})\s+([nf])/);
          if (em && em[3] === 'n') {
            return parseInt(em[1], 10);
          }
        }
      }
    }

    const trailerTail = latin.slice(trailerIdx, Math.min(latin.length, trailerIdx + 2048));
    const prevMatch = trailerTail.match(/\/Prev\s+(\d+)/);
    if (!prevMatch) return null;
    currentXrefOffset = parseInt(prevMatch[1], 10);
  }
  return null;
}

function extractTopLevelPdfDict(text: string, startIndex: number): { dict: string; endIndex: number } | null {
  const open = text.indexOf('<<', startIndex);
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < text.length - 1; i++) {
    if (text[i] === '<' && text[i + 1] === '<') {
      depth += 1;
      i += 1;
    } else if (text[i] === '>' && text[i + 1] === '>') {
      depth -= 1;
      i += 1;
      if (depth === 0) {
        return { dict: text.slice(open, i + 1), endIndex: i + 1 };
      }
    }
  }
  return null;
}

function removeTopLevelPdfKeyRef(dict: string, keyName: string): string {
  // Remove /Metadata <num> <gen> R ONLY at depth 1 inside the dictionary
  const inner = dict.slice(2, -2);
  let out = '';
  let depth = 0;
  let i = 0;
  const keyToken = `/${keyName}`;

  while (i < inner.length) {
    if (inner[i] === '<' && inner[i + 1] === '<') {
      depth += 1;
      out += '<<';
      i += 2;
      continue;
    }
    if (inner[i] === '>' && inner[i + 1] === '>') {
      depth = Math.max(0, depth - 1);
      out += '>>';
      i += 2;
      continue;
    }
    if (depth === 0 && inner.startsWith(keyToken, i)) {
      const after = inner.slice(i + keyToken.length);
      const refMatch = after.match(/^\s+\d+\s+\d+\s+R(?=\s|$|\/|\[|\(|<|>)/);
      if (refMatch) {
        i += keyToken.length + refMatch[0].length;
        continue;
      }
    }
    out += inner[i];
    i += 1;
  }

  return `<<${out}>>`;
}

function appendPdfIncrementalXmpUpdate(
  bytes: Uint8Array,
  xmpBytes: Uint8Array
): Uint8Array | null {
  const latin = new TextDecoder('latin1').decode(bytes);
  const tailStart = Math.max(0, latin.length - 65_536);
  const tail = latin.slice(tailStart);

  const startXrefMatch = findLastRegexMatch(tail, /startxref\s+(\d+)/);
  if (!startXrefMatch) return null;
  const prevStartXref = parseInt(startXrefMatch[1], 10);
  if (!Number.isFinite(prevStartXref) || prevStartXref <= 0 || prevStartXref >= latin.length) {
    return null;
  }

  // Only perform classic xref incremental update when the previous xref is ASCII "xref"
  if (!latin.slice(prevStartXref, prevStartXref + 4).startsWith('xref')) {
    return null;
  }

  const trailerMatch = findLastRegexMatch(tail.slice(0, startXrefMatch.index), /trailer\s*<</);
  if (!trailerMatch) return null;
  const trailerAbsolutePos = tailStart + trailerMatch.index;
  const trailerDictInfo = extractTopLevelPdfDict(latin, trailerAbsolutePos);
  if (!trailerDictInfo) return null;

  const trailerDict = trailerDictInfo.dict;
  const sizeMatch = trailerDict.match(/\/Size\s+(\d+)/);
  const rootMatch = trailerDict.match(/\/Root\s+(\d+)\s+(\d+)\s+R/);
  if (!sizeMatch || !rootMatch) return null;

  const oldSize = parseInt(sizeMatch[1], 10);
  const rootNum = parseInt(rootMatch[1], 10);
  const rootGen = parseInt(rootMatch[2], 10);
  if (!Number.isFinite(oldSize) || !Number.isFinite(rootNum) || rootNum >= oldSize) {
    return null;
  }

  const rootOffset = findObjectOffsetInClassicXrefChain(latin, prevStartXref, rootNum);
  if (rootOffset === null) return null;

  const objHeader = latin.slice(rootOffset, Math.min(latin.length, rootOffset + 64));
  const objMatch = objHeader.match(new RegExp(`^\\s*${rootNum}\\s+${rootGen}\\s+obj\\b`));
  if (!objMatch) return null;

  const catalogDictInfo = extractTopLevelPdfDict(latin, rootOffset + objMatch[0].length);
  if (!catalogDictInfo) return null;

  const metaObjNum = oldSize;
  const newSize = oldSize + 1;
  const cleanedCatalog = removeTopLevelPdfKeyRef(catalogDictInfo.dict, 'Metadata');
  const updatedCatalog = `<< /Metadata ${metaObjNum} 0 R ${cleanedCatalog.slice(2)}`;

  const pad10 = (n: number) => String(n).padStart(10, '0');
  const pad5 = (n: number) => String(n).padStart(5, '0');

  const leadingNewline = bytes[bytes.length - 1] === 0x0a || bytes[bytes.length - 1] === 0x0d ? '' : '\n';
  const chunks: Uint8Array[] = [bytes];
  let cursor = bytes.length;

  const pushAscii = (s: string) => {
    const u = asciiToUint8(s);
    chunks.push(u);
    cursor += u.length;
  };
  const pushBytes = (u: Uint8Array) => {
    chunks.push(u);
    cursor += u.length;
  };

  if (leadingNewline) pushAscii(leadingNewline);

  // 1. Metadata stream object
  const metaOffset = cursor;
  pushAscii(`${metaObjNum} 0 obj\n<< /Type /Metadata /Subtype /XML /Length ${xmpBytes.length} >>\nstream\n`);
  pushBytes(xmpBytes);
  pushAscii(`\nendstream\nendobj\n`);

  // 2. Updated Catalog object
  const newRootOffset = cursor;
  pushAscii(`${rootNum} ${rootGen} obj\n${updatedCatalog}\nendobj\n`);

  // 3. Classic xref table (sorted subsections)
  const newXrefOffset = cursor;
  const xrefEntries = [
    { objNum: rootNum, gen: rootGen, offset: newRootOffset },
    { objNum: metaObjNum, gen: 0, offset: metaOffset },
  ].sort((a, b) => a.objNum - b.objNum);

  let xrefText = 'xref\n';
  let idx = 0;
  while (idx < xrefEntries.length) {
    const startObj = xrefEntries[idx].objNum;
    let endIdx = idx;
    while (
      endIdx + 1 < xrefEntries.length &&
      xrefEntries[endIdx + 1].objNum === xrefEntries[endIdx].objNum + 1
    ) {
      endIdx += 1;
    }
    const count = endIdx - idx + 1;
    xrefText += `${startObj} ${count}\n`;
    for (let k = idx; k <= endIdx; k++) {
      xrefText += `${pad10(xrefEntries[k].offset)} ${pad5(xrefEntries[k].gen)} n \n`;
    }
    idx = endIdx + 1;
  }

  const idMatch = trailerDict.match(/\/ID\s*(\[[\s\S]*?\])/);
  const idPart = idMatch ? ` /ID ${idMatch[1]}` : '';
  const trailerText =
    `trailer\n<< /Size ${newSize} /Root ${rootNum} ${rootGen} R /Prev ${prevStartXref}${idPart} >>\n` +
    `startxref\n${newXrefOffset}\n%%EOF\n`;

  pushAscii(xrefText + trailerText);
  return concatUint8(chunks);
}

/**
 * Safely embeds Adobe XMP metadata into Adobe Illustrator (.ai) files:
 * - Legacy PostScript .ai files delegate to the EPS DSC+XMP embedder.
 * - PDF-based .ai files first try exact-length in-place XMP replacement (zero
 *   offset change, works on compressed xref PDF 1.5+ files too), then classic
 *   ISO 32000 PDF incremental update, and if neither is safe, return the
 *   original .ai untouched with a companion .xmp sidecar file.
 */
export async function embedSeoIntoAi(
  file: Blob,
  filename: string,
  opts: SeoEmbedOptions
): Promise<SeoEmbedResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const headAscii = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 32)));

  // Legacy PostScript Illustrator (.ai) or DOS EPSF
  if (isDosEpsHeader(bytes) || headAscii.startsWith('%!')) {
    return embedSeoIntoEps(file, filename, opts, 'AI');
  }

  const normalizedRating = normalizeRating(opts.rating);
  const ratingText = normalizedRating ? ` • ${normalizedRating}★` : '';
  const xmpXml = buildXmpPacket(
    opts.title.trim(),
    opts.description.trim() || opts.title.trim(),
    opts.keywords.map((k) => k.trim()).filter(Boolean),
    Boolean(opts.generativeAi),
    normalizedRating ?? undefined,
    { author: opts.author, copyright: opts.copyright, includeBom: true }
  );
  const xmpBytes = new TextEncoder().encode(xmpXml);
  const sidecarBlob = buildXmpSidecarBlob(opts);
  const sidecarFilename = getSidecarFilename(filename);

  if (headAscii.startsWith('%PDF-')) {
    // Strategy 1: Exact-length in-place XMP packet replacement (prefer largest Dublin Core packet)
    const spans = findUncompressedXpacketSpans(bytes);
    const viable = spans
      .filter((s) => s.length >= xmpBytes.length)
      .sort((a, b) => {
        const aDc = /dc:|xmp:|xap:/.test(a.text) ? 1 : 0;
        const bDc = /dc:|xmp:|xap:/.test(b.text) ? 1 : 0;
        if (aDc !== bDc) return bDc - aDc;
        return b.length - a.length;
      });

    if (viable.length > 0) {
      const target = viable[0];
      const padded = buildPaddedXmpBytes(xmpXml, target.length);
      if (padded && padded.length === target.length) {
        const out = bytes.slice();
        out.set(padded, target.start);
        return {
          blob: new Blob([toArrayBuffer(out)], { type: 'application/illustrator' }),
          format: 'AI',
          exifApplied: false,
          xmpApplied: true,
          method: 'ai-pdf-xmp-inplace',
          sidecarBlob,
          sidecarFilename,
          message: `সফলভাবে .AI (PDF-compatible) ফাইলে XMP${ratingText} ট্যাগ সরাসরি আপডেট হয়েছে।`,
        };
      }
    }

    // Strategy 2: Classic ISO 32000 PDF incremental update
    const updated = appendPdfIncrementalXmpUpdate(bytes, xmpBytes);
    if (updated) {
      return {
        blob: new Blob([toArrayBuffer(updated)], { type: 'application/illustrator' }),
        format: 'AI',
        exifApplied: false,
        xmpApplied: true,
        method: 'ai-pdf-incremental-update',
        sidecarBlob,
        sidecarFilename,
        message: `সফলভাবে .AI (PDF incremental XMP) ফাইলে SEO${ratingText} ট্যাগ এম্বেড হয়েছে।`,
      };
    }
  }

  // Strategy 3: Safe fallback — never corrupt unknown/compressed .ai binaries
  return {
    blob: file,
    format: 'AI',
    exifApplied: false,
    xmpApplied: false,
    method: 'sidecar-fallback',
    sidecarBlob,
    sidecarFilename,
    sidecarRequired: true,
    message:
      'এই .AI ফাইলটি compressed XRef ব্যবহার করছে, তাই ফাইল নিরাপদ রেখে পাশে .XMP সাইডকার তৈরি করা হয়েছে (Adobe Bridge/Illustrator সাথে সাথে পড়বে)।',
  };
}

function stripRootSvgMetaTag(body: string, tagName: 'title' | 'desc' | 'metadata'): string {
  // Only strip if the tag appears near the top level before drawing primitives (<path, <rect, <circle, <g, etc.)
  const re = new RegExp(`^(\\s*)<${tagName}\\b[^>]*>[\\s\\S]*?<\\/${tagName}>\\s*`, 'i');
  return body.replace(re, '');
}

/**
 * Cleanly embeds <title>, <desc>, and Dublin Core XMP metadata inside an SVG
 * file while preserving all vector paths and attributes untouched.
 */
export async function embedSeoIntoSvg(
  file: Blob,
  filename: string,
  opts: SeoEmbedOptions
): Promise<SeoEmbedResult> {
  const raw = await file.text();
  const normalizedRating = normalizeRating(opts.rating);
  const ratingText = normalizedRating ? ` • ${normalizedRating}★` : '';
  const title = opts.title.trim();
  const desc = opts.description.trim() || title;
  const kwList = opts.keywords.map((k) => k.trim()).filter(Boolean);

  const xmpXml = buildXmpPacket(
    title,
    desc,
    kwList,
    Boolean(opts.generativeAi),
    normalizedRating ?? undefined,
    { author: opts.author, copyright: opts.copyright, includeBom: false }
  );

  const metaParts: string[] = [];
  if (title) metaParts.push(`  <title>${escapeXml(title)}</title>`);
  if (desc) metaParts.push(`  <desc>${escapeXml(desc)}</desc>`);
  metaParts.push(`  <metadata>\n${xmpXml}\n  </metadata>`);
  const metaBlock = `\n${metaParts.join('\n')}\n`;

  const svgOpenMatch = raw.match(/<svg\b[^>]*>/i);
  let output: string;
  if (svgOpenMatch && svgOpenMatch.index !== undefined) {
    const insertPos = svgOpenMatch.index + svgOpenMatch[0].length;
    const before = raw.slice(0, insertPos);
    let after = raw.slice(insertPos);
    // Strip existing leading <title>, <desc>, <metadata> blocks in any order
    for (let pass = 0; pass < 3; pass++) {
      after = stripRootSvgMetaTag(after, 'title');
      after = stripRootSvgMetaTag(after, 'desc');
      after = stripRootSvgMetaTag(after, 'metadata');
    }
    output = `${before}${metaBlock}${after}`;
  } else {
    output = `${raw}${metaBlock}`;
  }

  return {
    blob: new Blob([output], { type: 'image/svg+xml;charset=utf-8' }),
    format: 'SVG',
    exifApplied: false,
    xmpApplied: true,
    method: 'svg-xmp-xml',
    sidecarBlob: buildXmpSidecarBlob(opts),
    sidecarFilename: getSidecarFilename(filename),
    message: `সফলভাবে SVG ফাইলে Title + Desc + XMP${ratingText} ট্যাগ এম্বেড হয়েছে।`,
  };
}

/**
 * Unified offline SEO embedder dispatcher for JPG, EPS, AI, and SVG assets.
 */
export async function embedFullSeoIntoFile(
  file: Blob,
  filename: string,
  opts: SeoEmbedOptions,
  explicitFormat?: OfflineSeoFormat | null
): Promise<SeoEmbedResult> {
  const format = explicitFormat ?? detectOfflineSeoFormat(filename, file.type);

  if (format === 'EPS') {
    return embedSeoIntoEps(file, filename, opts, 'EPS');
  }
  if (format === 'AI') {
    return embedSeoIntoAi(file, filename, opts);
  }
  if (format === 'SVG') {
    return embedSeoIntoSvg(file, filename, opts);
  }

  const jpgRes = await embedFullSeoIntoJpeg(file, opts);
  return {
    blob: jpgRes.blob,
    format: 'JPG',
    exifApplied: jpgRes.exifApplied,
    xmpApplied: jpgRes.xmpApplied,
    method: 'jpeg-exif-xmp',
    sidecarBlob: buildXmpSidecarBlob(opts),
    sidecarFilename: getSidecarFilename(filename),
    message: jpgRes.message,
  };
}
