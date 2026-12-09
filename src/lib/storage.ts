import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Stockage des fichiers envoyés (photos produits, reçus de paiement chiffrés).
 *
 * - Par défaut : sur le disque du serveur, dans UPLOAD_DIR (./uploads ; en Docker,
 *   un volume monté sur /app/uploads). Les photos sont servies par /files/… ;
 *   les reçus ne sont jamais servis publiquement (lus par l'admin uniquement).
 * - Si BLOB_READ_WRITE_TOKEN est défini : Vercel Blob (hébergement Vercel).
 */
const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
// turbopackIgnore : dossier lu à l'exécution, à ne pas inclure dans le build.
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads"));

/** Préfixe des fichiers privés stockés sur le disque (jamais servis). */
const LOCAL_PRIVATE = "local:";
/** Clés autorisées : dossier/fichier en minuscules, sans « .. ». */
const SAFE_KEY = /^(uploads|proofs|videos)\/[a-z0-9][a-z0-9._-]{0,120}$/;

function localPath(key: string) {
  if (!SAFE_KEY.test(key)) throw new Error("Nom de fichier invalide");
  return path.join(UPLOAD_DIR, key);
}

/**
 * Enregistre un fichier et renvoie son adresse :
 * public  → URL affichable (/files/uploads/… ou https://…blob…)
 * private → référence interne, à relire avec readStoredFile().
 */
export async function storeFile(key: string, data: Uint8Array, contentType: string, access: "public" | "private"): Promise<string> {
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    // Les reçus sont chiffrés avant envoi : le store peut rester public.
    const blob = await put(key, Buffer.from(data), { access: "public", contentType, addRandomSuffix: false });
    return blob.url;
  }
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return access === "public" ? `/files/${key}` : `${LOCAL_PRIVATE}${key}`;
}

/** Relit un fichier privé (reçu) enregistré par storeFile. null si introuvable. */
export async function readStoredFile(ref: string): Promise<Buffer | null> {
  if (ref.startsWith(LOCAL_PRIVATE)) {
    try {
      return await readFile(localPath(ref.slice(LOCAL_PRIVATE.length)));
    } catch {
      return null;
    }
  }
  // Ancien stockage Vercel Blob : seulement nos propres stores.
  if (!/^https:\/\/[a-z0-9-]+\.(public|private)\.blob\.vercel-storage\.com\//.test(ref)) return null;
  const response = await fetch(ref, { signal: AbortSignal.timeout(15_000) });
  return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
}

/** Lecture d'une photo ou d'une vidéo de bannière publique (route /files/…). */
export async function readPublicUpload(key: string): Promise<Buffer | null> {
  if (!key.startsWith("uploads/") && !key.startsWith("videos/")) return null;
  try {
    return await readFile(localPath(key));
  } catch {
    return null;
  }
}
