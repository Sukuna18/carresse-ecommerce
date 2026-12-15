// Types et constantes d'affichage partagés par la liste et la fiche commande.
import type { Tone } from "@/common/components/admin/kit";
import { orderLabel } from "@/lib/order-label";
import { courierChoice, deliveryPriceNote } from "@/lib/delivery";

export type OrderStatus = "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export type OrderItem = {
  id: number;
  productName: string;
  productImage: string;
  price: number | string;
  quantity: number;
  selectedOptions?: Record<string, string> | null;
};

export type OrderEvent = {
  id: string;
  type: "comment" | "status" | "shipment" | "created" | "update";
  message: string;
  createdAt: string;
};

export type Order = {
  id: number;
  reference: string;
  /** Devise de la commande (FCFA par défaut) et taux vers le FCFA au jour de la commande. */
  currency?: string | null;
  xofRate?: string | number | null;
  /** Numéro lisible (#27), voir orderLabel. */
  number?: number | null;
  status: OrderStatus;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  country: string;
  adresse: string;
  quartier: string | null;
  zone: string | null;
  ville: string;
  notes: string | null;
  livraison: string;
  /** Envoi par GP : « own » (GP du client) ou « shop » (trouvé par la boutique), son numéro, son nom, le prix convenu. */
  gpMode?: string | null;
  gpPhone?: string | null;
  gpName?: string | null;
  gpAgreedPrice?: number | null;
  shippingWeight: number | string | null;
  shippingRate: number | null;
  shipping: number | string;
  /** Livraison réglée sur WhatsApp, marquée par l'admin. */
  deliveryPaid?: boolean;
  deliveryPaidAt?: string | null;
  deliveryAmount?: number | null;
  paiement: string;
  paymentRef: string | null;
  paymentStatus: "pending" | "paid" | string;
  paidAt: string | null;
  paymentDeclaredAt: string | null;
  paymentProofUrl: string | null;
  paymentProofRef: string | null;
  subtotal: number | string;
  discount: number | string;
  /** Frais PayPal, compris dans le total. */
  paymentFee?: number | string;
  total: number | string;
  createdAt: string;
  /** Archivée : hors des listes courantes, retrouvée par la recherche. */
  archivedAt?: string | null;
  /** Alerte visible par le client sur son suivi. */
  alertType?: string | null;
  alertMessage?: string | null;
  alertAt?: string | null;
  /** "admin" : saisie par l'admin (téléphone / boutique). */
  source?: string | null;
  items: OrderItem[];
  events?: OrderEvent[];
  customerOrdersCount?: number;
  /** Fois où le client a été signalé injoignable / numéro incorrect, sur toutes ses commandes. */
  customerIncidents?: number;
  customerIncidentList?: { id: number; message: string; createdAt: string; order: { id: number | null; reference: string; number?: number | null } }[];
  lotId?: number | null;
  lot?: { id: number; name: string; mode: string; status: string; eta: string | null; departedAt: string | null; arrivedAt: string | null } | null;
  /** Lien signé vers la facture PDF (commande payée uniquement). */
  invoicePath?: string | null;
  /** Lien de suivi signé (60 jours). */
  trackPath?: string;
  shipment?: {
    id: number;
    status: string;
    trackingNumber: string | null;
    livreur: { id: number; nom: string; telephone: string } | null;
  } | null;
};

export const STATUSES: OrderStatus[] = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};

export const STATUS_PLURALS: Record<OrderStatus, string> = {
  PENDING: "En attente",
  CONFIRMED: "Confirmées",
  SHIPPED: "Expédiées",
  DELIVERED: "Livrées",
  CANCELLED: "Annulées",
};

export const STATUS_TONES: Record<OrderStatus, Tone> = {
  PENDING: "amber",
  CONFIRMED: "blue",
  SHIPPED: "brand",
  DELIVERED: "green",
  CANCELLED: "red",
};

export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  PENDING: "CONFIRMED",
  CONFIRMED: "SHIPPED",
  SHIPPED: "DELIVERED",
  DELIVERED: null,
  CANCELLED: null,
};

