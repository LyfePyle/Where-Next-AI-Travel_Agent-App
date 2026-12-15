import { crc32 } from 'node:zlib';

const JPEG_STANDALONE = new Set<number>([
  0x00, 0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9,
]);

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let text = '';
  for (let i = 0; i < length; i += 1) text += String.fromCharCode(bytes[start + i] ?? 0);
  return text;
}

function le32(value: number): Uint8Array {
  return new Uint8Array([value & 255, (value >> 8) & 255, (value >> 16) & 255, (value >> 24) & 255]);
}

/** Drop EXIF, XMP, IPTC, and comment segments. GPS lives in those segments. */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Not a JPEG');
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) throw new Error('Could not read this JPEG');
    i += 1;
    while (i < bytes.length && bytes[i] === 0xff) i += 1;
    if (i >= bytes.length) break;

    const marker = bytes[i];
    i += 1;
    if (marker === 0xd9) {
      parts.push(new Uint8Array([0xff, 0xd9]));
      break;
    }
    if (marker === 0xda) {
      parts.push(new Uint8Array([0xff, 0xda]));
      parts.push(bytes.subarray(i));
      break;
    }
    if (JPEG_STANDALONE.has(marker)) {
      parts.push(new Uint8Array([0xff, marker]));
      continue;
    }
    if (i + 1 >= bytes.length) throw new Error('Could not read this JPEG');
    const length = (bytes[i] << 8) | bytes[i + 1];
    if (length < 2 || i + length > bytes.length) throw new Error('Could not read this JPEG');
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!drop) {
      parts.push(new Uint8Array([0xff, marker]));
      parts.push(bytes.subarray(i, i + length));
    }
    i += length;
  }

  return concat(parts);
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const body = concat([new Uint8Array(Buffer.from(type)), data]);
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, data.length);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body) >>> 0);
  return concat([length, body, crc]);
}

export function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8 || !PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
    throw new Error('Not a PNG');
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + i, 4).getUint32(0);
    const type = ascii(bytes, i + 4, 4);
    const dataStart = i + 8;
    const next = dataStart + length + 4;
    if (next > bytes.length) throw new Error('Could not read this PNG');
    if (!PNG_DROP.has(type)) parts.push(bytes.subarray(i, next));
    i = next;
    if (type === 'IEND') break;
  }
  if (parts.length === 1) throw new Error('Could not read this PNG');
  return concat(parts);
}

export function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') {
    throw new Error('Not a WebP');
  }

  const chunks: { tag: string; data: Uint8Array }[] = [];
  let i = 12;
  while (i + 8 <= bytes.length) {
    const tag = ascii(bytes, i, 4);
    const size = bytes[i + 4] | (bytes[i + 5] << 8) | (bytes[i + 6] << 16) | (bytes[i + 7] << 24);
    const start = i + 8;
    const end = start + size;
    if (end > bytes.length) throw new Error('Could not read this WebP');
    if (tag !== 'EXIF' && tag !== 'XMP ') {
      const data = bytes.slice(start, end);
      if (tag === 'VP8X' && data.length > 0) data[0] &= ~0x0c;
      chunks.push({ tag, data });
    }
    i = end + (size % 2);
  }

  const body: Uint8Array[] = [new Uint8Array(Buffer.from('WEBP'))];
  for (const chunk of chunks) {
    body.push(new Uint8Array(Buffer.from(chunk.tag)));
    body.push(le32(chunk.data.length));
    body.push(chunk.data);
    if (chunk.data.length % 2 === 1) body.push(new Uint8Array([0]));
  }
  const payload = concat(body);
  return concat([new Uint8Array(Buffer.from('RIFF')), le32(payload.length), payload]);
}

export function stripImageLocation(
  bytes: Uint8Array,
  contentType: string
): { bytes: Uint8Array; contentType: string } {
  const type = contentType.toLowerCase();
  if (type === 'application/pdf') return { bytes, contentType };
  if (type === 'image/jpeg' || type === 'image/jpg') {
    return { bytes: stripJpegMetadata(bytes), contentType: 'image/jpeg' };
  }
  if (type === 'image/png') return { bytes: stripPngMetadata(bytes), contentType };
  if (type === 'image/webp') return { bytes: stripWebpMetadata(bytes), contentType };
  throw new Error('Could not remove location data from this photo');
}

export function pngTextChunk(keyword: string, text: string): Uint8Array {
  const data = concat([
    new Uint8Array(Buffer.from(`${keyword}\0${text}`)),
  ]);
  return pngChunk('tEXt', data);
}
