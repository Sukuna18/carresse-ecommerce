/**
 * Import (module importLogistics) : étapes du suivi et lots (envois groupés).
 * Logique pure, partagée par l'admin, l'API et la vitrine.
 */
export type LotStatus = "ordered" | "in_transit" | "arrived";
export const LOT_STATUSES: LotStatus[] = ["ordered", "in_transit", "arrived"];

export const LOT_STATUS_LABELS: Record<LotStatus, string> = {
  ordered: "Commandé chez le fournisseur",
  in_transit: "Expédié",
  arrived: "Arrivé à Dakar",
};

/** Bouton qui fait passer le lot à l'étape suivante. */
export const LOT_NEXT: Record<LotStatus, { status: LotStatus; action: string } | null> = {
  ordered: { status: "in_transit", action: "Marquer comme expédié" },
  in_transit: { status: "arrived", action: "Marquer comme arrivé à Dakar" },
  arrived: null,
};

/** Étapes vues par le client, de la commande à la livraison. */
export const TRACKING_STEPS = [
  { key: "received", label: "Commande reçue" },
  { key: "confirmed", label: "Paiement confirmé" },
  { key: "supplier", label: "Commandée chez le fournisseur" },
  { key: "shipped_china", label: "Expédiée" },
  { key: "arrived", label: "Arrivée à Dakar" },
  { key: "delivery", label: "En cours de livraison" },
  { key: "delivered", label: "Livrée" },
] as const;

export type TrackingOrder = {
  status: string;
  paymentStatus?: string | null;
  lot?: { status: string } | null;
};

/** Index de l'étape atteinte dans TRACKING_STEPS. */
export function trackingStep(order: TrackingOrder) {
  if (order.status === "DELIVERED") return 6;
  if (order.status === "SHIPPED") return 5;
  if (order.lot?.status === "arrived") return 4;
  if (order.lot?.status === "in_transit") return 3;
  if (order.lot?.status === "ordered") return 2;
  if (order.status === "CONFIRMED" || order.paymentStatus === "paid") return 1;
  return 0;
}

export function trackingLabel(order: TrackingOrder) {
  if (order.status === "CANCELLED") return "Annulée";
  return TRACKING_STEPS[trackingStep(order)].label;
}

/**
 * Délai maximal en jours d'après le texte des réglages :
 * « 7 à 15 jours » → 15, « 1 à 3 mois » → 90, « 2 semaines » → 14.
 */
export function delayMaxDays(text: string) {
  const numbers = [...text.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (numbers.length === 0) return null;
  const max = Math.max(...numbers);
  if (/mois/i.test(text)) return max * 30;
  if (/semaine/i.test(text)) return max * 7;
  return max;
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 3600 * 1000);
}
