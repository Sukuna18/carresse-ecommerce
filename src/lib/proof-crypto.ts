import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Les reçus Wave montrent le nom et le numéro du client. Le store Blob est
 * public : les reçus y sont donc stockés chiffrés (AES-256-GCM) et seule l'API
 * admin les déchiffre — quiconque obtient l'URL ne voit que du bruit.
 * Format : "SHP1" | octet de type | iv (12) | tag (16) | contenu chiffré.
 */
const MAGIC = Buffer.from("SHP1");
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

function key() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET manquant pour chiffrer les preuves");
    return createHash("sha256").update("payment-proof:dev").digest();
  }
  return createHash("sha256").update(`payment-proof:${secret}`).digest();
}

export function encryptProof(bytes: Uint8Array, type: string) {
  const typeIndex = Math.max(0, PROOF_TYPES.indexOf(type as (typeof PROOF_TYPES)[number]));
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([MAGIC, Buffer.from([typeIndex]), iv, cipher.getAuthTag(), encrypted]);
}

/** Renvoie l'image, ou null si les données ne sont pas un reçu chiffré valide. */
export function decryptProof(data: Buffer): { bytes: Buffer; type: string } | null {
  if (data.length < 33 || !data.subarray(0, 4).equals(MAGIC)) return null;
  try {
    const type = PROOF_TYPES[data[4]] ?? "image/jpeg";
    const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(5, 17));
    decipher.setAuthTag(data.subarray(17, 33));
    return { bytes: Buffer.concat([decipher.update(data.subarray(33)), decipher.final()]), type };
  } catch {
    return null;
  }
}

/** Type réel de l'image d'après ses premiers octets (on ne fait pas confiance au nom ni au MIME envoyé). */
export function detectProofImage(bytes: Uint8Array): (typeof PROOF_TYPES)[number] | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  const riff = String.fromCharCode(...bytes.subarray(0, 4));
  const webp = String.fromCharCode(...bytes.subarray(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}
