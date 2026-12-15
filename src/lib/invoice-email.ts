import { BRAND } from "@/config/brand";
import { prisma } from "@/lib/prisma";
import { emailConfigured, sendEmail } from "@/lib/email";
import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { SHOP_NAME, SHOP_WHATSAPP } from "@/lib/shop-info";
import { orderFileId, orderLabel } from "@/lib/order-label";
import { formatAmount, orderCurrency } from "@/lib/currency";


function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function loadInvoiceOrder(orderId: number) {
  if (!Number.isInteger(orderId) || orderId <= 0) return null;
  return prisma.order.findUnique({ where: { id: orderId }, include: { items: { orderBy: { id: "asc" } } } });
}

type InvoiceOrder = NonNullable<Awaited<ReturnType<typeof loadInvoiceOrder>>>;

export function invoicePdfFor(order: InvoiceOrder) {
  return renderInvoicePdf(order);
}

export function invoiceFilename(order: Pick<InvoiceOrder, "reference" | "number">) {
  return `facture-${orderFileId(order)}.pdf`;
}

function invoiceEmail(order: InvoiceOrder) {
  const money = (value: unknown) => formatAmount(Number(value) || 0, orderCurrency(order));
  const rows = order.items
    .map(
      (item) =>
        `<tr><td style="padding:8px 0;font-size:14px;color:#44403c;">${item.quantity} × ${escapeHtml(item.productName)}</td><td style="padding:8px 0;font-size:14px;font-weight:700;color:#111;text-align:right;white-space:nowrap;">${money(Number(item.price) * item.quantity)}</td></tr>`,
    )
    .join("");
  const contact = SHOP_WHATSAPP ? ` ou écrivez-nous sur WhatsApp au ${SHOP_WHATSAPP}` : "";

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f3;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f3;"><tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td style="background:${BRAND.colors.ink};padding:24px 28px;text-align:center;">
<div style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff;">${BRAND.wordmark}${BRAND.wordmarkDot ? `<span style="color:${BRAND.colors.accent};">.</span>` : ""}</div>
</td></tr>
<tr><td style="padding:28px;">
<p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111;">Merci ${escapeHtml(order.prenom)} !</p>
<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#57534e;">Votre paiement pour la commande <strong>${escapeHtml(orderLabel(order))}</strong> a bien été reçu. Votre facture est en pièce jointe.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e7e5e4;border-bottom:1px solid #e7e5e4;">${rows}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
${Number(order.paymentFee) > 0 ? `<tr><td style="padding-bottom:6px;font-size:13px;color:#57534e;">Frais ${order.paiement === "paypal" ? "PayPal" : "de paiement"}</td><td style="padding-bottom:6px;font-size:13px;color:#57534e;text-align:right;">${money(order.paymentFee)}</td></tr>` : ""}
<tr><td style="font-size:15px;font-weight:800;color:#111;">Total payé</td><td style="font-size:15px;font-weight:800;color:${BRAND.colors.accent};text-align:right;">${money(order.total)}</td></tr>
</table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#57534e;">Livraison à : ${escapeHtml([order.adresse, order.quartier, order.ville].filter(Boolean).join(", "))}</p>
<p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#57534e;">Une question ? Répondez à cet e-mail${escapeHtml(contact)}.</p>
</td></tr>
<tr><td style="padding:20px 28px;background:#fafaf9;text-align:center;">
<p style="margin:0;font-size:15px;font-style:italic;color:${BRAND.colors.accent};">Merci de faire partie de notre univers.</p>
<p style="margin:6px 0 0;font-size:13px;color:${BRAND.colors.accent};">Avec toute notre attention,</p>
<p style="margin:4px 0 0;font-size:16px;font-weight:700;color:${BRAND.colors.gold};">${escapeHtml(BRAND.name)}</p>
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `Merci ${order.prenom} !`,
    `Votre paiement pour la commande ${orderLabel(order)} a bien été reçu. Votre facture est en pièce jointe.`,
    "",
    ...order.items.map((item) => `- ${item.quantity} × ${item.productName} : ${money(Number(item.price) * item.quantity)}`),
    "",
    Number(order.paymentFee) > 0 ? `Frais ${order.paiement === "paypal" ? "PayPal" : "de paiement"} : ${money(order.paymentFee)}` : "",
    `Total payé : ${money(order.total)}`,
    SHOP_WHATSAPP ? `Une question ? WhatsApp ${SHOP_WHATSAPP}` : "",
    `— ${SHOP_NAME}`,
  ].join("\n");

  return { subject: `Votre facture ${orderLabel(order)} — ${SHOP_NAME}`, html, text };
}

/** Envoie la facture PDF d'une commande payée par e-mail et l'inscrit dans l'historique. Ne lève jamais. */
export async function sendInvoiceEmail(orderId: number): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, error: "not-configured" };
    const order = await loadInvoiceOrder(orderId);
    if (!order) return { ok: false, error: "Commande introuvable" };
    if (order.paymentStatus !== "paid") return { ok: false, error: "La commande n'est pas payée" };
    if (!order.email) return { ok: false, error: "Le client n'a pas d'e-mail" };

    const pdf = await invoicePdfFor(order);
    const { subject, html, text } = invoiceEmail(order);
    const result = await sendEmail({ to: order.email, subject, html, text, attachments: [{ filename: invoiceFilename(order), content: pdf }] });

    await prisma.auditLog.create({
      data: {
        action: "RECEIPT",
        entite: "Order",
        entiteId: order.id,
        details: result.ok ? `Facture envoyée par e-mail à ${order.email}` : `Échec de l'envoi de la facture par e-mail (${result.error})`,
      },
    });
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  } catch (error) {
    console.error("[invoice-email]", error);
    return { ok: false, error: "Erreur lors de l'envoi" };
  }
}

/**
 * Après un paiement confirmé automatiquement (PayPal, carte) : la facture part par e-mail
 * (repris de nadirbeauty). Tant que l'envoi d'e-mails n'est pas configuré (RESEND_API_KEY,
 * MAIL_FROM), l'historique de la commande le signale : l'admin l'envoie alors depuis la
 * commande (WhatsApp ou e-mail pré-rempli). Ne lève jamais.
 */
export async function sendInvoiceAfterPayment(orderId: number) {
  try {
    if (emailConfigured()) return await sendInvoiceEmail(orderId);
    await prisma.auditLog.create({
      data: {
        action: "RECEIPT",
        entite: "Order",
        entiteId: orderId,
        details: "Facture à envoyer au client : l'envoi automatique par e-mail n'est pas encore configuré (envoyez-la depuis la commande)",
      },
    });
    return { ok: false, error: "not-configured" };
  } catch (error) {
    console.error("[invoice-email] après paiement", error);
    return { ok: false, error: "Erreur lors de l'envoi" };
  }
}
