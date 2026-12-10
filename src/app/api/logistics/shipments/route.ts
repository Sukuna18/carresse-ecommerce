import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { syncLivreurAvailability } from "@/lib/livreurs";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const livreurId = searchParams.get("livreurId");

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (livreurId) where.livreurId = parseInt(livreurId);

  const shipments = await prisma.shipment.findMany({
    where,
    include: { order: { include: { items: true } }, livreur: true, events: { orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ results: shipments, total_elements: shipments.length, total_pages: 1, page_number: 1, page_size: shipments.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { orderId, livreurId } = body;

  if (!orderId) return NextResponse.json({ message: "orderId requis" }, { status: 400 });

  // Vérifier que la commande existe et n'a pas déjà d'expédition
  const existing = await prisma.shipment.findUnique({ where: { orderId: Number(orderId) } });
  if (existing) return NextResponse.json({ message: "Expédition déjà créée pour cette commande" }, { status: 400 });

  const trackingNumber = `TRK-${Date.now().toString().slice(-8)}`;

  const shipment = await prisma.shipment.create({
    data: {
      orderId: Number(orderId),
      livreurId: livreurId ? Number(livreurId) : null,
      trackingNumber,
      status: "prepared",
      assignedAt: livreurId ? new Date() : null,
      events: {
        create: {
          status: "prepared",
          description: "Expédition créée",
        },
      },
    },
    include: { order: true, livreur: true },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "Shipment", entiteId: shipment.id, details: `Expédition ${trackingNumber} créée` } });
  await syncLivreurAvailability([shipment.livreurId]);
  return NextResponse.json(shipment, { status: 201 });
}