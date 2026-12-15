/** Côté boutique d'un paiement PayPal : la commande passe payée quand PayPal le confirme. */
import { formatAmount, orderCurrency } from "@/lib/currency";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyAdmins } from "@/lib/admin-alerts";
import { sendInvoiceAfterPayment } from "@/lib/invoice-email";
import { captureMatches, type PayPalCapture } from "@/lib/paypal";
import { orderLabel } from "@/lib/order-label";

/**
 * Commande payée (journal, alerte admin, facture par e-mail), comme pour la carte. Idempotent : la page de
 * retour et la notification PayPal peuvent toutes deux arriver ici.
 */
export async function markPaidByPayPal(orderId: number, capture: PayPalCapture) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, reference: true, number: true, total: true, currency: true, xofRate: true, prenom: true, ville: true, paymentStatus: true } });
  if (!order) return { error: "Commande introuvable" } as const;
  if (order.paymentStatus === "paid") return { ok: true } as const;
  if (!captureMatches(capture, { reference: order.reference, total: Number(order.total), currency: order.currency, xofRate: Number(order.xofRate) })) {
    console.error("[paypal] montant ou commande différents", { orderId, capture });
    return { error: "Le paiement ne correspond pas à la commande. Contactez la boutique." } as const;
  }
  const updated = await prisma.order.updateMany({
    where: { id: order.id, paymentStatus: { not: "paid" } },
    data: { paymentStatus: "paid", paidAt: new Date(), paiement: "paypal" },
  });
  if (updated.count === 1) {
    await prisma.auditLog.create({
      data: { action: "PAYMENT", entite: "Order", entiteId: order.id, details: `Payée par PayPal : ${capture.value} € (transaction ${capture.captureId})` },
    });
    // Facture par e-mail (ou rappel dans l'historique tant que l'e-mail n'est pas configuré).
    after(() => sendInvoiceAfterPayment(order.id));
    after(() =>
      notifyAdmins({
        title: `💳 Paiement PayPal reçu · ${orderLabel(order)}`,
        body: `${formatAmount(Number(order.total), orderCurrency(order))} · ${order.prenom} · ${order.ville}`,
        url: `/admin/commandes/${order.id}`,
        tag: `order-${order.id}`,
      }),
    );
  }
  return { ok: true } as const;
}
