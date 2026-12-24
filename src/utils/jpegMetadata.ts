export interface JpegSegmentInfo {
  markerHex: string;
  name: string;
  offset: number;
  length: number;
  detail: string;
}

export interface JpegXmpData {
  title: string;
  description: string;
  keywords: string[];
  creators: string[];
  rights: string;
  creatorTool: string;
  rating: number | null;
  ratingPercent: number | null;
  rawXml: string;
}

export interface JpegInspection {
  isValidJpeg: boolean;
  error?: string;
  segments: JpegSegmentInfo[];
  xmp: JpegXmpData | null;
  exif: Record<string, string>;
  comments: string[];
  hasIptc: boolean;
  hasExif: boolean;
  hasXmp: boolean;
  xmpByteLength: number;
  tagCount: number;
}

export interface EmbedXmpResult {
  ok: boolean;
  blob?: Blob;
  filename?: string;
  action?: 'replaced' | 'inserted';
  byteLength?: number;
  error?: string;
  xmpFallbackXml?: string;
}

const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0';
const EXIF_HEADER = 'Exif\0\0';
const MAX_APP1_SEGMENT_BYTES = 65535;

const MARKER_NAMES: Record<number, string> = {
  0xe0: 'APP0 (JFIF)',
  0xe1: 'APP1 (Exif/XMP)',
  0xe2: 'APP2 (ICC Profile)',
  0xec: 'APP12 (Ducky)',
  0xed: 'APP13 (IPTC/Photoshop)',
  0xee: 'APP14 (Adobe)',
  0xfe: 'COM (Comment)',
  0xdb: 'DQT (Quantization)',
  0xc0: 'SOF0 (Baseline DCT)',
  0xc2: 'SOF2 (Progressive DCT)',
  0xc4: 'DHT (Huffman Table)',
  0xdd: 'DRI (Restart Interval)',
  0xda: 'SOS (Image Data)',
};

const EXIF_IFD0_TAGS: Record<number, string> = {
  0x010e: 'ImageDescription',
  0x010f: 'Make',
  0x0110: 'Model',
  0x0131: 'Software',
  0x0132: 'DateTime',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x4746: 'Rating',
  0x4749: 'RatingPercent',
};

