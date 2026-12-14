import { BRAND } from "@/config/brand";
/**
 * Adresse publique du site, lue côté serveur à l'exécution : APP_URL du serveur (/srv/shop/shop.env
 * sur le VPS) l'emporte sur NEXT_PUBLIC_APP_URL, figée dans l'image au moment du build. Changer
 * d'adresse (provisoire → domaine) ne demande ainsi qu'un redémarrage, pas une nouvelle image.
 */
export function siteOrigin(fallback?: string) {
  return (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || fallback || BRAND.defaultUrl).replace(/\/$/, "");
}

/** Adresse publique du site (liens absolus : sitemap, partage, e-mails). */
export const SITE_URL = siteOrigin();

/** Pages jamais indexées par les moteurs de recherche. */
export const NOINDEX = { index: false, follow: false } as const;

/** Lien absolu (données produit pour Google, sitemap) : nos photos sur le disque sont en /files/…. */
export function absoluteUrl(link: string) {
  return link.startsWith("/") ? `${SITE_URL}${link}` : link;
}

/**
 * Adresse prête pour le sitemap XML : absolue et échappée. Next.js recopie les adresses telles quelles
 * dans le XML ; un « & » nu (paramètres d'une photo distante) rend tout le sitemap illisible pour Google.
 */
export function sitemapUrl(link: string) {
  return absoluteUrl(link)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
