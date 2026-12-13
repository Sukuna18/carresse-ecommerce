import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientIp, memoryLimit, parseReview, tooManyPendingReviews } from "@/lib/reviews";

const TOO_MANY = { message: "Trop d'envois pour le moment, réessayez plus tard." };

/**
 * POST /api/storefront/reviews — avis d'un client sur un produit (sans compte).
 * Enregistré « en attente » : visible sur le site seulement après validation dans Admin → Avis.
 */
export async function POST(req: NextRequest) {
  try {
    // IP partagée par tous les clients Orange : plafond IP haut, et 5 avis / heure par visiteuse
    // (IP + prénom). Le garde-fou global (avis en attente par heure) reste en dessous.
    if (!memoryLimit(`review:${clientIp(req)}`, 100, 60 * 60 * 1000)) return NextResponse.json(TOO_MANY, { status: 429 });
    const input = parseReview(await req.json().catch(() => null));
    if (typeof input === "string") return NextResponse.json({ message: input }, { status: 400 });
    const visitor = `${clientIp(req)}:${input.prenom.trim().toLowerCase()}`;
    if (!memoryLimit(`review:visitor:${visitor}`, 5, 60 * 60 * 1000)) return NextResponse.json(TOO_MANY, { status: 429 });

    const product = await prisma.product.findUnique({ where: { slug: input.productSlug }, select: { disabled: true } });
    if (!product || product.disabled) return NextResponse.json({ message: "Produit introuvable" }, { status: 404 });
    if (await tooManyPendingReviews()) return NextResponse.json(TOO_MANY, { status: 429 });

    const review = await prisma.review.create({ data: { ...input, approved: false } });
    return NextResponse.json({ ok: true, id: review.id }, { status: 201 });
  } catch (err) {
    console.error("[storefront/reviews]", err);
    return NextResponse.json({ message: "Erreur interne" }, { status: 500 });
  }
}