function readUint16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 1 >= bytes.length) return 0;
  return littleEndian
    ? bytes[offset] | (bytes[offset + 1] << 8)
    : (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 3 >= bytes.length) return 0;
  if (littleEndian) {
    return (
      (bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)) >>>
      0
    );
  }
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function startsWithAscii(bytes: Uint8Array, offset: number, ascii: string): boolean {
  if (offset + ascii.length > bytes.length) return false;
  for (let i = 0; i < ascii.length; i++) {
    if (bytes[offset + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

function decodeTextSafe(slice: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(slice);
  } catch {
    return new TextDecoder('latin1').decode(slice);
  }
}

function parseExifAsciiTags(payload: Uint8Array): Record<string, string> {
  const tags: Record<string, string> = {};
  if (!startsWithAscii(payload, 0, EXIF_HEADER)) return tags;

  const tiffStart = EXIF_HEADER.length;
  if (tiffStart + 8 > payload.length) return tags;

  const byteOrder0 = payload[tiffStart];
  const byteOrder1 = payload[tiffStart + 1];
  const littleEndian = byteOrder0 === 0x49 && byteOrder1 === 0x49; // "II"
  const bigEndian = byteOrder0 === 0x4d && byteOrder1 === 0x4d; // "MM"
  if (!littleEndian && !bigEndian) return tags;

  const magic = readUint16(payload, tiffStart + 2, littleEndian);
  if (magic !== 42) return tags;

  const ifdOffset = readUint32(payload, tiffStart + 4, littleEndian);
  const dirStart = tiffStart + ifdOffset;
  if (dirStart + 2 > payload.length) return tags;

  const entryCount = readUint16(payload, dirStart, littleEndian);
  const maxEntries = Math.min(entryCount, 128);

  for (let i = 0; i < maxEntries; i++) {
    const entryOffset = dirStart + 2 + i * 12;
    if (entryOffset + 12 > payload.length) break;

    const tagId = readUint16(payload, entryOffset, littleEndian);
    const label = EXIF_IFD0_TAGS[tagId];
    if (!label) continue;

    const fieldType = readUint16(payload, entryOffset + 2, littleEndian);
    const count = readUint32(payload, entryOffset + 4, littleEndian);

    // SHORT (type 3) numeric tags such as Windows Explorer Rating / RatingPercent
    if ((tagId === 0x4746 || tagId === 0x4749) && fieldType === 3 && count >= 1) {
      const val = readUint16(payload, entryOffset + 8, littleEndian);
      tags[label] = tagId === 0x4746 ? `${val} / 5` : `${val}%`;
      continue;
    }

    if (fieldType !== 2 || count === 0 || count > 4096) continue; // ASCII type

    let valueBytes: Uint8Array;
    if (count <= 4) {
      valueBytes = payload.slice(entryOffset + 8, entryOffset + 8 + count);
    } else {
      const valueOffset = tiffStart + readUint32(payload, entryOffset + 8, littleEndian);
      if (valueOffset + count > payload.length) continue;
      valueBytes = payload.slice(valueOffset, valueOffset + count);
    }

    const cleaned = decodeTextSafe(valueBytes).replace(/\0+$/g, '').trim();
    if (cleaned) {
      tags[label] = cleaned;
    }
  }

  return tags;
}

function getElementsByLocalName(root: Element | Document, localName: string): Element[] {
  const all = Array.from(root.getElementsByTagName('*'));
  return all.filter(
    (el) => el.localName === localName || el.tagName.endsWith(`:${localName}`)
  );
}

function extractAltText(parent: Element | null): string {
  if (!parent) return '';
  const liNodes = getElementsByLocalName(parent, 'li');
  if (liNodes.length === 0) return parent.textContent?.trim() ?? '';
  const defaultNode =
    liNodes.find(
      (n) => n.getAttribute('xml:lang') === 'x-default' || n.getAttribute('lang') === 'x-default'
    ) ?? liNodes[0];
  return defaultNode?.textContent?.trim() ?? '';
}

function extractListText(parent: Element | null): string[] {
  if (!parent) return [];
  const liNodes = getElementsByLocalName(parent, 'li');
  if (liNodes.length === 0) {
    const raw = parent.textContent?.trim();
    return raw ? [raw] : [];
  }
  return liNodes.map((n) => n.textContent?.trim() ?? '').filter(Boolean);
}

export function parseXmpXml(xmlRaw: string): JpegXmpData {
  // Trim padding nulls and whitespace outside xpacket
  const xmlClean = xmlRaw.replace(/\0+$/g, '').trim();
  const data: JpegXmpData = {
    title: '',
    description: '',
    keywords: [],
    creators: [],
    rights: '',
    creatorTool: '',
    rating: null,
    ratingPercent: null,
    rawXml: xmlClean,
  };

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlClean, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) throw new Error('Malformed XML');

    const titleNode = getElementsByLocalName(doc, 'title')[0] ?? null;
    const descNode = getElementsByLocalName(doc, 'description')[0] ?? null;
    const subjectNode = getElementsByLocalName(doc, 'subject')[0] ?? null;
    const creatorNode = getElementsByLocalName(doc, 'creator')[0] ?? null;
    const rightsNode = getElementsByLocalName(doc, 'rights')[0] ?? null;
    const toolNode = getElementsByLocalName(doc, 'CreatorTool')[0] ?? null;

    data.title = extractAltText(titleNode);
    data.description = extractAltText(descNode);
    data.keywords = extractListText(subjectNode);
    data.creators = extractListText(creatorNode);
    data.rights = extractAltText(rightsNode);
    data.creatorTool = toolNode?.textContent?.trim() ?? '';

    const descEls = getElementsByLocalName(doc, 'Description');
    for (const d of descEls) {
      if (!data.creatorTool) {
        const attrTool = d.getAttribute('xmp:CreatorTool');
        if (attrTool) data.creatorTool = attrTool.trim();
      }
      const attrRating = d.getAttribute('xmp:Rating');
      if (attrRating !== null && data.rating === null) {
        const n = Number(attrRating);
        if (Number.isFinite(n) && n >= 0 && n <= 5) data.rating = Math.round(n);
      }
      const attrMsRating = d.getAttribute('MicrosoftPhoto:Rating');
      if (attrMsRating !== null && data.ratingPercent === null) {
        const n = Number(attrMsRating);
        if (Number.isFinite(n) && n >= 0 && n <= 100) data.ratingPercent = Math.round(n);
      }
    }

    if (data.rating === null) {
      const rNodes = getElementsByLocalName(doc, 'Rating');
      for (const rn of rNodes) {
        const prefix = rn.tagName.includes(':') ? rn.tagName.split(':')[0].toLowerCase() : '';
        const n = Number(rn.textContent?.trim());
        if (!Number.isFinite(n)) continue;
        if (prefix === 'microsoftphoto') {
          if (data.ratingPercent === null && n >= 0 && n <= 100) data.ratingPercent = Math.round(n);
        } else if (data.rating === null && n >= 0 && n <= 5) {
          data.rating = Math.round(n);
        }
      }
    }
  } catch {
    // Fallback regex extraction if an XMP packet uses non-strict XML escaping
    const matchAlt = (tag: string) => {
      const re = new RegExp(`<dc:${tag}[^>]*>[\\s\\S]*?<rdf:li[^>]*>([\\s\\S]*?)<\\/rdf:li>`, 'i');
      const m = xmlClean.match(re);
      return m?.[1]?.trim() ?? '';
    };
    data.title = matchAlt('title');
    data.description = matchAlt('description');
    const subjMatch = xmlClean.match(/<dc:subject[^>]*>([\s\S]*?)<\/dc:subject>/i);
    if (subjMatch?.[1]) {
      data.keywords = Array.from(subjMatch[1].matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/gi))
        .map((m) => m[1].trim())
        .filter(Boolean);
    }
    const rMatch = xmlClean.match(/xmp:Rating="([0-5])"/i) ?? xmlClean.match(/<xmp:Rating>([0-5])<\/xmp:Rating>/i);
    if (rMatch) data.rating = Number(rMatch[1]);
    const msMatch =
      xmlClean.match(/MicrosoftPhoto:Rating="(\d{1,3})"/i) ??
      xmlClean.match(/<MicrosoftPhoto:Rating>(\d{1,3})<\/MicrosoftPhoto:Rating>/i);
    if (msMatch) data.ratingPercent = Number(msMatch[1]);
  }

  return data;
}

