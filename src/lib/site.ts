import { BRAND } from "@/config/brand";
/** Adresse publique du site (liens absolus : sitemap, partage, e-mails). */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || BRAND.defaultUrl).replace(/\/$/, "");

/** Pages jamais indexées par les moteurs de recherche. */
export const NOINDEX = { index: false, follow: false } as const;

/** Lien absolu (données produit pour Google, sitemap) : nos photos sur le disque sont en /files/…. */
export function absoluteUrl(link: string) {
  return link.startsWith("/") ? `${SITE_URL}${link}` : link;
}
