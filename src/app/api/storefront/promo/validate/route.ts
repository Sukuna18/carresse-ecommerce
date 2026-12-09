import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { evaluatePromo } from "@/lib/storefront/promo";

const schema = z.object({
  code: z.string().trim().min(1).max(64),
  orderAmount: z.coerce.number().min(0).max(1e9),
});

/**
 * Aperçu de la remise pour le panier (affichage uniquement).
 * La remise réellement appliquée est recalculée à la création de la commande.
 */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Code requis" }, { status: 400 });

  const { code, orderAmount } = parsed.data;
  const promo = await prisma.promoCode.findUnique({ where: { code: code.toUpperCase() } });
  const check = evaluatePromo(promo, orderAmount);
  if (!check.ok) return NextResponse.json({ message: check.message }, { status: check.status });

  return NextResponse.json({
    id: promo!.id,
    code: promo!.code,
    type: promo!.type,
    value: Number(promo!.value),
    discount: check.discount,
  });
}