/**
 * Inspects JPEG APP0/APP1 (Exif & XMP)/APP13 (IPTC)/COM segments client-side.
 * Reads at most the first 2 MB (header metadata sits before SOS).
 */
export async function inspectJpegFile(file: Blob): Promise<JpegInspection> {
  const result: JpegInspection = {
    isValidJpeg: false,
    segments: [],
    xmp: null,
    exif: {},
    comments: [],
    hasIptc: false,
    hasExif: false,
    hasXmp: false,
    xmpByteLength: 0,
    tagCount: 0,
  };

  try {
    const slice = file.slice(0, Math.min(file.size, 2_000_000));
    const bytes = new Uint8Array(await slice.arrayBuffer());

    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      result.error = 'File does not start with a valid JPEG SOI marker (0xFF 0xD8).';
      return result;
    }

    result.isValidJpeg = true;
    let offset = 2;

    while (offset + 1 < bytes.length) {
      // Skip any fill 0xFF bytes before marker code
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
      if (offset >= bytes.length) break;

      const marker = bytes[offset];
      offset += 1;

      if (marker === 0xd9) break; // EOI
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue; // Standalone markers
      }

      if (offset + 1 >= bytes.length) break;
      const segLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLength < 2) break;

      const payloadStart = offset + 2;
      const payloadEnd = Math.min(bytes.length, offset + segLength);
      const payload = bytes.slice(payloadStart, payloadEnd);
      const markerHex = `0xFF${marker.toString(16).toUpperCase().padStart(2, '0')}`;
      const segName = MARKER_NAMES[marker] ?? `Marker ${markerHex}`;
      let detail = `${segLength} bytes`;

      if (marker === 0xe1) {
        if (startsWithAscii(payload, 0, XMP_HEADER)) {
          result.hasXmp = true;
          result.xmpByteLength = segLength;
          const xmlStr = decodeTextSafe(payload.slice(XMP_HEADER.length));
          result.xmp = parseXmpXml(xmlStr);
          const count =
            (result.xmp.title ? 1 : 0) +
            (result.xmp.description ? 1 : 0) +
            (result.xmp.keywords.length > 0 ? 1 : 0);
          detail = `XMP packet (${count} core DC tag${count === 1 ? '' : 's'}, ${payload.length} B)`;
        } else if (startsWithAscii(payload, 0, EXIF_HEADER)) {
          result.hasExif = true;
          const exifTags = parseExifAsciiTags(payload);
          result.exif = { ...result.exif, ...exifTags };
          const kCount = Object.keys(exifTags).length;
          detail = kCount > 0 ? `Exif header (${kCount} text tags)` : 'Exif binary header';
        } else {
          detail = `Extended APP1 (${payload.length} B)`;
        }
      } else if (marker === 0xed) {
        result.hasIptc = true;
        detail = `Photoshop / IPTC block (${payload.length} B)`;
      } else if (marker === 0xfe) {
        const comment = decodeTextSafe(payload).replace(/\0+$/g, '').trim();
        if (comment) result.comments.push(comment);
        detail = comment ? comment.slice(0, 60) : 'Empty comment';
      } else if (marker === 0xe0 && startsWithAscii(payload, 0, 'JFIF\0')) {
        const major = payload[5] ?? 1;
        const minor = payload[6] ?? 0;
        detail = `JFIF v${major}.${minor}`;
      }

      result.segments.push({
        markerHex,
        name: segName,
        offset: offset - 2,
        length: segLength + 2,
        detail,
      });

      if (marker === 0xda) break; // Stop at Start of Scan (image bitstream)
      offset += segLength;
    }

    result.tagCount =
      (result.xmp?.title ? 1 : 0) +
      (result.xmp?.description ? 1 : 0) +
      (result.xmp?.keywords.length ? 1 : 0) +
      Object.keys(result.exif).length +
      result.comments.length;
  } catch (err) {
    result.error = err instanceof Error ? err.message : 'Unable to parse JPEG markers.';
  }

  return result;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const RATING_PERCENT_MAP: Record<number, number> = {
  1: 1,
  2: 25,
  3: 50,
  4: 75,
  5: 99,
};

