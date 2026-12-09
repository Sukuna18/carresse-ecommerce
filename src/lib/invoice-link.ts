import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Lien public et signé vers la facture PDF (partagé par WhatsApp / e-mail).
 * Le jeton est un HMAC de l'id + date d'expiration : impossible à deviner ou
 * à falsifier, sans colonne en base.
 */
type Scope = "invoice" | "order" | "cart";
/** Durée de validité d'un lien partagé. */
const TTL_DAYS: Record<Scope, number> = { invoice: 90, order: 60, cart: 30 };

function secret() {
  const value = process.env.JWT_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET manquant");
  return "invoice-link-dev-secret";
}

function hmac(data: string) {
  return createHmac("sha256", secret()).update(data).digest("base64url").slice(0, 32);
}

function sign(scope: Scope, orderId: number) {
  // « <expiration en base36>.<signature> » : la date est signée aussi, donc non modifiable.
  const exp = Math.floor(Date.now() / 1000 + TTL_DAYS[scope] * 86400).toString(36);
  return `${exp}.${hmac(`${scope}:${orderId}:${exp}`)}`;
}

function verify(scope: Scope, orderId: number, token: string | null | undefined) {
  if (!token || token.length > 80) return false;
  const dot = token.indexOf(".");
  if (dot === -1) return false;
  const exp = token.slice(0, dot);
  const expiresAt = parseInt(exp, 36) * 1000;
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const a = Buffer.from(token.slice(dot + 1));
  const b = Buffer.from(hmac(`${scope}:${orderId}:${exp}`));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function invoiceToken(orderId: number) {
  return sign("invoice", orderId);
}

export function verifyInvoiceToken(orderId: number, token: string | null) {
  return verify("invoice", orderId, token);
}

/**
 * Jeton du lien de suivi (60 jours) : débloque les coordonnées du client sur la
 * page de suivi, l'envoi du reçu Wave, et prouve que la commande est la sienne
 * pour la rattacher à son compte.
 */
export function orderToken(orderId: number) {
  return sign("order", orderId);
}

export function verifyOrderToken(orderId: number, token: string | null | undefined) {
  return verify("order", orderId, token);
}

/** Chemin du suivi signé : /commande/<référence>?t=… */
export function trackingPath(order: { id: number; reference: string }) {
  return `/commande/${encodeURIComponent(order.reference)}?t=${orderToken(order.id)}`;
}

/** Chemin (relatif au site) de la facture publique, valable 90 jours. */
export function invoicePath(orderId: number) {
  return `/api/invoice/${orderId}?t=${invoiceToken(orderId)}`;
}

/** Lien de récupération d'un panier abandonné (30 jours), envoyé sur WhatsApp. */
export function cartToken(checkoutId: number) {
  return sign("cart", checkoutId);
}

export function verifyCartToken(checkoutId: number, token: string | null | undefined) {
  return verify("cart", checkoutId, token);
}
