/**
 * Relances par e-mail des « Paniers abandonnés » (en plus de WhatsApp) : panier laissé au
 * checkout (lien signé qui le restaure) et commande mobile money jamais payée (lien de suivi
 * pour payer et envoyer le reçu). Envoyées par l'admin, une à la fois, jamais automatiquement.
 */
import { orderCurrency } from "@/lib/currency";
import { BRAND } from "@/config/brand";
import { prisma } from "@/lib/prisma";
import { emailConfigured, sendEmail } from "@/lib/email";
import { PAYMENT_LABELS } from "@/lib/payments";
import { SHOP_NAME, SHOP_WHATSAPP } from "@/lib/shop-info";
import { cartToken, trackingPath } from "@/lib/invoice-link";
import { formatMoney } from "@/lib/money";
import { orderLabel } from "@/lib/order-label";

export type ReminderResult = { ok: true } | { ok: false; status: number; message: string };

const NOT_CONFIGURED: ReminderResult = { ok: false, status: 400, message: "L'envoi d'e-mails n'est pas configuré sur ce serveur" };
const NO_EMAIL: ReminderResult = { ok: false, status: 400, message: "Ce client n'a pas laissé d'adresse e-mail" };

type Line = { name?: unknown; quantity?: unknown };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function itemsText(items: Line[]) {
  const names = items.slice(0, 3).map((item) => {
    const name = String(item.name ?? "Article");
    const quantity = Number(item.quantity) || 1;
    return quantity > 1 ? `${name} ×${quantity}` : name;
  });
  const rest = items.length - 3;
  return `${names.join(", ")}${rest > 0 ? ` et ${rest} autre${rest > 1 ? "s" : ""}` : ""}`;
}

/** Mise en page commune (même habillage que les autres e-mails de la boutique). */
function layout(input: { prenom: string; title: string; lines: string[]; button: string; url: string }) {
  const hello = input.prenom.trim() ? `Bonjour ${input.prenom.trim()},` : "Bonjour,";
  const help = SHOP_WHATSAPP ? `Une question ? Écrivez-nous sur WhatsApp au ${SHOP_WHATSAPP}.` : null;
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f3;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f3;"><tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td style="background:${BRAND.colors.ink};padding:24px 28px;text-align:center;"><div style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff;">${escapeHtml(BRAND.wordmark)}${BRAND.wordmarkDot ? `<span style="color:${BRAND.colors.accent};">.</span>` : ""}</div></td></tr>
<tr><td style="padding:28px;">
<p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111;">${escapeHtml(hello)}</p>
<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#111;">${escapeHtml(input.title)}</p>
${input.lines.map((line) => `<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#57534e;">${escapeHtml(line)}</p>`).join("")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto;"><tr><td style="border-radius:999px;background:#111111;">
<a href="${escapeHtml(input.url)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:800;color:#ffffff;text-decoration:none;">${escapeHtml(input.button)}</a>
</td></tr></table>
${help ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#57534e;">${escapeHtml(help)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [hello, input.title, ...input.lines, "", `${input.button} : ${input.url}`, help, `— ${SHOP_NAME}`]
    .filter((line): line is string => line !== null)
    .join("\n");
  return { html, text };
}

/** Panier abandonné : e-mail avec le lien qui remet le panier et pré-remplit les coordonnées. */
export async function emailAbandonedCart(id: number, origin: string): Promise<ReminderResult> {
  const cart = await prisma.abandonedCheckout.findUnique({ where: { id } });
  if (!cart || cart.status !== "open") return { ok: false, status: 404, message: "Panier introuvable" };
  if (!cart.email) return NO_EMAIL;
  if (!emailConfigured()) return NOT_CONFIGURED;

  const items = Array.isArray(cart.items) ? (cart.items as Line[]) : [];
  const url = `${origin}/panier/recuperer/${cart.id}?t=${encodeURIComponent(cartToken(cart.id))}`;
  const { html, text } = layout({
    prenom: cart.prenom,
    title: "Votre panier vous attend",
    lines: [
      `Vous avez laissé ${itemsText(items) || "des articles"} dans votre panier (${formatMoney(cart.subtotal)}).`,
      "Il est gardé pour vous : un clic suffit pour le retrouver, vos coordonnées sont déjà remplies.",
    ],
    button: "Retrouver mon panier",
    url,
  });
  const sent = await sendEmail({ to: cart.email, subject: `Votre panier vous attend chez ${SHOP_NAME}`, html, text });
  if (!sent.ok) return { ok: false, status: 502, message: "L'e-mail n'a pas pu partir, réessayez" };
  await prisma.abandonedCheckout.update({ where: { id }, data: { remindedAt: new Date(), reminderCount: { increment: 1 } } });
  return { ok: true };
}

/** Commande mobile money non payée : e-mail avec le lien de suivi pour payer et envoyer le reçu. */
export async function emailUnpaidOrder(id: number, origin: string): Promise<ReminderResult> {
  const order = await prisma.order.findUnique({
    where: { id },
    select: { id: true, reference: true, number: true, prenom: true, email: true, total: true, currency: true, paiement: true, paymentStatus: true },
  });
  if (!order) return { ok: false, status: 404, message: "Commande introuvable" };
  if (order.paymentStatus === "paid") return { ok: false, status: 400, message: "Cette commande est déjà payée" };
  if (!order.email) return NO_EMAIL;
  if (!emailConfigured()) return NOT_CONFIGURED;

  const label = PAYMENT_LABELS[order.paiement] ?? "Wave";
  const reference = orderLabel(order);
  const { html, text } = layout({
    prenom: order.prenom,
    title: `Commande ${reference} : paiement en attente`,
    lines: [
      `Votre commande ${reference} (${formatMoney(Number(order.total), orderCurrency(order))}) est bien enregistrée, mais nous n'avons pas encore reçu le paiement ${label}.`,
      `Pour la confirmer : payez avec ${label}, puis envoyez la capture du reçu depuis le suivi de votre commande.`,
    ],
    button: "Payer et envoyer mon reçu",
    url: `${origin}${trackingPath(order)}`,
  });
  const sent = await sendEmail({ to: order.email, subject: `Commande ${reference} : paiement en attente`, html, text });
  if (!sent.ok) return { ok: false, status: 502, message: "L'e-mail n'a pas pu partir, réessayez" };
  await prisma.order.update({ where: { id }, data: { paymentReminderAt: new Date(), paymentReminderCount: { increment: 1 } } });
  await prisma.auditLog.create({ data: { action: "RECEIPT", entite: "Order", entiteId: id, details: "Relance de paiement envoyée par e-mail" } });
  return { ok: true };
}
