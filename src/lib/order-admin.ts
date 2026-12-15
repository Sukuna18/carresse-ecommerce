/**
 * Actions de l'admin sur une commande (depuis sa fiche ou en masse depuis la liste).
 * Une seule fonction, applyOrderAction, pour que la fiche et les actions groupées
 * suivent exactement les mêmes règles. Chaque changement est gardé en base
 * (updateMany conditionnel) : un double clic ou deux admins en même temps ne
 * l'appliquent pas deux fois.
 */
import { formatAmount, orderCurrency } from "@/lib/currency";
import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendInvoiceAfterPayment } from "@/lib/invoice-email";
import { sendOrderAlertEmail } from "@/lib/order-alert-email";
import { ORDER_ALERT_LABELS, type OrderAlert } from "@/lib/delivery-alerts";
import { livreurOfOrder, syncLivreurAvailability } from "@/lib/livreurs";

export const ORDER_ACTIONS = [
  "paid",
  "unpaid",
  "shipped",
  "delivered",
  "undelivered",
  "cancel",
  "restore",
  "archive",
  "unarchive",
  "alert-delay",
  "alert-unreachable",
  "alert-wrong-phone",
  "alert-payment-missing",
  "clear-alert",
] as const;

export type OrderAction = (typeof ORDER_ACTIONS)[number];

export function isOrderAction(value: unknown): value is OrderAction {
  return typeof value === "string" && (ORDER_ACTIONS as readonly string[]).includes(value);
}

const ALERT_OF: Partial<Record<OrderAction, OrderAlert>> = {
  "alert-delay": "delay",
  "alert-unreachable": "unreachable",
  "alert-wrong-phone": "wrong_phone",
  "alert-payment-missing": "payment_missing",
};

/** Action de l'historique (audit_logs.action) pour chaque alerte : sert aussi à compter les incidents. */
export const ALERT_LOG_ACTION: Record<OrderAlert, string> = {
  delay: "ALERT_DELAY",
  unreachable: "ALERT_UNREACHABLE",
  wrong_phone: "ALERT_WRONG_PHONE",
  payment_missing: "ALERT_PAYMENT_MISSING",
};

const NO_ALERT = { alertType: null, alertMessage: null, alertAt: null };

/**
 * true : appliquée ; false : ne s'applique pas à cette commande (ex. « payée » sur une
 * commande déjà payée — les actions groupées l'ignorent) ; string : refus à afficher.
 */
export type OrderActionResult = boolean | string;

