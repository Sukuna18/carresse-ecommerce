import type { Prisma } from "@prisma/client";

/** Champs publics d'un produit pour les cartes de la vitrine. */
export const productCardSelect = {
  id: true,
  slug: true,
  name: true,
  subtitle: true,
  price: true,
  compareAt: true,
  priceMad: true,
  priceEur: true,
  compareAtMad: true,
  compareAtEur: true,
  badge: true,
  image: true,
  category: true,
  stock: true,
  isNew: true,
  isBestSeller: true,
  isPreorder: true,
  createdAt: true,
  collections: { select: { slug: true } },
  _count: { select: { options: true } },
} satisfies Prisma.ProductSelect;

type RawCard = Prisma.ProductGetPayload<{ select: typeof productCardSelect }>;

/** Aplatit les relations pour le client : collections → slugs, options → booléen. */
export function toCard({ collections, _count, ...p }: RawCard) {
  return {
    ...p,
    collections: collections.map((c) => c.slug),
    hasOptions: _count.options > 0,
  };
}

export function isDeal(p: { price: unknown; compareAt: unknown }) {
  return p.compareAt != null && Number(p.price) < Number(p.compareAt);
}
