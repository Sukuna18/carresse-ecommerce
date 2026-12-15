import { formatAmount, orderCurrency } from "@/lib/currency";
import { PAYMENT_LABELS } from "@/lib/payments";
/**
 * Alertes pour la boutique, comme les notifications « nouvelle commande » de
 * Shopify : un push sur chaque téléphone où un admin a activé les alertes (même
 * verrouillé) et un e-mail à l'adresse admin. Appelées depuis `after()` : ne
 * bloquent jamais la requête du client et ne lèvent jamais.
 */
import { prisma } from "@/lib/prisma";
import { broadcastPush } from "@/lib/web-push";
import { emailConfigured, sendEmail } from "@/lib/email";
import { orderLabel } from "@/lib/order-label";
import { siteOrigin } from "@/lib/site";

type AdminAlert = {
  /** Court, icône d'abord (lisible d'un coup d'œil) : « 🛍️ Nouvelle commande ». */
  title: string;
  /** Montant d'abord : « 25 000 FCFA · Awa · Dakar ». */
  body: string;
  /** Page admin ouverte au toucher de l'alerte. */
  url: string;
  /** Même tag = la nouvelle alerte remplace l'ancienne sur le téléphone. */
  tag: string;
};

/** Montant de la commande dans sa devise (anciennes commandes : FCFA). */
function amountOf(order: { total: unknown; currency?: string | null }) {
  return formatAmount(Number(order.total) || 0, orderCurrency(order)).replace(/[\u00a0\u202f]/g, " ");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type PushReport = { phones: number; delivered: number; failed: number; reasons: string[] };

async function pushToAdmins(alert: AdminAlert): Promise<PushReport> {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: { not: null } },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (subscriptions.length === 0) {
    console.warn(`[admin-alerts] « ${alert.title} » : aucun téléphone admin n'a activé les alertes`);
    return { phones: 0, delivered: 0, failed: 0, reasons: [] };
  }
  const { delivered, failed, goneIds, reasons } = await broadcastPush(subscriptions, { icon: "/icons/admin-192.png", ...alert });
  if (goneIds.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: goneIds } } });
  if (failed) console.error(`[admin-alerts] « ${alert.title} » : ${delivered} envoyée(s), ${failed} échec(s)`);
  return { phones: subscriptions.length, delivered, failed, reasons };
}

async function emailAdmin(alert: AdminAlert) {
  const to = process.env.ADMIN_ALERT_EMAIL;
  if (!to || !emailConfigured()) return;
  const link = `${siteOrigin()}${alert.url}`;
  await sendEmail({
    to,
    subject: `${alert.title} — ${alert.body}`,
    text: `${alert.title}\n${alert.body}\n\nVoir : ${link}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#111">
      <p style="font-size:22px;font-weight:700;margin:0 0 8px">${escapeHtml(alert.title)}</p>
      <p style="font-size:18px;margin:0 0 18px">${escapeHtml(alert.body)}</p>
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#111;color:#fff;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:700">Ouvrir la commande</a>
    </div>`,
  });
}

export async function notifyAdmins(alert: AdminAlert): Promise<PushReport | null> {
  const [push, email] = await Promise.allSettled([pushToAdmins(alert), emailAdmin(alert)]);
  for (const r of [push, email]) if (r.status === "rejected") console.error("[admin-alerts]", r.reason);
  return push.status === "fulfilled" ? push.value : null;
}

/** 🛍️ Nouvelle commande. */
export function alertNewOrder(order: { id: number; reference: string; number?: number | null; total: unknown; currency?: string | null; prenom: string; ville: string }) {
  return notifyAdmins({
    title: `🛍️ Nouvelle commande ${orderLabel(order)}`,
    body: `${amountOf(order)} · ${order.prenom} · ${order.ville}`,
    url: `/admin/commandes/${order.id}`,
    tag: `order-${order.id}`,
  });
}

/** 🧾 Le client a envoyé le reçu (Wave, Orange Money) : à vérifier, puis marquer payée. */
export function alertPaymentProof(order: { id: number; reference: string; number?: number | null; total: unknown; currency?: string | null; prenom: string; paiement: string }) {
  const label = PAYMENT_LABELS[order.paiement] ?? order.paiement;
  return notifyAdmins({
    title: `🧾 Preuve de paiement ${label} · ${orderLabel(order)}`,
    body: `${amountOf(order)} · ${order.prenom} · à vérifier dans ${label}`,
    url: `/admin/commandes/${order.id}`,
    tag: `order-${order.id}`,
  });
}