export async function applyOrderAction(
  orderId: number,
  action: OrderAction,
  options: {
    /** Qui agit (prénom de l'admin), noté dans l'historique. */
    author?: string | null;
    /** Mot pour le client (alertes, 200 caractères max). */
    message?: string | null;
    /** Conditions en plus, vérifiées dans la même mise à jour atomique. */
    onlyIf?: Prisma.OrderWhereInput;
  } = {},
): Promise<OrderActionResult> {
  const { author, onlyIf = {} } = options;
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return false;

  const notCancelled = { not: "CANCELLED" as const };
  const paid = order.paymentStatus === "paid";
  let applied = false;
  let log: { action: string; details: string } | null = null;

  const guarded = async (where: Prisma.OrderWhereInput, data: Prisma.OrderUpdateManyMutationInput) =>
    (await prisma.order.updateMany({ where: { id: orderId, ...onlyIf, ...where }, data })).count === 1;

  // La livraison ne commence qu'une fois le paiement confirmé (une commande non payée peut seulement être annulée),
  // sauf en paiement à la livraison : le livreur encaisse, la commande est marquée payée ensuite.
  const cashOnDelivery = order.paiement === "cash";
  if ((action === "shipped" || action === "delivered") && !paid && !cashOnDelivery && order.status !== "CANCELLED") {
    return "Marque d'abord la commande comme payée.";
  }
  const deliverable: Prisma.OrderWhereInput = cashOnDelivery ? {} : { paymentStatus: "paid" };

  switch (action) {
    case "paid":
      applied = await guarded({ paymentStatus: { not: "paid" }, status: notCancelled }, { paymentStatus: "paid", paidAt: new Date() });
      if (applied) {
        // Le suivi du client passe à « Paiement confirmé ».
        await prisma.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CONFIRMED" } });
        // « Paiement non reçu » ne s'applique plus.
        await prisma.order.updateMany({ where: { id: orderId, alertType: "payment_missing" }, data: NO_ALERT });
      }
      log = { action: "PAYMENT", details: "Paiement vérifié et marqué comme reçu" };
      break;
    case "unpaid":
      applied = await guarded({ paymentStatus: "paid", status: notCancelled }, { paymentStatus: "pending", paidAt: null });
      if (applied) await prisma.order.updateMany({ where: { id: orderId, status: "CONFIRMED" }, data: { status: "PENDING" } });
      log = { action: "PAYMENT", details: "Paiement repassé en attente" };
      break;
    case "shipped":
      applied = await guarded({ status: { in: ["PENDING", "CONFIRMED"] }, ...deliverable }, { status: "SHIPPED" });
      log = { action: "STATUS", details: "Statut → En livraison (expédiée)" };
      break;
    case "delivered":
      // Livrée : les alertes de livraison sont terminées.
      applied = await guarded({ status: { notIn: ["DELIVERED", "CANCELLED"] }, ...deliverable }, { status: "DELIVERED", ...NO_ALERT });
      if (applied) {
        // L'expédition en cours est terminée aussi (le livreur redevient disponible plus bas).
        const shipment = await prisma.shipment.findUnique({ where: { orderId }, select: { id: true, status: true } });
        if (shipment && !["delivered", "returned"].includes(shipment.status)) {
          await prisma.shipment.update({ where: { id: shipment.id }, data: { status: "delivered", deliveredAt: new Date() } });
          await prisma.shipmentEvent.create({ data: { shipmentId: shipment.id, status: "delivered", description: "Livrée" } });
        }
      }
      // Paiement à la livraison : livrée ne veut pas dire payée (l'admin confirme l'argent reçu à part).
      log = { action: "STATUS", details: cashOnDelivery && !paid ? "Statut → Livrée (paiement à encaisser)" : "Statut → Livrée" };
      break;
    case "undelivered":
      // Retour « à livrer » : confirmée si payée, sinon en attente.
      applied = await guarded({ status: "DELIVERED" }, { status: paid ? "CONFIRMED" : "PENDING" });
      log = { action: "STATUS", details: "Remise en « non livrée »" };
      break;
    case "cancel":
      // Statut et utilisation du code promo changent ensemble, ou pas du tout.
      applied = await prisma.$transaction(async (tx) => {
        const done = await tx.order.updateMany({ where: { id: orderId, ...onlyIf, status: notCancelled }, data: { status: "CANCELLED" } });
        if (done.count !== 1) return false;
        const use = await tx.promoUse.findUnique({ where: { orderId } });
        if (use) await tx.promoCode.updateMany({ where: { id: use.promoId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
        return true;
      });
      log = {
        action: "STATUS",
        details: paid
          ? `Statut → Annulée (elle était payée : remboursement de ${formatAmount(Number(order.total), orderCurrency(order))} à faire au client)`
          : "Statut → Annulée",
      };
      break;
    case "restore":
      applied = await prisma.$transaction(async (tx) => {
        const done = await tx.order.updateMany({
          where: { id: orderId, ...onlyIf, status: "CANCELLED" },
          data: { status: paid ? "CONFIRMED" : "PENDING" },
        });
        if (done.count !== 1) return false;
        // Le code promo utilisé est repris (la commande l'avait déjà obtenu).
        const use = await tx.promoUse.findUnique({ where: { orderId } });
        if (use) await tx.promoCode.update({ where: { id: use.promoId }, data: { usedCount: { increment: 1 } } });
        return true;
      });
      log = { action: "STATUS", details: "Commande rétablie" };
      break;
    case "archive":
      applied = await guarded({ archivedAt: null }, { archivedAt: new Date() });
      log = { action: "ARCHIVE", details: "Commande archivée" };
      break;
    case "unarchive":
      applied = await guarded({ archivedAt: { not: null } }, { archivedAt: null });
      log = { action: "ARCHIVE", details: "Commande désarchivée" };
      break;
    case "alert-delay":
    case "alert-unreachable":
    case "alert-wrong-phone":
    case "alert-payment-missing": {
      const type = ALERT_OF[action]!;
      if (type === "payment_missing" && paid) return "Cette commande est déjà marquée payée.";
      // Affiché tel quel au client : court.
      const words = options.message?.trim().slice(0, 200) || null;
      applied = await guarded({ status: { notIn: ["DELIVERED", "CANCELLED"] } }, { alertType: type, alertMessage: words, alertAt: new Date() });
      log = { action: ALERT_LOG_ACTION[type], details: `${ORDER_ALERT_LABELS[type]}${words ? ` — « ${words} »` : ""}` };
      break;
    }
    case "clear-alert":
      applied = await guarded({ alertType: { not: null } }, NO_ALERT);
      log = { action: "ALERT_CLEARED", details: "Alerte levée" };
      break;
  }

  if (!applied || !log) return false;
  await prisma.auditLog.create({
    data: { action: log.action, entite: "Order", entiteId: orderId, details: author ? `${log.details} · par ${author}` : log.details },
  });

  // Livreur « Occupé » / « Disponible » selon ses livraisons encore en cours.
  if (action === "delivered" || action === "undelivered" || action === "cancel" || action === "restore") {
    await syncLivreurAvailability([await livreurOfOrder(orderId)]);
  }

  // Paiement reçu : facture envoyée au client (ou rappel dans l'historique sans e-mail configuré).
  if (action === "paid") after(() => sendInvoiceAfterPayment(orderId));
  // Alerte : le client est prévenu par e-mail (son téléphone est peut-être le problème).
  const alert = ALERT_OF[action];
  if (alert && order.email) after(() => sendOrderAlertEmail(orderId, alert));
  return true;
}