export interface XmpExtraOptions {
  author?: string;
  copyright?: string;
  includeBom?: boolean;
}

export function buildXmpPacket(
  title: string,
  description: string,
  keywords: string[],
  generativeAi = false,
  rating?: number,
  extra?: XmpExtraOptions
): string {
  const safeTitle = escapeXml(title.trim());
  const safeDesc = escapeXml(description.trim());
  const safeAuthor = extra?.author ? escapeXml(extra.author.trim()) : '';
  const safeCopyright = extra?.copyright ? escapeXml(extra.copyright.trim()) : '';
  const kwItems = keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => `          <rdf:li>${escapeXml(k)}</rdf:li>`)
    .join('\n');

  const validRating =
    typeof rating === 'number' && rating >= 1 && rating <= 5 ? Math.round(rating) : null;
  const ratingAttrs = validRating
    ? `\n      xmp:Rating="${validRating}"\n      MicrosoftPhoto:Rating="${RATING_PERCENT_MAP[validRating] ?? 99}"`
    : '';
  const rightsAttrs = safeCopyright
    ? `\n      xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"\n      xmpRights:Marked="True"`
    : '';

  const bom = extra?.includeBom === false ? '' : '\uFEFF';

  const lines: string[] = [
    `<?xpacket begin="${bom}" id="W5M0MpCehiHzreSzNTczkc9d"?>`,
    `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Roy Metadata Pro">`,
    `  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">`,
    `    <rdf:Description rdf:about=""`,
    `      xmlns:dc="http://purl.org/dc/elements/1.1/"`,
    `      xmlns:xmp="http://ns.adobe.com/xap/1.0/"`,
    `      xmlns:MicrosoftPhoto="http://ns.microsoft.com/photo/1.0/"`,
    `      xmp:CreatorTool="Roy Metadata Pro"${ratingAttrs}${rightsAttrs}>`,
  ];

  if (safeTitle) {
    lines.push(
      `      <dc:title>`,
      `        <rdf:Alt>`,
      `          <rdf:li xml:lang="x-default">${safeTitle}</rdf:li>`,
      `        </rdf:Alt>`,
      `      </dc:title>`
    );
  }

  if (safeDesc) {
    lines.push(
      `      <dc:description>`,
      `        <rdf:Alt>`,
      `          <rdf:li xml:lang="x-default">${safeDesc}</rdf:li>`,
      `        </rdf:Alt>`,
      `      </dc:description>`
    );
  }

  if (safeAuthor) {
    lines.push(
      `      <dc:creator>`,
      `        <rdf:Seq>`,
      `          <rdf:li>${safeAuthor}</rdf:li>`,
      `        </rdf:Seq>`,
      `      </dc:creator>`
    );
  }

  if (kwItems) {
    lines.push(
      `      <dc:subject>`,
      `        <rdf:Bag>`,
      kwItems,
      `        </rdf:Bag>`,
      `      </dc:subject>`
    );
  }

  const rightsParts: string[] = [];
  if (safeCopyright) rightsParts.push(safeCopyright);
  if (generativeAi) rightsParts.push('Generative AI Asset');
  if (rightsParts.length > 0) {
    lines.push(
      `      <dc:rights>`,
      `        <rdf:Alt>`,
      `          <rdf:li xml:lang="x-default">${rightsParts.join(' • ')}</rdf:li>`,
      `        </rdf:Alt>`,
      `      </dc:rights>`
    );
  }

  lines.push(
    `    </rdf:Description>`,
    `  </rdf:RDF>`,
    `</x:xmpmeta>`,
    `<?xpacket end="w"?>`
  );

  return lines.join('\n');
}