/** Libellé du bouton qui fait passer à l'étape suivante. */
export const NEXT_STATUS_ACTIONS: Record<OrderStatus, string> = {
  PENDING: "Confirmer la commande",
  CONFIRMED: "Marquer comme expédiée",
  SHIPPED: "Marquer comme livrée",
  DELIVERED: "",
  CANCELLED: "",
};

export const PAYMENT_LABELS: Record<string, string> = {
  wave: "Wave",
  card: "Carte bancaire (Stripe)",
  orange_money: "Orange Money",
  cash: "Paiement à la livraison",
  livraison: "Paiement à la livraison",
  stripe: "Carte",
  paypal: "PayPal",
  whatsapp: "WhatsApp",
};

/** Récapitulatif texte de la commande (WhatsApp, e-mail pré-rempli). */
export function buildReceipt(order: Order, money: (v: number | string) => string, invoiceUrl?: string | null, trackUrl?: string | null) {
  const lines = order.items.map((item) => {
    const options = Object.values(item.selectedOptions ?? {}).filter(Boolean).join(", ");
    return `• ${item.quantity} × ${item.productName}${options ? ` (${options})` : ""} — ${money(Number(item.price) * item.quantity)}`;
  });
  const discount = Number(order.discount) || 0;
  const fee = Number(order.paymentFee) || 0;
  const shipping = Math.max(0, Number(order.total) - fee - Number(order.subtotal) + discount);
  const paid = order.paymentStatus === "paid";
  return [
    `Bonjour ${order.prenom},`,
    `Merci pour votre commande ${orderLabel(order)} !`,
    "",
    ...lines,
    "",
    `Sous-total : ${money(order.subtotal)}`,
    discount > 0 ? `Remise : -${money(discount)}` : null,
    shipping > 0 ? `Transport : ${money(shipping)}` : courierChoice(order.livraison) ? `Livraison : ${deliveryPriceNote(order.livraison).replace(/^./, (c) => c.toLowerCase())}` : order.deliveryPaid ? `Livraison : payée${order.deliveryAmount ? ` (${money(order.deliveryAmount)})` : ""}` : "Livraison : à régler sur WhatsApp",
    fee > 0 ? `Frais ${PAYMENT_LABELS[order.paiement] ?? "de paiement"} : ${money(fee)}` : null,
    `Total : ${money(order.total)}`,
    "",
    paid ? "Paiement : reçu, merci ✅" : `Paiement : ${PAYMENT_LABELS[order.paiement] ?? order.paiement} (en attente)`,
    courierChoice(order.livraison) === "own" ? "Livraison : récupérée par votre livreur" : `Livraison à : ${fullAddress(order)}`,
    invoiceUrl || trackUrl ? "" : null,
    trackUrl ? `📦 Suivre votre commande : ${trackUrl}` : null,
    invoiceUrl ? `📄 Votre facture : ${invoiceUrl}` : null,
    "",
    "À très bientôt !",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export function fullAddress(order: Pick<Order, "adresse" | "quartier" | "zone" | "ville" | "country">) {
  return [order.adresse, order.quartier, order.zone, order.ville, order.country].filter(Boolean).join(", ");
}

/** Numéro international pour les liens wa.me (Sénégal par défaut). */
export function whatsappNumber(phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9) digits = `221${digits}`;
  return digits;
}

export function unitsOf(order: Pick<Order, "items">) {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

/** État du paiement à afficher (badge) — null quand il n'y a rien à signaler. */
export function paymentBadge(order: Pick<Order, "paiement" | "paymentStatus" | "paymentDeclaredAt" | "status">): { label: string; tone: Tone } | null {
  if (order.paymentStatus === "paid") return { label: "Payée", tone: "green" };
  if (order.status === "CANCELLED") return null;
  if (order.paiement === "card") return { label: "Carte non payée", tone: "gray" };
  if (order.paiement === "paypal") return { label: "PayPal non payé", tone: "gray" };
  if (order.paiement === "cash") return { label: "À encaisser à la livraison", tone: "amber" };
  if (order.paiement !== "wave" && order.paiement !== "orange_money") return null;
  if (order.paymentDeclaredAt) return { label: "Paiement à vérifier", tone: "blue" };
  return { label: `${order.paiement === "wave" ? "Wave" : "Orange Money"} non payé`, tone: "gray" };
}

/* ─── Statuts simplifiés (comme nadirbeauty) ─────────────────────────────── */

/** cod : paiement à la livraison pas encore encaissé — à préparer et livrer sans attendre. */
export type SimpleStatus = "unpaid" | "cod" | "paid" | "delivered" | "cancelled";

export function getSimpleStatus(order: Pick<Order, "status" | "paymentStatus"> & { paiement?: string }): SimpleStatus {
  if (order.status === "CANCELLED") return "cancelled";
  if (order.status === "DELIVERED") return "delivered";
  if (order.paymentStatus === "paid") return "paid";
  return order.paiement === "cash" ? "cod" : "unpaid";
}

/** Livrée sans paiement confirmé. */
export function isDeliveredUnpaid(order: Pick<Order, "status" | "paymentStatus">) {
  return order.status === "DELIVERED" && order.paymentStatus !== "paid";
}

/** Badge d'une commande livrée mais pas encore payée (argent du livreur à récupérer en paiement à la livraison). */
export function deliveredUnpaidLabel(order: { paiement?: string }) {
  return order.paiement === "cash" ? "💵 Argent à encaisser" : "🟡 Non payée";
}

/** La commande peut partir en livraison : payée, ou en paiement à la livraison. */
export function canShip(order: { paymentStatus: string; paiement?: string }) {
  return order.paymentStatus === "paid" || order.paiement === "cash";
}

/** Icône d'abord : reconnaissable sans lire (la même partout dans l'admin). */
export const SIMPLE_STATUS_LABELS: Record<SimpleStatus, string> = {
  unpaid: "🟡 Non payée",
  cod: "💵 À livrer · paiement à la livraison",
  paid: "📦 Payée · à livrer",
  delivered: "✅ Livrée",
  cancelled: "❌ Annulée",
};

export const SIMPLE_STATUS_TONES: Record<SimpleStatus, Tone> = {
  unpaid: "amber",
  cod: "amber",
  paid: "green",
  delivered: "blue",
  cancelled: "red",
};

/** Non payée avec une capture de paiement à vérifier. */
export function needsProofCheck(order: Pick<Order, "status" | "paymentStatus" | "paymentDeclaredAt">) {
  return Boolean(order.paymentDeclaredAt) && order.paymentStatus !== "paid" && order.status !== "CANCELLED";
}

/** Non payée depuis plus d'un jour sans capture : probablement abandonnée. */
export function isStaleUnpaid(order: Pick<Order, "status" | "paymentStatus" | "paymentDeclaredAt" | "createdAt">) {
  return (
    order.paymentStatus !== "paid" &&
    !order.paymentDeclaredAt &&
    (order.status === "PENDING" || order.status === "CONFIRMED") &&
    Date.now() - new Date(order.createdAt).getTime() > 24 * 60 * 60 * 1000
  );
}

/** Les 9 derniers chiffres : le même numéro quel que soit son format. */
export function phoneKey(phone: string) {
  return phone.replace(/\D/g, "").slice(-9);
}

/**
 * Doublons probables : même numéro, non payées, passées à moins de 48 h d'intervalle
 * (le client a recommencé sa commande). Renvoie les ids concernés.
 */
export function findDuplicates(orders: Pick<Order, "id" | "telephone" | "status" | "paymentStatus" | "createdAt">[]) {
  const byPhone = new Map<string, { id: number; at: number }[]>();
  for (const order of orders) {
    if (order.status === "CANCELLED" || order.paymentStatus === "paid") continue;
    const key = phoneKey(order.telephone);
    if (key.length < 8) continue;
    const list = byPhone.get(key) ?? [];
    list.push({ id: order.id, at: new Date(order.createdAt).getTime() });
    byPhone.set(key, list);
  }
  const duplicates = new Set<number>();
  for (const list of byPhone.values()) {
    for (const a of list) {
      for (const b of list) {
        if (a.id !== b.id && Math.abs(a.at - b.at) < 48 * 60 * 60 * 1000) duplicates.add(a.id);
      }
    }
  }
  return duplicates;
}
