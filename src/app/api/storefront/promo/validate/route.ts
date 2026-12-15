import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { evaluatePromo } from "@/lib/storefront/promo";
import { getShopSettings } from "@/lib/shop-settings";

const schema = z.object({
  code: z.string().trim().min(1).max(64),
  orderAmount: z.coerce.number().min(0).max(1e9),
  /** Devise du panier : montant et remise dans cette devise. */
  currency: z.enum(["XOF", "EUR", "MAD"]).optional().default("XOF"),
});

/**
 * Aperçu de la remise pour le panier (affichage uniquement).
 * La remise réellement appliquée est recalculée à la création de la commande.
 */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Code requis" }, { status: 400 });

  const { code, orderAmount, currency } = parsed.data;
  const promo = await prisma.promoCode.findUnique({ where: { code: code.toUpperCase() } });
  const settings = await getShopSettings();
  const check = evaluatePromo(promo, orderAmount, currency, Number(settings.madRate) || 0);
  if (!check.ok) return NextResponse.json({ message: check.message }, { status: check.status });

  return NextResponse.json({
    id: promo!.id,
    code: promo!.code,
    type: promo!.type,
    value: Number(promo!.value),
    discount: check.discount,
  });
}