function makeApp1XmpSegment(xmpXml: string): Uint8Array | null {
  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(XMP_HEADER);
  const xmlBytes = encoder.encode(xmpXml);
  const segmentLengthField = 2 + headerBytes.length + xmlBytes.length;

  if (segmentLengthField > MAX_APP1_SEGMENT_BYTES) {
    return null;
  }

  const out = new Uint8Array(2 + segmentLengthField);
  out[0] = 0xff;
  out[1] = 0xe1;
  out[2] = (segmentLengthField >> 8) & 0xff;
  out[3] = segmentLengthField & 0xff;
  out.set(headerBytes, 4);
  out.set(xmlBytes, 4 + headerBytes.length);
  return out;
}

/**
 * Losslessly embeds XMP dc:title, dc:description, and dc:subject into a copy
 * of a JPEG file without re-encoding image pixels.
 */
export async function embedXmpIntoJpeg(
  sourceFile: Blob,
  originalFilename: string,
  title: string,
  description: string,
  keywords: string[],
  generativeAi = false,
  rating?: number,
  extra?: XmpExtraOptions
): Promise<EmbedXmpResult> {
  const xmpXml = buildXmpPacket(title, description, keywords, generativeAi, rating, extra);
  const xmpSegment = makeApp1XmpSegment(xmpXml);

  if (!xmpSegment) {
    return {
      ok: false,
      error: 'XMP metadata exceeds the 64 KB JPEG APP1 segment limit. Shorten text or keywords.',
      xmpFallbackXml: xmpXml,
    };
  }

  try {
    const buffer = await sourceFile.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return {
        ok: false,
        error: 'Invalid JPEG header — could not patch APP1 segment.',
        xmpFallbackXml: xmpXml,
      };
    }

    let offset = 2;
    let existingXmpStart = -1;
    let existingXmpEnd = -1;
    let insertOffset = 2; // Right after SOI by default

    while (offset + 1 < bytes.length) {
      const markerStart = offset;
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
      if (offset >= bytes.length) break;

      const marker = bytes[offset];
      offset += 1;

      if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS — stop scanning headers
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

      if (offset + 1 >= bytes.length) break;
      const segLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLength < 2) {
        return {
          ok: false,
          error: 'Corrupted JPEG segment length encountered — original left unchanged.',
          xmpFallbackXml: xmpXml,
        };
      }

      const segEnd = offset + segLength;
      if (segEnd > bytes.length) {
        return {
          ok: false,
          error: 'Truncated JPEG header segment — could not patch safely.',
          xmpFallbackXml: xmpXml,
        };
      }

      const payloadStart = offset + 2;
      if (marker === 0xe1 && startsWithAscii(bytes, payloadStart, XMP_HEADER)) {
        existingXmpStart = markerStart;
        existingXmpEnd = segEnd;
        break;
      }

      // Insert after APP0 (JFIF) or Exif APP1 so standard readers find XMP near the top
      if (marker === 0xe0 || marker === 0xe1) {
        insertOffset = segEnd;
      }

      offset = segEnd;
    }

    let resultBytes: Uint8Array;
    let action: 'replaced' | 'inserted';

    if (existingXmpStart !== -1 && existingXmpEnd !== -1) {
      const before = bytes.subarray(0, existingXmpStart);
      const after = bytes.subarray(existingXmpEnd);
      resultBytes = new Uint8Array(before.length + xmpSegment.length + after.length);
      resultBytes.set(before, 0);
      resultBytes.set(xmpSegment, before.length);
      resultBytes.set(after, before.length + xmpSegment.length);
      action = 'replaced';
    } else {
      const before = bytes.subarray(0, insertOffset);
      const after = bytes.subarray(insertOffset);
      resultBytes = new Uint8Array(before.length + xmpSegment.length + after.length);
      resultBytes.set(before, 0);
      resultBytes.set(xmpSegment, before.length);
      resultBytes.set(after, before.length + xmpSegment.length);
      action = 'inserted';
    }

    const base = originalFilename.replace(/\.(jpe?g)$/i, '');
    const outName = `${base}-xmp.jpg`;
    const copyBuffer = resultBytes.buffer.slice(
      resultBytes.byteOffset,
      resultBytes.byteOffset + resultBytes.byteLength
    ) as ArrayBuffer;

    return {
      ok: true,
      blob: new Blob([copyBuffer], { type: 'image/jpeg' }),
      filename: outName,
      action,
      byteLength: resultBytes.byteLength,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected binary patching error.',
      xmpFallbackXml: xmpXml,
    };
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
