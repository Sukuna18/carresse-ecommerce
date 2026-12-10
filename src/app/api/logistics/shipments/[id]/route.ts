import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { SHIPMENT_TO_ORDER_STATUS } from "@/common/constants";
import { syncLivreurAvailability } from "@/lib/livreurs";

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
      // « Confirmée » veut dire payée pour le client : une commande pas encore payée (paiement à la
      // livraison) reste « en attente » tant que le livreur n'est pas parti.
      const order = await prisma.order.findUnique({ where: { id: existing.orderId }, select: { paymentStatus: true } });
      const next = orderStatus === "CONFIRMED" && order?.paymentStatus !== "paid" ? "PENDING" : orderStatus;
      await prisma.order.updateMany({
        where: { id: existing.orderId, status: { not: "CANCELLED" } },
        data: { status: next as "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED" },
      });
    }
  }

  await prisma.auditLog.create({ data: { action: "UPDATE", entite: "Shipment", entiteId: updated.id, details: `Expédition → ${status ?? "modifiée"}` } });
  // Ancien et nouveau livreur : « Occupé » tant qu'une livraison est en cours, sinon « Disponible ».
  await syncLivreurAvailability([existing.livreurId, updated.livreurId]);
  return NextResponse.json(updated);
}