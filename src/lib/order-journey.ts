/**
 * Suivi de commande sans import (Caresse) : six étapes avec une phrase chacune, à la place des
 * étapes d'import (fournisseur, transport, arrivée à Dakar) de `import-lots.ts`.
 * Les statuts de la commande ne sont que reçue / confirmée / en livraison / livrée : une commande
 * confirmée (ou payée) est « en cours de préparation » ; « prête à être expédiée » est franchie
 * quand elle part en livraison.
 */
import { BRAND } from "@/config/brand";
import { trackingLabel, type TrackingOrder } from "@/lib/import-lots";

export const JOURNEY_STEPS = [
  { key: "received", label: "Commande reçue", text: "Nous avons bien reçu votre commande." },
  { key: "confirmed", label: "Commande confirmée", text: "Votre commande a été validée." },
  { key: "preparing", label: "En cours de préparation", text: `Nous préparons votre ${BRAND.name} avec soin.` },
  { key: "ready", label: "Prête à être expédiée", text: "Votre colis est prêt à vous rejoindre." },
  { key: "delivery", label: "En cours de livraison", text: "Encore un peu de patience…" },
  { key: "delivered", label: "Livrée", text: "Votre instant de douceur commence." },
] as const;

/** Index de l'étape en cours dans JOURNEY_STEPS (les précédentes sont franchies). */
export function journeyStep(order: TrackingOrder) {
  if (order.status === "DELIVERED") return 5;
  if (order.status === "SHIPPED") return 4;
  if (order.status === "CONFIRMED" || order.paymentStatus === "paid") return 2;
  return 0;
}

/** État court de la commande (liste « Mes commandes », en-têtes). */
export function orderStatusLabel(order: TrackingOrder) {
  if (BRAND.modules.importLogistics) return trackingLabel(order);
  if (order.status === "CANCELLED") return "Annulée";
  return JOURNEY_STEPS[journeyStep(order)].label;
}

/** « n°0007 » : numéro lisible sur quatre chiffres (sinon la référence). */
export function orderNumberText(order: { reference: string; number?: number | null }) {
  return order.number ? `n°${String(order.number).padStart(4, "0")}` : order.reference;
}
