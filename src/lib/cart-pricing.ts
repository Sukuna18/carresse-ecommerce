import { prisma } from "@/lib/prisma";

export type CartLineInput = { productId: number; quantity: number; selectedOptions?: Record<string, string> };

/** Ligne de panier telle que la vitrine la stocke (sans la clé, recalculée par le panier). */
export type PricedLine = {
  productId: number;
  slug: string;
  name: string;
  subtitle: string;
  image: string;
  price: number;
  quantity: number;
  selectedOptions: Record<string, string>;
};

/**
 * Prix, nom et photo depuis le catalogue (jamais depuis le navigateur).
 * Les produits retirés ou les options qui n'existent plus sont simplement ignorés.
 */
export async function priceCartLines(lines: CartLineInput[]): Promise<PricedLine[]> {
  const clean = lines
    .filter((l) => Number.isInteger(l?.productId) && l.productId > 0)
    .slice(0, 50)
    .map((l) => ({
      productId: l.productId,
      quantity: Math.min(99, Math.max(1, Math.round(Number(l.quantity) || 1))),
      selectedOptions: l.selectedOptions && typeof l.selectedOptions === "object" ? l.selectedOptions : {},
    }));
  if (clean.length === 0) return [];

  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(clean.map((l) => l.productId))] }, disabled: false },
    include: { options: { include: { values: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const out: PricedLine[] = [];
  for (const line of clean) {
    const product = byId.get(line.productId);
    if (!product) continue;
    let image = product.image;
    let valid = true;
    const selectedOptions: Record<string, string> = {};
    for (const [name, value] of Object.entries(line.selectedOptions)) {
      const match = product.options.find((o) => o.name === name)?.values.find((v) => v.value === value);
      if (!match) {
        valid = false;
        break;
      }
      selectedOptions[name] = value;
      if (match.image) image = match.image;
    }
    if (!valid) continue;
    out.push({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      subtitle: product.subtitle,
      image,
      price: Number(product.price),
      quantity: line.quantity,
      selectedOptions,
    });
  }
  return out;
}
