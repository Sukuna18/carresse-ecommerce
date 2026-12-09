import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { productCardSelect, toCard, isDeal } from "@/lib/storefront/productSelect";
import { getShopSettings } from "@/lib/shop-settings";

export async function GET() {
  const [allSlides, collections, rawProducts, spotlights, settings] = await Promise.all([
    prisma.heroSlide.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.collection.findMany({
      orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        image: true,
        featured: true,
        _count: { select: { products: { where: { disabled: false } } } },
      },
    }),
    prisma.product.findMany({
      where: { disabled: false },
      select: productCardSelect,
      orderBy: { createdAt: "desc" },
    }),
    prisma.spotlight.findMany({
      where: { active: true },
      orderBy: { id: "asc" },
    }),
    getShopSettings(),
  ]);

  // Haut de l'accueil : la vidéo seule (mode vidéo), sinon les photos qui défilent.
  const videoSlide = settings.heroMode === "video" ? allSlides.find((slide) => slide.video) : undefined;
  const heroSlides = videoSlide ? [videoSlide] : allSlides.filter((slide) => !slide.video);

  const products = rawProducts.map(toCard);
  const flagged = products.filter((p) => p.isNew);
  const newArrivals = (flagged.length >= 4 ? flagged : products).slice(0, 12);
  const deals = products
    .filter(isDeal)
    .sort((a, b) => Number(b.compareAt) / Number(b.price) - Number(a.compareAt) / Number(a.price))
    .slice(0, 12);

  return NextResponse.json({
    heroSlides,
    collections: collections.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })),
    newArrivals,
    deals,
    // Accueil : tout le catalogue d'entrée (au-delà de 60, lien « Voir les N produits »).
    products: products.slice(0, 60),
    totalProducts: products.length,
    spotlights,
  });
}
