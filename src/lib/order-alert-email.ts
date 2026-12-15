import { formatAmount, orderCurrency } from "@/lib/currency";
import { BRAND } from "@/config/brand";
import { prisma } from "@/lib/prisma";
import { emailConfigured, sendEmail } from "@/lib/email";
import { SHOP_NAME, SHOP_WHATSAPP } from "@/lib/shop-info";
import { trackingPath } from "@/lib/invoice-link";
import { absoluteUrl } from "@/lib/site";
import { ORDER_ALERT_CUSTOMER, ORDER_ALERT_LABELS, type OrderAlert } from "@/lib/delivery-alerts";
import { orderLabel } from "@/lib/order-label";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const SUBJECTS: Record<OrderAlert, (reference: string) => string> = {
  delay: (reference) => `Votre commande ${reference} prend un peu de retard`,
  unreachable: (reference) => `Notre livreur n'arrive pas à vous joindre — commande ${reference}`,
  wrong_phone: (reference) => `Votre numéro semble incorrect — commande ${reference}`,
  payment_missing: (reference) => `Paiement non reçu — commande ${reference}`,
};

/**
 * Prévient le client d'une alerte signalée par l'admin (retard, injoignable, numéro
 * incorrect, paiement non reçu), avec le lien vers son suivi. Sans envoi d'e-mails
 * configuré, l'historique de la commande le signale (à prévenir sur WhatsApp). Ne lève jamais.
 */
export async function sendOrderAlertEmail(orderId: number, alert: OrderAlert) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, reference: true, number: true, prenom: true, email: true, total: true, currency: true, alertMessage: true },
    });
    if (!order?.email) return { ok: false, error: "no-email" };
    if (!emailConfigured()) {
      await prisma.auditLog.create({
        data: {
          action: "ALERT_EMAIL",
          entite: "Order",
          entiteId: orderId,
          details: `Alerte « ${ORDER_ALERT_LABELS[alert]} » visible sur le suivi, mais pas envoyée par e-mail (envoi non configuré) : prévenez le client sur WhatsApp`,
        },
      });
      return { ok: false, error: "not-configured" };
    }

    const content = ORDER_ALERT_CUSTOMER[alert];
    const trackUrl = absoluteUrl(trackingPath(order));
    const amount = formatAmount(Number(order.total) || 0, orderCurrency(order));
    const lines = [
      content.text,
      alert === "payment_missing" ? `Montant attendu : ${amount}.` : null,
      order.alertMessage ? `Message de la boutique : « ${order.alertMessage} »` : null,
    ].filter((line): line is string => Boolean(line));

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f3;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f3;"><tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td style="background:${BRAND.colors.ink};padding:24px 28px;text-align:center;"><div style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff;">${escapeHtml(BRAND.wordmark)}${BRAND.wordmarkDot ? `<span style="color:${BRAND.colors.accent};">.</span>` : ""}</div></td></tr>
<tr><td style="padding:28px;">
<p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111;">Bonjour ${escapeHtml(order.prenom)},</p>
<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#92400e;">${escapeHtml(content.title)} (commande ${escapeHtml(orderLabel(order))})</p>
${lines.map((line) => `<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#57534e;">${escapeHtml(line)}</p>`).join("")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto;"><tr><td style="border-radius:999px;background:#111111;">
<a href="${escapeHtml(trackUrl)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:800;color:#ffffff;text-decoration:none;">Voir ma commande</a>
</td></tr></table>
${SHOP_WHATSAPP ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#57534e;">Une question ? Écrivez-nous sur WhatsApp au ${escapeHtml(SHOP_WHATSAPP)}.</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;

    const text = [`Bonjour ${order.prenom},`, `${content.title} (commande ${orderLabel(order)})`, ...lines, "", `Voir ma commande : ${trackUrl}`, `— ${SHOP_NAME}`].join("\n");
    const result = await sendEmail({ to: order.email, subject: SUBJECTS[alert](orderLabel(order)), html, text });
    await prisma.auditLog.create({
      data: {
        action: "ALERT_EMAIL",
        entite: "Order",
        entiteId: orderId,
        details: result.ok ? `Alerte « ${ORDER_ALERT_LABELS[alert]} » envoyée par e-mail au client` : `Alerte non envoyée par e-mail : ${result.error}`,
      },
    });
    return result;
  } catch (error) {
    console.error("[order-alert-email]", error);
    return { ok: false, error: "Erreur lors de l'envoi" };
  }
}
