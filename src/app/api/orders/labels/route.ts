import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { renderLabelsPdf } from "@/lib/label-pdf";

const MAX_LABELS = 100;

/**
 * GET /api/orders/labels?ids=1,2,3 — étiquettes d'expédition en PDF (admin), dans l'ordre
 * demandé. Utilisé par l'app installée sur iPhone : le PDF part au partage iOS (« Imprimer »).
 */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const ids = [
    ...new Set(
      (req.nextUrl.searchParams.get("ids") ?? "")
        .split(",")
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value > 0),
    ),
  ].slice(0, MAX_LABELS);
  if (ids.length === 0) return NextResponse.json({ message: "Aucune commande choisie" }, { status: 400 });

  const orders = await prisma.order.findMany({
    where: { id: { in: ids } },
    include: { items: { orderBy: { id: "asc" }, select: { productName: true, quantity: true, selectedOptions: true } } },
  });
  if (orders.length === 0) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  const byId = new Map(orders.map((order) => [order.id, order]));
  const sorted = ids.map((id) => byId.get(id)).filter((order): order is (typeof orders)[number] => Boolean(order));

  const pdf = await renderLabelsPdf(sorted);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${sorted.length > 1 ? "etiquettes" : "etiquette"}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
