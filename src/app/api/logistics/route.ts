import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const [toPrep, inProgress, livreurs] = await Promise.all([
    // Commandes confirmées sans expédition
    prisma.order.findMany({
      where: {
        shipment: null,
        AND: [
          // Payées, ou en paiement à la livraison (préparées sans attendre le paiement).
          { OR: [{ status: { in: ["CONFIRMED", "SHIPPED", "DELIVERED"] } }, { paiement: "cash", status: "PENDING" }] },
          // Import : prête pour la livraison locale seulement une fois arrivée à Dakar.
          { OR: [{ lotId: null }, { lot: { status: "arrived" } }] },
        ],
      },
      include: { items: true, lot: { select: { id: true, name: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
    // Expéditions en cours (non livrées/retournées)
    prisma.shipment.findMany({
      where: { status: { notIn: ["delivered", "returned"] } },
      include: { order: { include: { items: true } }, livreur: true },
      orderBy: { createdAt: "desc" },
    }),
    // Livreurs actifs
    prisma.livreur.findMany({
      where: { actif: true },
      include: { _count: { select: { livraisons: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return NextResponse.json({ toPrep, inProgress, livreurs });
}