import { PAYMENT_LABELS, isManualMethod } from "@/lib/payments";
import { BRAND } from "@/config/brand";
import { emailConfigured, sendEmail } from "@/lib/email";
import { SHOP_NAME, SHOP_WHATSAPP } from "@/lib/shop-info";
import { SHIPPING_LABELS } from "@/lib/shipping";
import { courierChoice, deliveryOffSiteNote } from "@/lib/delivery";
import { gpSummary } from "@/lib/gp";
import { formatAmount, orderCurrency } from "@/lib/currency";
import { orderLabel } from "@/lib/order-label";

type ConfirmationOrder = {
  reference: string;
  number?: number | null;
  prenom: string;
  email: string;
  paiement: string;
  livraison: string;
  /** Envoi par GP : son GP ou celui que la boutique va trouver. */
  gpMode?: string | null;
  gpPhone?: string | null;
  gpName?: string | null;
  total: unknown;
  /** Frais de livraison encaissés (0 : livraison réglée à part sur WhatsApp). */
  shipping?: unknown;
  items: { productName: string; quantity: number; price: unknown }[];
  /** Devise de la commande (anciennes commandes : FCFA). */
  currency?: string | null;
};


function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * E-mail de confirmation avec le bouton « Suivre ma commande » (lien signé).
 * Envoyé seulement si Resend est configuré ; ne lève jamais.
 */
export async function sendOrderConfirmationEmail(order: ConfirmationOrder, trackUrl: string) {
  try {
    if (!emailConfigured() || !order.email) return;
    const money = (value: unknown) => formatAmount(Number(value) || 0, orderCurrency(order));
    const wave = isManualMethod(order.paiement);
    const label = PAYMENT_LABELS[order.paiement] ?? order.paiement;
    const button = wave ? `📷 Payer et envoyer la capture ${label}` : "Suivre ma commande";
    const rows = order.items
      .map(
        (item) =>
          `<tr><td style="padding:8px 0;font-size:14px;color:#44403c;">${item.quantity} × ${escapeHtml(item.productName)}</td><td style="padding:8px 0;font-size:14px;font-weight:700;color:#111;text-align:right;white-space:nowrap;">${money(Number(item.price) * item.quantity)}</td></tr>`,
      )
      .join("");
    const intro = wave
      ? `Dernière étape : payez avec ${label} puis envoyez la capture du reçu depuis votre page de suivi. Votre commande part dès que le paiement est vérifié.`
      : order.paiement === "cash"
        ? `Nous préparons votre commande. Vous réglerez ${money(Number(order.total))} au livreur, à la réception. Suivez chaque étape depuis votre page de suivi.`
        : "Nous préparons votre commande. Suivez chaque étape jusqu'à chez vous depuis votre page de suivi.";
    // Livraison non encaissée par le site (mode « sur WhatsApp ») : on le rappelle.
    const deliveryNote =
      Number(order.shipping) > 0
        ? ""
        : courierChoice(order.livraison) === "gp"
          ? `${gpSummary(order)}. ${deliveryOffSiteNote(order.livraison)}`.replace(/\.\. /, ". ")
          : deliveryOffSiteNote(order.livraison);

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f3;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f3;"><tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td style="background:${BRAND.colors.ink};padding:24px 28px;text-align:center;"><div style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff;">${BRAND.wordmark}${BRAND.wordmarkDot ? `<span style="color:${BRAND.colors.accent};">.</span>` : ""}</div></td></tr>
<tr><td style="padding:28px;">
<p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111;">Merci ${escapeHtml(order.prenom)} !</p>
<p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#57534e;">La commande <strong>${escapeHtml(orderLabel(order))}</strong> a bien été enregistrée (${courierChoice(order.livraison) ? escapeHtml(order.livraison) : `transport ${escapeHtml((SHIPPING_LABELS[order.livraison] ?? order.livraison).toLowerCase())}`}).</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#57534e;">${intro}</p>
${deliveryNote ? `<p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#57534e;">💬 ${deliveryNote}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 22px;"><tr><td style="border-radius:999px;background:${wave ? BRAND.colors.accent : BRAND.colors.ink};">
<a href="${escapeHtml(trackUrl)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:800;color:#ffffff;text-decoration:none;">${button}</a>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e7e5e4;border-bottom:1px solid #e7e5e4;">${rows}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;"><tr><td style="font-size:15px;font-weight:800;color:#111;">Total</td><td style="font-size:15px;font-weight:800;color:${BRAND.colors.accent};text-align:right;">${money(order.total)}</td></tr></table>
${SHOP_WHATSAPP ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#57534e;">Une question ? Écrivez-nous sur WhatsApp au ${escapeHtml(SHOP_WHATSAPP)}.</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;

    const text = [
      `Merci ${order.prenom} !`,
      `La commande ${orderLabel(order)} a bien été enregistrée.`,
      intro,
      ...(deliveryNote ? [deliveryNote] : []),
      "",
      `${button.replace("📷 ", "")} : ${trackUrl}`,
      "",
      ...order.items.map((item) => `- ${item.quantity} × ${item.productName} : ${money(Number(item.price) * item.quantity)}`),
      `Total : ${money(order.total)}`,
      `— ${SHOP_NAME}`,
    ].join("\n");

    await sendEmail({ to: order.email, subject: `Votre commande ${orderLabel(order)} — ${SHOP_NAME}`, html, text });
  } catch (error) {
    console.error("[order-confirmation-email]", error);
  }
}
