import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

/**
 * GET ?mode=express|fret : commandes pouvant entrer dans un lot — payées ou
 * confirmées, pas encore dans un lot, pas encore en livraison.
 */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const mode = req.nextUrl.searchParams.get("mode");
  const orders = await prisma.order.findMany({
    where: {
      lotId: null,
      status: { in: ["PENDING", "CONFIRMED"] },
      OR: [{ status: "CONFIRMED" }, { paymentStatus: "paid" }],
      ...(mode === "express" || mode === "fret" ? { livraison: mode } : {}),
    },
    select: { id: true, reference: true, number: true, prenom: true, nom: true, ville: true, total: true, status: true, paymentStatus: true, livraison: true, shippingWeight: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ results: orders, total_elements: orders.length, total_pages: 1, page_number: 1, page_size: orders.length, has_next: false });
}
