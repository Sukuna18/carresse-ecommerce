/**
 * Livraison : trois façons de faire, choisies dans Admin → Réglages.
 *
 *  - "zones"    : prix fixe par zone (Dakar, banlieue, régions…), payé avec la commande.
 *  - "whatsapp" : le client choisit une option (zone, Express/Fret…), le prix se
 *                 convient ensuite sur WhatsApp ; le site n'encaisse que les produits.
 *  - "per_kg"   : import, transport au kilo (Express / Fret) payé avec la commande.
 *                 Nécessite le module importLogistics (src/config/brand.ts).
 *
 * Calcul pur, partagé par le serveur (source de vérité) et l'affichage.
 */
import { shippingFee, type ShippingRates } from "@/lib/shipping";

export type DeliveryMode = "zones" | "whatsapp" | "per_kg";
export const DELIVERY_MODES: DeliveryMode[] = ["zones", "whatsapp", "per_kg"];

export type DeliveryZone = { id: string; name: string; price: number; delay: string };

export const DEFAULT_ZONES: DeliveryZone[] = [
  { id: "dakar", name: "Dakar", price: 2000, delay: "24 à 48 h" },
  { id: "banlieue", name: "Banlieue", price: 3000, delay: "24 à 72 h" },
  { id: "regions", name: "Régions", price: 5000, delay: "2 à 5 jours" },
];

export type DeliverySettings = ShippingRates & { deliveryMode: DeliveryMode; deliveryZones: DeliveryZone[] };

/** Option affichée au checkout. price = null : pas de prix (WhatsApp) ou prix au poids. */
export type DeliveryOption = { id: string; name: string; delay: string; price: number | null; perKg?: number };

export function deliveryOptions(settings: DeliverySettings): DeliveryOption[] {
  if (settings.deliveryMode === "per_kg") {
    return [
      { id: "express", name: "Express", delay: settings.expressDelay, price: null, perKg: settings.expressPerKg },
      { id: "fret", name: "Fret", delay: settings.fretDelay, price: null, perKg: settings.fretPerKg },
    ];
  }
  return settings.deliveryZones.map((z) => ({
    id: z.id,
    name: z.name,
    delay: z.delay,
    price: settings.deliveryMode === "zones" ? z.price : null,
  }));
}

/** Les frais de livraison sont-ils encaissés par le site ? */
export const deliveryChargedOnline = (mode: DeliveryMode) => mode !== "whatsapp";

export type DeliveryQuote = {
  /** Enregistré sur la commande (nom de la zone ou « express » / « fret »). */
  livraison: string;
  fee: number;
  /** Prix du kilo appliqué (mode au kilo), sinon null. */
  rate: number | null;
};

/** Frais d'une option pour un colis ; null si l'option n'existe pas. */
export function quoteDelivery(settings: DeliverySettings, optionId: string, weightKg: number): DeliveryQuote | null {
  const option = deliveryOptions(settings).find((o) => o.id === optionId);
  if (!option) return null;
  if (settings.deliveryMode === "per_kg") {
    const rate = option.perKg ?? 0;
    return { livraison: option.id, fee: shippingFee(weightKg, rate), rate };
  }
  return { livraison: option.name, fee: option.price ?? 0, rate: null };
}

/** Nettoie la liste de zones saisie dans l'admin (identifiants uniques et stables). */
export function normalizeZones(zones: { id?: string; name: string; price: number; delay?: string }[]): DeliveryZone[] {
  const used = new Set<string>();
  return zones
    .filter((z) => z.name.trim())
    .map((z) => {
      const base =
        (z.id || z.name)
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 40) || "zone";
      let id = base;
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
      used.add(id);
      return { id, name: z.name.trim().slice(0, 60), price: Math.max(0, Math.round(z.price)), delay: (z.delay ?? "").trim().slice(0, 60) };
    });
}
