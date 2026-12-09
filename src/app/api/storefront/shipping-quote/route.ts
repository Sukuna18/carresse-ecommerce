import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getShopSettings } from "@/lib/shop-settings";
import { totalWeightKg } from "@/lib/shipping";
import { deliveryOptions, quoteDelivery } from "@/lib/delivery";

const schema = z.object({
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(99) })).min(1).max(50),
});

/**
 * POST : frais de livraison du panier pour chaque option (même calcul que la commande).
 * Utile surtout au mode « au kilo » ; en mode zones, les prix sont fixes.
 */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Panier invalide" }, { status: 400 });

  const [settings, products] = await Promise.all([
    getShopSettings(),
    prisma.product.findMany({
      where: { id: { in: parsed.data.items.map((i) => i.productId) } },
      select: { id: true, weight: true },
    }),
  ]);
  const weights = new Map(products.map((p) => [p.id, p.weight]));
  const weight = totalWeightKg(
    parsed.data.items.map((i) => ({ weight: weights.get(i.productId)?.toString() ?? null, quantity: i.quantity })),
    settings.defaultWeightKg,
  );

  return NextResponse.json({
    weight,
    mode: settings.deliveryMode,
    options: deliveryOptions(settings).map((o) => ({ ...o, fee: quoteDelivery(settings, o.id, weight)?.fee ?? 0 })),
  });
}
