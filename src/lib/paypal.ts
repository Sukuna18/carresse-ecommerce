/**
 * PayPal Checkout (API REST Orders v2), par redirection (repris de nadirbeauty) : le client paie
 * sur la page PayPal (avec son compte PayPal), revient sur le site, le serveur encaisse
 * (« capture ») et la commande passe payée. PayPal n'a pas le franc CFA : le montant est
 * payé en euros à la parité fixe (1 € = 655,957 FCFA), arrondi au centime supérieur.
 * Env : PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV (« live » ou « sandbox »),
 * PAYPAL_WEBHOOK_ID (facultatif : vérification des notifications PayPal).
 */
import { BRAND } from "@/config/brand";
import { paypalEurFor } from "@/lib/paypal-rate";
import { orderLabel } from "@/lib/order-label";

export { xofToEur, XOF_PER_EUR } from "@/lib/paypal-rate";

export function paypalConfigured() {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}

function apiBase() {
  return process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

let cached: { token: string; until: number } | null = null;
async function accessToken() {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const credentials = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const response = await fetch(`${apiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !data.access_token) throw new Error(`PayPal : connexion refusée (${data.error_description ?? response.status})`);
  cached = { token: data.access_token, until: Date.now() + (data.expires_in ?? 300) * 1000 };
  return data.access_token;
}

async function call<T>(method: string, path: string, body?: unknown, requestId?: string): Promise<{ ok: boolean; status: number; data: T }> {
  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      // Même identifiant lors d'une nouvelle tentative : PayPal ne le fait qu'une fois.
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return { ok: response.ok, status: response.status, data: (await response.json().catch(() => ({}))) as T };
}

type PayPalOrder = {
  id: string;
  status: string;
  links?: { href: string; rel: string }[];
  purchase_units?: {
    custom_id?: string;
    payments?: { captures?: { id: string; status: string; custom_id?: string; amount: { currency_code: string; value: string } }[] };
  }[];
};

/** Crée le paiement PayPal d'une commande ; renvoie la page où le client paie. */
export async function createPayPalCheckout(
  order: { reference: string; number?: number | null; total: number; currency?: string | null; xofRate?: number },
  returnUrl: string,
  cancelUrl: string,
) {
  const eur = paypalEurFor(order.total, order.currency, order.xofRate ?? 1);
  const { ok, data } = await call<PayPalOrder & { message?: string }>(
    "POST",
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: order.reference,
          custom_id: order.reference,
          description: `Commande ${orderLabel(order)} — ${BRAND.name}`.slice(0, 127),
          amount: { currency_code: "EUR", value: eur },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: BRAND.name.slice(0, 127),
            locale: "fr-FR",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            return_url: returnUrl,
            cancel_url: cancelUrl,
          },
        },
      },
    },
    `shop-${order.reference}-${eur}`,
  );
  const approve = data.links?.find((link) => link.rel === "payer-action" || link.rel === "approve")?.href;
  if (!ok || !approve) throw new Error(`PayPal : paiement non créé (${data.message ?? "réponse inattendue"})`);
  return { paypalOrderId: data.id, approveUrl: approve, eur };
}

/** Le paiement abouti d'une commande PayPal, s'il existe (montant en euros). */
function completedCapture(order: PayPalOrder) {
  const capture = order.purchase_units?.[0]?.payments?.captures?.find((item) => item.status === "COMPLETED");
  return capture
    ? { captureId: capture.id, currency: capture.amount.currency_code, value: capture.amount.value, reference: order.purchase_units?.[0]?.custom_id ?? capture.custom_id }
    : null;
}

export type PayPalCapture = NonNullable<ReturnType<typeof completedCapture>>;

/**
 * Encaisse le paiement que le client a validé chez PayPal (ou le relit s'il est déjà encaissé) :
 * le paiement abouti, ou la raison de l'échec.
 */
export async function capturePayPalOrder(paypalOrderId: string): Promise<{ capture: PayPalCapture } | { error: string }> {
  if (!/^[A-Z0-9]{10,30}$/.test(paypalOrderId)) return { error: "Paiement PayPal inconnu" };
  const captured = await call<PayPalOrder>("POST", `/v2/checkout/orders/${paypalOrderId}/capture`, {}, `cap-${paypalOrderId}`);
  let order: PayPalOrder = captured.data;
  if (!captured.ok) {
    // Déjà encaissé (page de retour rechargée, notification arrivée avant…) : on le relit.
    const current = await call<PayPalOrder>("GET", `/v2/checkout/orders/${paypalOrderId}`);
    if (!current.ok) return { error: "Paiement PayPal introuvable" };
    order = current.data;
  }
  let capture = completedCapture(order);
  // Réponse courte sans notre référence : on relit la commande PayPal complète.
  if (capture && !capture.reference) {
    const full = await call<PayPalOrder>("GET", `/v2/checkout/orders/${paypalOrderId}`);
    if (full.ok) capture = completedCapture(full.data) ?? capture;
  }
  if (!capture) {
    return { error: order.status === "APPROVED" || order.status === "PAYER_ACTION_REQUIRED" ? "Paiement pas encore validé chez PayPal" : "Paiement PayPal non abouti" };
  }
  return { capture };
}

/** Le paiement correspond à la commande : même référence, en euros, au moins son montant. */
export function captureMatches(
  capture: { currency: string; value: string; reference?: string },
  order: { reference: string; total: number; currency?: string | null; xofRate?: number },
) {
  return capture.reference === order.reference && capture.currency === "EUR" && Number(capture.value) >= Number(paypalEurFor(order.total, order.currency, order.xofRate ?? 1));
}

/** Vérifie qu'une notification vient bien de PayPal (signature vérifiée par PayPal). */
export async function verifyPayPalWebhook(headers: Headers, event: unknown) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;
  const { ok, data } = await call<{ verification_status?: string }>("POST", "/v1/notifications/verify-webhook-signature", {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  });
  return ok && data.verification_status === "SUCCESS";
}
