import { BRAND } from "@/config/brand";
/** Adresse publique du site (liens absolus : sitemap, partage, e-mails). */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || BRAND.defaultUrl).replace(/\/$/, "");

/** Pages jamais indexées par les moteurs de recherche. */
export const NOINDEX = { index: false, follow: false } as const;
