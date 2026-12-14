import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { SITE_URL, sitemapUrl } from "@/lib/site";

// Calculé à la demande (lit la base) : l'image Docker est construite par GitHub,
// qui n'a pas accès à la base. Les nouveaux produits y apparaissent tout de suite.
export const dynamic = "force-dynamic";

/** sitemap.xml : accueil, catalogue, collections et chaque produit visible. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections] = await Promise.all([
    prisma.product.findMany({ where: { disabled: false }, select: { slug: true, updatedAt: true, image: true }, orderBy: { updatedAt: "desc" } }),
    prisma.collection.findMany({ select: { slug: true, updatedAt: true } }),
  ]);
  const latest = products[0]?.updatedAt ?? new Date();

  return [
    { url: `${SITE_URL}/`, lastModified: latest, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/produits`, lastModified: latest, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/collections`, lastModified: latest, changeFrequency: "weekly", priority: 0.7 },
    ...collections.map((c) => ({
      url: `${SITE_URL}/collections/${encodeURIComponent(c.slug)}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...products.map((p) => ({
      url: `${SITE_URL}/produits/${encodeURIComponent(p.slug)}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      ...(p.image ? { images: [sitemapUrl(p.image)] } : {}),
    })),
  ];
}
