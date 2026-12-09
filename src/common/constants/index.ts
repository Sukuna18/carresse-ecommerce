import React from "react";

export const ITEMS_PER_PAGE = 20;

export const errorToastStyle: React.CSSProperties = {
  backgroundColor: "#dc2626",
  color: "white",
};

export const successToastStyle: React.CSSProperties = {
  backgroundColor: "#2563eb",
  color: "white",
};

export const infoToastStyle: React.CSSProperties = {
  backgroundColor: "#0891b2",
  color: "white",
};

export const ORDER_STATUS = [
  { value: "PENDING",   label: "En attente", color: "amber" },
  { value: "CONFIRMED",  label: "Confirmée",  color: "blue" },
  { value: "SHIPPED",    label: "Expédiée",   color: "violet" },
  { value: "DELIVERED",  label: "Livrée",     color: "green" },
  { value: "CANCELLED",  label: "Annulée",    color: "red" },
] as const;

export const NEXT_ORDER_STATUS: Record<string, string | null> = {
  PENDING: "CONFIRMED",
  CONFIRMED: "SHIPPED",
  SHIPPED: "DELIVERED",
  DELIVERED: null,
  CANCELLED: null,
};

export const PAYMENT_LABELS: Record<string, string> = {
  wave: "Wave",
  orange_money: "Orange Money",
  card: "Carte",
  stripe: "Carte",
  paypal: "PayPal",
  whatsapp: "WhatsApp",
  livraison: "Paiement à la livraison",
};

export const PAYMENT_COLORS: Record<string, string> = {
  wave: "#1a6fe8",
  orange_money: "#ff6600",
  stripe: "#6772e5",
  paypal: "#003087",
};

export const PRODUCT_CATEGORIES = [
  "Soin",
  "Hydratant",
  "Masque",
  "Nettoyant",
  "Sérum",
  "Parfum",
  "Accessoire",
  "Autre",
] as const;

export const PROMO_TYPES = [
  { value: "percent", label: "Pourcentage" },
  { value: "fixed", label: "Montant fixe" },
] as const;

export const SHIPMENT_STATUS = [
  { value: "prepared",    label: "Préparé",    color: "amber" },
  { value: "assigned",    label: "Assigné",    color: "blue" },
  { value: "picked_up",   label: "Récupéré",   color: "violet" },
  { value: "in_transit", label: "En route",    color: "cyan" },
  { value: "delivered",  label: "Livré",       color: "green" },
  { value: "failed",      label: "Échec",       color: "red" },
  { value: "returned",    label: "Retourné",    color: "gray" },
] as const;

export const NEXT_SHIPMENT_STATUS: Record<string, string[]> = {
  prepared: ["assigned", "picked_up"],
  assigned: ["picked_up", "failed"],
  picked_up: ["in_transit", "failed"],
  in_transit: ["delivered", "failed"],
  failed: ["assigned", "returned"],
};

export const SHIPMENT_TO_ORDER_STATUS: Record<string, string> = {
  picked_up: "CONFIRMED",
  in_transit: "SHIPPED",
  delivered: "DELIVERED",
  failed: "CONFIRMED",
  returned: "CONFIRMED",
};