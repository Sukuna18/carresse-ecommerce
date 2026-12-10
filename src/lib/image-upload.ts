/**
 * Photos envoyées par l'admin ou les clients : vrai type lu dans les premiers octets
 * (le nom et le type donnés par le navigateur ne sont jamais crus), et suppression des
 * métadonnées (EXIF avec position GPS…) avant stockage. Repris de nadirbeauty.
 */
/**
 * Real image type from a file's first bytes — the browser-given name and type
 * can be anything, so they are never trusted for what gets stored and served.
 */
export function detectImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return { ext: "png", type: "image/png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", type: "image/webp" };
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return { ext: "avif", type: "image/avif" };
  return null;
}

/**
 * Removes metadata (EXIF with GPS position, XMP, comments) from a photo without
 * re-encoding it — a phone picture often carries the place it was taken.
 * JPEG: drops APP1–APP15 and COM segments (keeps APP0/JFIF and the image data).
 * PNG: drops eXIf/tEXt/iTXt/zTXt chunks. WebP: drops EXIF/XMP chunks.
 * Anything unexpected returns the original bytes unchanged.
 */
export function stripImageMetadata(bytes: Uint8Array, type: string): Uint8Array {
  try {
    if (type === "image/jpeg") return stripJpeg(bytes);
    if (type === "image/png") return stripPng(bytes);
    if (type === "image/webp") return stripWebp(bytes);
  } catch {
    // fall through
  }
  return bytes;
}

function stripJpeg(bytes: Uint8Array) {
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return bytes; // not a marker where expected: leave as is
    const marker = bytes[i + 1];
    if (marker === 0xda) {
      // Start of scan: the rest is image data.
      for (let j = i; j < bytes.length; j += 1) out.push(bytes[j]);
      return Uint8Array.from(out);
    }
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    const end = i + 2 + length;
    if (length < 2 || end > bytes.length) return bytes;
    // Keep what the colours need: ICC profile (APP2 "ICC_PROFILE") and Adobe APP14.
    const segmentName = String.fromCharCode(...bytes.slice(i + 4, Math.min(i + 15, end)));
    const keepForColour = (marker === 0xe2 && segmentName.startsWith("ICC_PROFILE")) || marker === 0xee;
    const isMetadata = ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) && !keepForColour;
    if (!isMetadata) for (let j = i; j < end; j += 1) out.push(bytes[j]);
    i = end;
  }
  return bytes;
}

function stripPng(bytes: Uint8Array) {
  const drop = new Set(["eXIf", "tEXt", "iTXt", "zTXt"]);
  const parts: Uint8Array[] = [bytes.slice(0, 8)];
  let i = 8;
  while (i + 12 <= bytes.length) {
    const length = ((bytes[i] << 24) >>> 0) + (bytes[i + 1] << 16) + (bytes[i + 2] << 8) + bytes[i + 3];
    const kind = String.fromCharCode(...bytes.slice(i + 4, i + 8));
    const end = i + 12 + length;
    if (end > bytes.length) return bytes;
    if (!drop.has(kind)) parts.push(bytes.slice(i, end));
    i = end;
    if (kind === "IEND") break;
  }
  return concat(parts);
}

function stripWebp(bytes: Uint8Array) {
  const drop = new Set(["EXIF", "XMP "]);
  const parts: Uint8Array[] = [];
  let i = 12;
  while (i + 8 <= bytes.length) {
    const kind = String.fromCharCode(...bytes.slice(i, i + 4));
    const size = bytes[i + 4] | (bytes[i + 5] << 8) | (bytes[i + 6] << 16) | ((bytes[i + 7] << 24) >>> 0);
    const end = i + 8 + size + (size % 2);
    if (end > bytes.length + 1) return bytes;
    const chunk = bytes.slice(i, Math.min(end, bytes.length));
    if (kind === "VP8X") {
      // Clear the "has EXIF" / "has XMP" flags in the extended header.
      chunk[8] &= ~0x0c;
    }
    if (!drop.has(kind)) parts.push(chunk);
    i = end;
  }
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set(bytes.slice(0, 4), 0);
  const riffSize = body.length + 4;
  header.set([riffSize & 0xff, (riffSize >> 8) & 0xff, (riffSize >> 16) & 0xff, (riffSize >>> 24) & 0xff], 4);
  header.set(bytes.slice(8, 12), 8);
  return concat([header, body]);
}

function concat(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
