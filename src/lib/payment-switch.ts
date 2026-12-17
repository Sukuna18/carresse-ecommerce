/**
 * Changer de moyen de paiement sur une commande pas encore payée (comme nadirbeauty) : passée
 * avec Wave puis payée par carte ou PayPal, ou l'inverse. Le serveur change le mode au moment du
 * paiement réel, et recalcule les frais : ceux de PayPal sont ajoutés en passant à PayPal,
 * retirés en le quittant. Jamais après un paiement ni quand un reçu attend d'être vérifié.
 */
import { prisma } from "@/lib/prisma";
import { PAYMENT_LABELS, methodsForCurrency, type PaymentMethod } from "@/lib/payments";
import { paymentFeeFor, type PaymentFeeSettings } from "@/lib/payment-fees";
import { formatAmount, orderCurrency, roundAmount } from "@/lib/currency";

type SwitchableOrder = { id: number; paiement: string; paymentFee: unknown; total: unknown; currency?: string | null; xofRate?: unknown };

/** Commande en dirhams : PayPal (payé en euros) ou à la livraison ; en euros : PayPal seulement. */
export const FOREIGN_CURRENCY_METHODS = "Cette commande est en euros ou en dirhams : payez-la par PayPal (ou à la livraison pour une commande en dirhams).";
export function methodAllowedFor(order: { currency?: string | null }, method: string) {
  return methodsForCurrency([method as PaymentMethod], orderCurrency(order)).length > 0;
}

/** Nouveau total et nouveaux frais si la commande est payée avec `to` (sans rien écrire). */
export function totalsFor(order: SwitchableOrder, to: string, settings: PaymentFeeSettings) {
  const currency = orderCurrency(order);
  const base = roundAmount(Number(order.total) - (Number(order.paymentFee) || 0), currency);
  const paymentFee = paymentFeeFor(settings, to, base, currency, Number(order.xofRate) || 0);
  return { base, paymentFee, total: roundAmount(base + paymentFee, currency) };
}

/**
 * Passe la commande sur `to` (et ajuste les frais). Renvoie le nouveau total, ou null si la
 * commande a changé entre-temps (payée, reçu envoyé, autre changement) : rien n'est modifié.
 */
export async function switchPaymentMethod(order: SwitchableOrder, to: string, settings: PaymentFeeSettings) {
  if (!methodAllowedFor(order, to)) return null;
  const next = totalsFor(order, to, settings);
  if (order.paiement === to && next.paymentFee === (Number(order.paymentFee) || 0)) return { total: Number(order.total), paymentFee: next.paymentFee };
  const updated = await prisma.order.updateMany({
    where: {
      id: order.id,
      paiement: order.paiement,
      paymentFee: Number(order.paymentFee) || 0,
      paymentStatus: { not: "paid" },
      paymentDeclaredAt: null,
      status: { not: "CANCELLED" },
    },
    data: { paiement: to, paymentFee: next.paymentFee, total: next.total },
  });
  if (updated.count !== 1) return null;
  if (order.paiement !== to) {
    await prisma.auditLog.create({
      data: {
        action: "PAYMENT",
        entite: "Order",
        entiteId: order.id,
        details: `Mode de paiement changé : ${PAYMENT_LABELS[order.paiement] ?? order.paiement} → ${PAYMENT_LABELS[to] ?? to}${
          next.paymentFee !== (Number(order.paymentFee) || 0) ? ` (total ${formatAmount(next.total, orderCurrency(order))})` : ""
        }`,
      },
    });
  }
  return { total: next.total, paymentFee: next.paymentFee };
}
