import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCartToken } from "@/lib/invoice-link";
import { priceCartLines, type CartLineInput } from "@/lib/cart-pricing";

/**
 * GET ?t=… — le panier du lien de récupération envoyé sur WhatsApp, reprixé
 * depuis le catalogue (produits retirés ignorés), avec le contact pour
 * pré-remplir le checkout. Seulement avec le lien signé.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  if (!verifyCartToken(id, req.nextUrl.searchParams.get("t"))) {
    return NextResponse.json({ message: "Lien invalide ou expiré" }, { status: 404 });
  }
  const draft = await prisma.abandonedCheckout.findUnique({ where: { id } });
  if (!draft) return NextResponse.json({ message: "Panier introuvable" }, { status: 404 });

  const saved = Array.isArray(draft.items) ? (draft.items as unknown as CartLineInput[]) : [];
  const items = await priceCartLines(saved);
  return NextResponse.json({
    items,
    contact: { prenom: draft.prenom, nom: draft.nom, email: draft.email ?? "", telephone: draft.phone, ville: draft.ville ?? "" },
    recovered: draft.status === "recovered",
  });
}
