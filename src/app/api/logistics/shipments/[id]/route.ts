import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { SHIPMENT_TO_ORDER_STATUS } from "@/common/constants";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const shipment = await prisma.shipment.findUnique({
    where: { id: parseInt(id) },
    include: { order: { include: { items: true } }, livreur: true, events: { orderBy: { createdAt: "desc" } } },
  });

  if (!shipment) return NextResponse.json({ message: "Expédition introuvable" }, { status: 404 });
  return NextResponse.json(shipment);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { status, livreurId, notes, failReason, location } = body;

  const existing = await prisma.shipment.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Expédition introuvable" }, { status: 404 });

  const now = new Date();
  const data: Record<string, unknown> = {};
  if (status) {
    data.status = status;
    if (status === "picked_up") data.pickedUpAt = now;
    if (status === "delivered") data.deliveredAt = now;
    if (status === "failed") { data.failedAt = now; if (failReason) data.failReason = failReason; }
  }
  if (livreurId !== undefined) {
    data.livreurId = livreurId ? Number(livreurId) : null;
    if (livreurId && !existing.assignedAt) data.assignedAt = now;
  }
  if (notes !== undefined) data.notes = notes;
  if (failReason !== undefined) data.failReason = failReason;

  const updated = await prisma.shipment.update({
    where: { id: parseInt(id) },
    data,
    include: { order: true, livreur: true },
  });

  // Journaliser l'événement
  if (status && status !== existing.status) {
    await prisma.shipmentEvent.create({
      data: {
        shipmentId: parseInt(id),
        status,
        description: notes ?? `Statut changé à ${status}`,
        location: location ?? null,
      },
    });

    // Synchroniser le statut de la commande
    const orderStatus = SHIPMENT_TO_ORDER_STATUS[status];
    if (orderStatus) {
      await prisma.order.update({
        where: { id: existing.orderId },
        data: { status: orderStatus as "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED" },
      });
    }
  }

  await prisma.auditLog.create({ data: { action: "UPDATE", entite: "Shipment", entiteId: updated.id, details: `Expédition → ${status ?? "modifiée"}` } });
  return NextResponse.json(updated);
}