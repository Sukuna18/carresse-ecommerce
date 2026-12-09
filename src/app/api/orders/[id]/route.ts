import { NextRequest, NextResponse, after } from "next/server";
import { sendInvoiceAfterPayment } from "@/lib/invoice-email";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { getOrderEvents, ORDER_STATUS_LABELS, statusMessage } from "../order-events";
import { invoicePath, trackingPath } from "@/lib/invoice-link";

const customerSchema = z.object({
  prenom: z.string().trim().min(1),
  nom: z.string().trim().min(1),
  telephone: z.string().trim().min(1),
  email: z.string().trim().email(),
  adresse: z.string().trim().min(1),
  quartier: z.string().trim().nullable().optional(),
  ville: z.string().trim().min(1),
  notes: z.string().trim().nullable().optional(),
});

const patchSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  customer: customerSchema.optional(),
  /** Paiement vérifié sur Wave (ou annulation d'une validation erronée). */
  paymentStatus: z.enum(["pending", "paid"]).optional(),
  /** Livraison réglée sur WhatsApp : payée ou non, et le montant convenu (FCFA). */
  delivery: z.object({ paid: z.boolean(), amount: z.number().int().min(0).max(10_000_000).nullish() }).optional(),
});

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id: parseInt(id) },
    include: { items: true, shipment: { include: { livreur: true } }, lot: true },
  });

  if (!order) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });

  const [events, customerOrdersCount] = await Promise.all([
    getOrderEvents(order),
    prisma.order.count({ where: { email: { equals: order.email, mode: "insensitive" } } }),
  ]);

  return NextResponse.json({
    ...order,
    events,
    customerOrdersCount,
    // Lien signé vers la facture, à partager au client (WhatsApp / e-mail).
    invoicePath: order.paymentStatus === "paid" ? invoicePath(order.id) : null,
    // Lien de suivi signé, à partager au client.
    trackPath: trackingPath(order),
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.status && !parsed.data.customer && !parsed.data.paymentStatus && !parsed.data.delivery)) {
    return NextResponse.json({ message: "Statut, paiement ou informations client requis" }, { status: 400 });
  }
  const { status, customer, paymentStatus, delivery } = parsed.data;

  const existing = await prisma.order.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });

  const updated = await prisma.order.update({
    where: { id: parseInt(id) },
    data: {
      ...(status && { status }),
      ...(paymentStatus && { paymentStatus, paidAt: paymentStatus === "paid" ? new Date() : null }),
      ...(delivery && {
        deliveryPaid: delivery.paid,
        deliveryPaidAt: delivery.paid ? new Date() : null,
        deliveryAmount: delivery.paid ? (delivery.amount ?? null) : null,
      }),
      ...(customer && {
        ...customer,
        quartier: customer.quartier || null,
        notes: customer.notes || null,
      }),
    },
    include: { items: true },
  });

  if (status && status !== existing.status) {
    await prisma.auditLog.create({ data: { action: "STATUS", entite: "Order", entiteId: updated.id, details: statusMessage(status) } });
  }
  if (paymentStatus && paymentStatus !== existing.paymentStatus) {
    await prisma.auditLog.create({
      data: {
        action: "PAYMENT",
        entite: "Order",
        entiteId: updated.id,
        details: paymentStatus === "paid" ? "Paiement vérifié et marqué comme reçu" : "Paiement repassé en attente",
      },
    });
    // Paiement reçu : facture envoyée au client (ou rappel dans l'historique sans e-mail configuré).
    if (paymentStatus === "paid") after(() => sendInvoiceAfterPayment(updated.id));
  }
  if (delivery) {
    const amount = delivery.amount ? ` (${new Intl.NumberFormat("fr-FR").format(delivery.amount)} FCFA)` : "";
    await prisma.auditLog.create({
      data: {
        action: "DELIVERY",
        entite: "Order",
        entiteId: updated.id,
        details: delivery.paid ? `Livraison payée sur WhatsApp${amount}` : "Livraison repassée en « non payée »",
      },
    });
  }
  if (customer) {
    await prisma.auditLog.create({ data: { action: "UPDATE", entite: "Order", entiteId: updated.id, details: "Informations client modifiées" } });
  }
  return NextResponse.json({ ...updated, statusLabel: ORDER_STATUS_LABELS[updated.status] });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.order.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Commande supprimée" });
}
