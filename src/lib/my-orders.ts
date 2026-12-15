/**
 * Commandes passées depuis cet appareil (sans compte), avec leur lien de suivi
 * signé : le client retrouve son suivi depuis « Mon compte » ou « Suivre ma
 * commande », et ses commandes rejoignent son compte s'il en crée un.
 */
const KEY = "shop-my-orders";
const MAX = 10;
/** Même durée de vie que le lien de suivi signé (60 jours). */
const TTL = 60 * 24 * 3600 * 1000;

export type RememberedOrder = {
  reference: string;
  /** Numéro lisible (#27) ; absent des anciennes entrées. */
  number?: number | null;
  /** Jeton du lien de suivi signé (null pour les anciennes entrées). */
  token: string | null;
  total: number;
  /** Devise du total (absente des anciennes entrées : FCFA). */
  currency?: string | null;
  createdAt: string;
  savedAt?: number;
};

export function readRememberedOrders(): RememberedOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((o) => typeof o?.reference === "string")
      .map((o) => ({ token: null, ...o }))
      .filter((o) => !o.savedAt || Date.now() - o.savedAt < TTL);
  } catch {
    return [];
  }
}

export function rememberOrder(order: Omit<RememberedOrder, "savedAt">) {
  try {
    const list = readRememberedOrders().filter((o) => o.reference !== order.reference);
    localStorage.setItem(KEY, JSON.stringify([{ ...order, savedAt: Date.now() }, ...list].slice(0, MAX)));
  } catch {
    /* stockage indisponible : le client garde la référence et l'e-mail */
  }
}

/** Retire de l'appareil les commandes désormais rattachées au compte. */
export function forgetOrders(references: string[]) {
  try {
    const list = readRememberedOrders().filter((o) => !references.includes(o.reference));
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function rememberedOrderHref(order: RememberedOrder) {
  return `/commande/${encodeURIComponent(order.reference)}${order.token ? `?t=${encodeURIComponent(order.token)}` : ""}`;
}
