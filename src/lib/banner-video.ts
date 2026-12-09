/**
 * Vidéos de bannière (haut de l'accueil). Envoyées depuis l'admin :
 *  - sur Vercel : directement du navigateur vers Vercel Blob (une requête vers nos fonctions
 *    est limitée à 4,5 Mo), via /api/upload/video qui délivre le jeton d'envoi ;
 *  - sans Blob (serveur, développement) : envoyées à /api/upload/video et stockées sur le disque.
 */

/** Formats acceptés et leur extension. */
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };

/** Vidéo la plus lourde acceptée (80 Mo). */
export const VIDEO_MAX_BYTES = 80 * 1024 * 1024;

/** Chemin d'une vidéo dans le stockage : videos/<nom>.<mp4|mov|webm>. */
export const VIDEO_PATHNAME = /^videos\/[A-Za-z0-9._-]{1,120}\.(mp4|webm|mov)$/;

/** Nos vidéos : sur le disque (/files/videos/…) ou dans un store Vercel Blob public. */
const OUR_VIDEO = /^(\/files\/videos\/[A-Za-z0-9._-]{1,120}|https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/videos\/[A-Za-z0-9._-]{1,160})\.(mp4|webm|mov)$/;

/**
 * Champ vidéo d'une bannière envoyé par l'admin : undefined = non envoyé, "" = retirer,
 * le lien s'il s'agit d'une de nos vidéos, null = refusé (vidéo d'un autre site).
 */
export function videoField(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (value === "" || value === null) return "";
  return typeof value === "string" && OUR_VIDEO.test(value) ? value : null;
}
