/**
 * Web Push (standard VAPID) — notifications du navigateur, même site fermé.
 *
 * Variables (Vercel + .env) — générer UNE fois : npx web-push generate-vapid-keys
 *   VAPID_PUBLIC_KEY=…   VAPID_PRIVATE_KEY=… (secrète)   VAPID_SUBJECT=mailto:contact@…
 * Ne jamais les changer en production : les abonnements existants deviendraient invalides.
 */
import webpush, { type PushSubscription as WebPushSubscription } from "web-push";

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? "";
const VAPID_SUBJECT = process.env.VAPID_SUBJECT ?? "mailto:contact@example.com";

export const pushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (pushConfigured) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
export const vapidPublicKey = VAPID_PUBLIC_KEY;

export type PushPayload = { title: string; body: string; url?: string; tag?: string; icon?: string };

type StoredSubscription = { id: number; endpoint: string; p256dh: string; auth: string };

async function sendOne(subscription: WebPushSubscription, payload: PushPayload) {
  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify({ title: payload.title, body: payload.body, url: payload.url ?? "/", tag: payload.tag, icon: payload.icon ?? "/icons/icon-192.png" }),
      // Un service push lent ne bloque pas tout l'envoi.
      { timeout: 10_000 },
    );
    return { ok: true as const };
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    const body = String((err as { body?: unknown }).body ?? (err as Error).message ?? "").slice(0, 200);
    // Visible dans les journaux du serveur (ex. Apple : 403 BadJwtToken = VAPID_SUBJECT invalide).
    console.error(`[web-push] échec ${status ?? "réseau"} vers ${new URL(subscription.endpoint).hostname} : ${body}`);
    // 404/410 : le navigateur a révoqué l'abonnement.
    return { ok: false as const, gone: status === 404 || status === 410, reason: `${status ?? "réseau"} ${body}`.trim() };
  }
}

/** Envoie à une liste d'abonnements (50 à la fois) ; renvoie les abonnements révoqués à supprimer. */
export async function broadcastPush(subscriptions: StoredSubscription[], payload: PushPayload) {
  let delivered = 0;
  let failed = 0;
  const goneIds: number[] = [];
  const reasons: string[] = [];
  if (!pushConfigured) return { delivered, failed: subscriptions.length, goneIds, reasons: ["Clés VAPID absentes sur le serveur"] };
  for (let start = 0; start < subscriptions.length; start += 50) {
    await Promise.allSettled(
      subscriptions.slice(start, start + 50).map(async (sub) => {
        const result = await sendOne({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
        if (result.ok) delivered++;
        else {
          failed++;
          reasons.push(result.reason);
          if (result.gone) goneIds.push(sub.id);
        }
      }),
    );
  }
  return { delivered, failed, goneIds, reasons };
}

/** Services push des navigateurs uniquement : un abonnement ne peut pas nous faire appeler un autre serveur. */
const PUSH_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", ".push.apple.com", ".notify.windows.com"];

export function parseSubscription(body: unknown) {
  const b = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = b?.endpoint;
  const p256dh = b?.keys?.p256dh;
  const auth = b?.keys?.auth;
  if (typeof endpoint !== "string" || endpoint.length > 1000 || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (p256dh.length > 200 || auth.length > 100) return null;
  try {
    const url = new URL(endpoint);
    const allowed = url.protocol === "https:" && PUSH_HOSTS.some((h) => (h.startsWith(".") ? url.hostname.endsWith(h) : url.hostname === h));
    return allowed ? { endpoint, p256dh, auth } : null;
  } catch {
    return null;
  }
}
