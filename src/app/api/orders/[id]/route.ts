import { formatAmount, orderCurrency } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import { INVALID_PHONE, normalizePhoneNumber } from "@/lib/phone";
import { INVALID_GP_PHONE } from "@/lib/gp";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { applyOrderAction, ALERT_LOG_ACTION, ORDER_ACTIONS, type OrderAction } from "@/lib/order-admin";
import { INCIDENT_ALERTS } from "@/lib/delivery-alerts";
import { orderIdsByPhone, phoneTail } from "@/lib/order-phone";
import { getOrderEvents, ORDER_STATUS_LABELS, statusMessage } from "../order-events";
import { invoicePath, trackingPath } from "@/lib/invoice-link";

const customerSchema = z.object({
  prenom: z.string().trim().min(1),
  nom: z.string().trim().min(1),
  telephone: z.string().trim().min(1),
  email: z.string().trim().email().or(z.literal("")),
  adresse: z.string().trim().min(1),
  quartier: z.string().trim().nullable().optional(),
  ville: z.string().trim().min(1),
  notes: z.string().trim().nullable().optional(),
});

const patchSchema = z.object({
  /** Action de la fiche (payée, livrée, archiver, alerte…), mêmes règles que les actions groupées. */
  action: z.enum(ORDER_ACTIONS).optional(),
  /** Mot pour le client avec une alerte. */
  message: z.string().max(200).nullish(),
  /** Ancien format : converti en action quand il y en a une (annuler, rétablir, livrer…). */
  status: z.enum(["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  customer: customerSchema.optional(),
  /** Paiement vérifié sur Wave (ou annulation d'une validation erronée). */
  paymentStatus: z.enum(["pending", "paid"]).optional(),
  /** Livraison réglée sur WhatsApp : payée ou non, et le montant convenu (FCFA). */
  delivery: z.object({ paid: z.boolean(), amount: z.number().int().min(0).max(10_000_000).nullish() }).optional(),
  /** Envoi par GP : le GP trouvé par la boutique (ou corrigé), et le prix convenu avec le client. */
  gp: z
    .object({
      name: z.string().trim().max(80).nullish(),
      phone: z.string().trim().min(1).max(40),
      agreedPrice: z.number().int().min(0).max(10_000_000).nullish(),
    })
    .optional(),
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

  // Ses commandes : même e-mail ou même numéro.
  const tail = phoneTail(order.telephone);
  const samePhone = tail.length >= 8 ? await orderIdsByPhone(tail) : [];
  const sameCustomer = [
    ...(order.email ? [{ email: { equals: order.email, mode: "insensitive" as const } }] : []),
    ...(samePhone.length ? [{ id: { in: samePhone } }] : []),
  ];
  const siblings = sameCustomer.length
    ? await prisma.order.findMany({ where: { OR: sameCustomer }, select: { id: true, reference: true, number: true } })
    : [{ id: order.id, reference: order.reference, number: order.number }];
  const [events, incidents] = await Promise.all([
    getOrderEvents(order),
    // Incidents : signalée « injoignable » ou « numéro incorrect », sur toutes ses commandes.
    prisma.auditLog.findMany({
      where: { entite: "Order", entiteId: { in: siblings.map((o) => o.id) }, action: { in: INCIDENT_ALERTS.map((a) => ALERT_LOG_ACTION[a]) } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const refs = new Map(siblings.map((o) => [o.id, o]));

  return NextResponse.json({
    ...order,
    events,
    customerOrdersCount: siblings.length,
    customerIncidents: incidents.length,
    customerIncidentList: incidents.map((log) => ({
      id: log.id,
      message: log.details ?? log.action,
      createdAt: log.createdAt,
      order: { id: log.entiteId, reference: refs.get(log.entiteId ?? 0)?.reference ?? "", number: refs.get(log.entiteId ?? 0)?.number ?? null },
    })),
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
  const orderId = parseInt(id);
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Action, paiement ou informations client requis" }, { status: 400 });
  const { status, customer, paymentStatus, delivery, message, gp } = parsed.data;
  const gpPhone = gp ? normalizePhoneNumber(gp.phone) : null;
  if (gp && !gpPhone) return NextResponse.json({ message: INVALID_GP_PHONE }, { status: 400 });
  if (customer) {
    const telephone = normalizePhoneNumber(customer.telephone);
    if (!telephone) return NextResponse.json({ message: INVALID_PHONE }, { status: 400 });
    customer.telephone = telephone;
  }

  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });

  // Ancien format → action (paiement, annulation, rétablissement, livraison).
  let action: OrderAction | undefined = parsed.data.action;
  let rawStatus: "PENDING" | "CONFIRMED" | undefined;
  if (!action && paymentStatus) action = paymentStatus === "paid" ? "paid" : "unpaid";
  if (!action && status && status !== existing.status) {
    if (status === "CANCELLED") action = "cancel";
    else if (existing.status === "CANCELLED") action = "restore";
    else if (status === "SHIPPED") action = "shipped";
    else if (status === "DELIVERED") action = "delivered";
    else if (existing.status === "DELIVERED") action = "undelivered";
    else rawStatus = status;
  }
  if (!action && !rawStatus && !customer && !delivery && !status && !gp) {
    return NextResponse.json({ message: "Action, paiement ou informations client requis" }, { status: 400 });
  }

  if (action) {
    const result = await applyOrderAction(orderId, action, { author: user.prenom || null, message });
    if (typeof result === "string") return NextResponse.json({ message: result }, { status: 409 });
  }

  if (rawStatus) {
    // Remise en attente / confirmée à la main (étapes d'import).
    const done = await prisma.order.updateMany({ where: { id: orderId, status: { notIn: ["CANCELLED", rawStatus] } }, data: { status: rawStatus } });
    if (done.count === 1) await prisma.auditLog.create({ data: { action: "STATUS", entite: "Order", entiteId: orderId, details: statusMessage(rawStatus) } });
  }

  if (delivery || customer) {
    await prisma.order.update({
      where: { id: orderId },
      data: {
        ...(delivery && {
          deliveryPaid: delivery.paid,
          deliveryPaidAt: delivery.paid ? new Date() : null,
          deliveryAmount: delivery.paid ? (delivery.amount ?? null) : null,
        }),
        ...(customer && { ...customer, quartier: customer.quartier || null, notes: customer.notes || null }),
      },
    });
  }
  if (delivery) {
    const amount = delivery.amount ? ` (${formatAmount(delivery.amount, orderCurrency(existing))})` : "";
    await prisma.auditLog.create({
      data: {
        action: "DELIVERY",
        entite: "Order",
        entiteId: orderId,
        details: delivery.paid ? `Livraison payée sur WhatsApp${amount}` : "Livraison repassée en « non payée »",
      },
    });
  }
  if (customer) {
    await prisma.auditLog.create({ data: { action: "UPDATE", entite: "Order", entiteId: orderId, details: "Informations client modifiées" } });
  }
  if (gp && gpPhone) {
    const gpName = gp.name || null;
    const agreed = gp.agreedPrice ?? null;
    await prisma.order.update({ where: { id: orderId }, data: { gpPhone, gpName, gpAgreedPrice: agreed } });
    const price = agreed != null ? ` · prix convenu ${formatAmount(agreed, orderCurrency(existing))}` : "";
    await prisma.auditLog.create({
      data: { action: "UPDATE", entite: "Order", entiteId: orderId, details: `GP enregistré : ${[gpName, gpPhone].filter(Boolean).join(" · ")}${price}` },
    });
  }

  const updated = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  return NextResponse.json({ ...updated, statusLabel: ORDER_STATUS_LABELS[updated!.status] });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.order.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Commande supprimée" });
}
