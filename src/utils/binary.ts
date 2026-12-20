const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP = new Uint8Array(128).fill(255);
for (let i = 0; i < BASE64_CHARS.length; i++) {
  BASE64_LOOKUP[BASE64_CHARS.charCodeAt(i)] = i;
}

/**
 * Converte Uint8Array em string Base64 em chunks em JS puro (evita concatenação O(n²) e pressão de GC no Hermes Android, Web e Node).
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return '';

  const CHUNK_SIZE = 12288; // múltiplo de 3 (3 * 4096) para evitar padding intermediário
  const chunks: string[] = [];

  for (let start = 0; start < len; start += CHUNK_SIZE) {
    const end = Math.min(start + CHUNK_SIZE, len);
    const part: string[] = [];
    let i = start;

    while (i < end) {
      const b0 = bytes[i++];
      const hasB1 = i < end;
      const b1 = hasB1 ? bytes[i++] : 0;
      const hasB2 = i < end;
      const b2 = hasB2 ? bytes[i++] : 0;

      const triplet = (b0 << 16) | (b1 << 8) | b2;

      part.push(
        BASE64_CHARS[(triplet >>> 18) & 63] +
          BASE64_CHARS[(triplet >>> 12) & 63] +
          (hasB1 ? BASE64_CHARS[(triplet >>> 6) & 63] : '=') +
          (hasB2 ? BASE64_CHARS[triplet & 63] : '=')
      );
    }

    chunks.push(part.join(''));
  }

  return chunks.join('');
}

/**
 * Converte string Base64 (ou Data URI) em Uint8Array em JS puro (Hermes-safe).
 */
export function base64ToUint8Array(input: string): Uint8Array {
  const clean = input
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/[\r\n\s]+/g, '');

  if (!clean) return new Uint8Array(0);

  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const outputLen = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  const out = new Uint8Array(outputLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);

    const v0 = c0 < 128 ? BASE64_LOOKUP[c0] : 0;
    const v1 = c1 < 128 ? BASE64_LOOKUP[c1] : 0;
    const v2 = c2 < 128 && clean[i + 2] !== '=' ? BASE64_LOOKUP[c2] : 0;
    const v3 = c3 < 128 && clean[i + 3] !== '=' ? BASE64_LOOKUP[c3] : 0;

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;

    if (outIdx < outputLen) out[outIdx++] = (triplet >>> 16) & 0xff;
    if (outIdx < outputLen) out[outIdx++] = (triplet >>> 8) & 0xff;
    if (outIdx < outputLen) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

/**
 * Codifica string UTF-8 para Uint8Array com fallback puro caso TextEncoder não exista.
 */
export function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const utf8: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let charcode = str.charCodeAt(i);
    if (charcode < 0x80) {
      utf8.push(charcode);
    } else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(
        0xe0 | (charcode >> 12),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    } else {
      i++;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    }
  }
  return new Uint8Array(utf8);
}

/**
 * Decodifica Uint8Array UTF-8 para string com fallback puro caso TextDecoder não exista.
 */
export function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i++] & 0x3f;
      out += String.fromCharCode(((b0 & 0x1f) << 6) | b1);
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i++] & 0x3f;
      const b2 = bytes[i++] & 0x3f;
      out += String.fromCharCode(((b0 & 0x0f) << 12) | (b1 << 6) | b2);
    } else {
      const b1 = bytes[i++] & 0x3f;
      const b2 = bytes[i++] & 0x3f;
      const b3 = bytes[i++] & 0x3f;
      const cp = (((b0 & 0x07) << 18) | (b1 << 12) | (b2 << 6) | b3) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
