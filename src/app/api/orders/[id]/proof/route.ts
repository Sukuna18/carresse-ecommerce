import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { decryptProof } from "@/lib/proof-crypto";
import { readStoredFile } from "@/lib/storage";

/** GET : le reçu de paiement (Wave, Orange Money) de la commande, déchiffré — admin uniquement, jamais mis en cache. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  try {
    const order = await prisma.order.findUnique({ where: { id: Number(id) || 0 }, select: { paymentProofUrl: true } });
    const url = order?.paymentProofUrl;
    if (!url) return NextResponse.json({ message: "Aucune preuve" }, { status: 404 });
    const stored = await readStoredFile(url);
    if (!stored) return NextResponse.json({ message: "Preuve introuvable" }, { status: 404 });
    const image = decryptProof(stored);
    if (!image) return NextResponse.json({ message: "Preuve illisible" }, { status: 422 });
    return new NextResponse(new Uint8Array(image.bytes), {
      headers: { "Content-Type": image.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (err) {
    console.error("[orders/proof]", err);
    return NextResponse.json({ message: "Erreur interne" }, { status: 500 });
  }
}
