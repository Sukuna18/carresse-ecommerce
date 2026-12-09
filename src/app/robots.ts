import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** robots.txt : la boutique est indexée ; admin, API, panier, paiement, compte et suivi ne le sont pas. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/auth/", "/checkout", "/panier", "/compte", "/commande/", "/suivi"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
