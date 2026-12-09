/**
 * Côté navigateur des « Paniers abandonnés » : une clé par checkout (gardée
 * jusqu'à la commande), le panier envoyé quand le client donne son contact,
 * et le contact qu'un lien de récupération pré-remplit.
 */
import myAxios from "@/lib/axios/myAxios";

const KEY = "shop-checkout-draft-key";
const PREFILL = "shop-checkout-prefill";

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

/** Clé de ce checkout (créée au premier usage). */
export function draftKey() {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing) return existing;
    const key = newKey();
    localStorage.setItem(KEY, key);
    return key;
  } catch {
    return null;
  }
}

/** Après une commande, le prochain checkout est une nouvelle tentative. */
export function clearDraftKey() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

type DraftContact = { prenom: string; nom: string; email: string; telephone: string; ville?: string };
type DraftLine = { productId: number; quantity: number; selectedOptions: Record<string, string> };

/** Enregistre le panier avec le contact (ne bloque ni ne ralentit jamais le checkout). */
export function saveCheckoutDraft(contact: DraftContact, items: DraftLine[]) {
  const attemptKey = draftKey();
  if (!attemptKey) return;
  void myAxios
    .post("/storefront/checkout-draft", {
      attemptKey,
      ...contact,
      items: items.map((it) => ({ productId: it.productId, quantity: it.quantity, selectedOptions: it.selectedOptions })),
    })
    .catch(() => undefined);
}

export type CheckoutPrefill = { prenom: string; nom: string; email: string; telephone: string; ville?: string };

export function savePrefill(contact: CheckoutPrefill) {
  try {
    localStorage.setItem(PREFILL, JSON.stringify(contact));
  } catch {
    /* ignore */
  }
}

/** Le contact d'un lien de récupération, lu une seule fois. */
export function takePrefill(): CheckoutPrefill | null {
  try {
    const raw = localStorage.getItem(PREFILL);
    localStorage.removeItem(PREFILL);
    const value = raw ? (JSON.parse(raw) as CheckoutPrefill) : null;
    return value && typeof value.telephone === "string" ? value : null;
  } catch {
    return null;
  }
}
