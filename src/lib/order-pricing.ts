/**
 * Prix d'une commande depuis la base (vitrine et commande saisie par l'admin) :
 * seuls l'identifiant, la quantité et les options viennent du navigateur.
 */
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { getShopSettings } from "@/lib/shop-settings";
import { totalWeightKg } from "@/lib/shipping";
import { BRAND } from "@/config/brand";

export class OrderError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type OrderItemInput = { productId: number; quantity: number; selectedOptions: Record<string, string> };

/** Référence non devinable : elle sert aussi de clé d'accès au suivi (/commande/<ref>). */
export function makeOrderReference() {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join("");
  return `CMD-${date}-${random}`;
}

/** Lignes de commande, sous-total et poids facturé (lève OrderError si un article ne va pas). */
export async function priceOrderItems(items: OrderItemInput[]) {
  const ids = [...new Set(items.map((it) => it.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: ids }, disabled: false },
    include: { options: { include: { values: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines = items.map((it) => {
    const product = byId.get(it.productId);
    if (!product) throw new OrderError("Un produit du panier n'est plus disponible. Mettez à jour votre panier.", 409);

    // Chaque choix du produit (couleur, taille…) doit être renseigné.
    const missing = product.options.find((o) => o.values.length > 0 && !it.selectedOptions[o.name]);
    if (missing) throw new OrderError(`Choisissez « ${missing.name} » pour ${product.name}.`);
    // Les options choisies doivent exister sur ce produit.
    let image = product.image;
    for (const [name, value] of Object.entries(it.selectedOptions)) {
      const option = product.options.find((o) => o.name === name);
      const match = option?.values.find((v) => v.value === value);
      if (!match) throw new OrderError(`Option « ${name} » invalide pour ${product.name}.`);
      if (match.image) image = match.image;
    }

    return {
      productId: product.id,
      productName: product.name,
      productImage: image,
      price: Number(product.price),
      quantity: it.quantity,
      selectedOptions: it.selectedOptions,
    };
  });

  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.price * l.quantity, 0));
  const settings = await getShopSettings();
  // Poids du colis : transport au kilo et préparation des lots (module import).
  const shippingWeight = BRAND.modules.importLogistics
    ? totalWeightKg(
        items.map((it) => ({ weight: byId.get(it.productId)?.weight?.toString() ?? null, quantity: it.quantity })),
        settings.defaultWeightKg,
      )
    : 0;
  return { lines, subtotal, shippingWeight };
}
