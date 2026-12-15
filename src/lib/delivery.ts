/**
 * Livraison : trois façons de faire, choisies dans Admin → Réglages.
 *
 *  - "zones"    : prix fixe par zone (Dakar, banlieue, régions…), payé avec la commande.
 *  - "whatsapp" : le client choisit une option (zone, Express/Fret…), le prix se
 *                 convient ensuite sur WhatsApp ; le site n'encaisse que les produits.
 *  - "per_kg"   : import, transport au kilo (Express / Fret) payé avec la commande.
 *                 Nécessite le module importLogistics (src/config/brand.ts).
 *  - "courier"  : propre à Caresse. La boutique ne gère plus le prix de la livraison : le client
 *                 envoie son livreur récupérer la commande, ou la boutique lui en envoie un et le
 *                 prix se convient directement avec ce livreur ; à l'international, envoi par GP
 *                 (prix vu avec le GP). Aucun prix affiché, rien d'encaissé.
 *
 * Calcul pur, partagé par le serveur (source de vérité) et l'affichage.
 */
import { shippingFee, type ShippingRates } from "@/lib/shipping";

export type DeliveryMode = "zones" | "whatsapp" | "per_kg" | "courier";
export const DELIVERY_MODES: DeliveryMode[] = ["zones", "whatsapp", "per_kg", "courier"];

/** Mode « courier » : les deux choix proposés au client (noms enregistrés sur la commande). */
export const COURIER_OWN = { id: "mon-livreur", name: "J'envoie mon livreur", delay: "Votre livreur récupère la commande auprès de la boutique" };
export const COURIER_SHOP = { id: "livreur-boutique", name: "La boutique m'envoie un livreur", delay: "Prix de la livraison à voir directement avec le livreur" };
/** International : la boutique confie le colis à un GP (voyageur qui transporte les colis). */
export const COURIER_GP = { id: "gp", name: "Envoi par GP (international)", delay: "Hors Sénégal : prix du transport à voir directement avec le GP" };

/** GP : « J'ai déjà mon GP » (le client donne son numéro) ou « Trouvez-moi un GP » (la boutique s'en charge). */
export const GP_MODES = ["own", "shop"] as const;
export type GpMode = (typeof GP_MODES)[number];
export const GP_MODE_LABELS: Record<GpMode, string> = { own: "J'ai déjà mon GP", shop: "Trouvez-moi un GP" };

/** Choix de livreur d'une commande (d'après le nom enregistré), null pour les autres modes. */
export function courierChoice(livraison: string | null | undefined): "own" | "shop" | "gp" | null {
  if (livraison === COURIER_OWN.name || livraison === COURIER_OWN.id) return "own";
  if (livraison === COURIER_SHOP.name || livraison === COURIER_SHOP.id) return "shop";
  if (livraison === COURIER_GP.name || livraison === COURIER_GP.id) return "gp";
  return null;
}

/** Faut-il une adresse de livraison ? Non quand le client envoie son propre livreur. */
export const deliveryNeedsAddress = (mode: DeliveryMode, optionId: string) => !(mode === "courier" && optionId === COURIER_OWN.id);

/** Phrase qui explique la livraison quand le site ne l'encaisse pas (e-mail de confirmation, suivi). */
export function deliveryOffSiteNote(livraison: string | null | undefined) {
  const choice = courierChoice(livraison);
  if (choice === "own") return "Votre livreur récupère la commande auprès de la boutique : nous vous écrivons sur WhatsApp et par e-mail pour convenir du moment.";
  if (choice === "shop") return "La boutique vous envoie un livreur. Le prix de la livraison se règle directement avec lui, il n'est pas payé sur le site.";
  if (choice === "gp") return "Votre colis part par GP : nous vous écrivons sur WhatsApp et par e-mail pour organiser l'envoi. Le prix du transport se règle directement avec le GP, il n'est pas payé sur le site.";
  return "Les frais de livraison se règlent à part, sur WhatsApp avec la boutique.";
}

/** Ce que le client lit à la place d'un prix de livraison (récapitulatifs, e-mails, facture). */
export function deliveryPriceNote(livraison: string | null | undefined) {
  const choice = courierChoice(livraison);
  if (choice === "own") return "Par votre livreur";
  if (choice === "shop") return "À régler au livreur";
  if (choice === "gp") return "À régler au GP";
  return "Sur WhatsApp";
}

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
  if (settings.deliveryMode === "courier") {
    return [COURIER_SHOP, COURIER_OWN, COURIER_GP].map((o) => ({ ...o, price: null }));
  }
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
export const deliveryChargedOnline = (mode: DeliveryMode) => mode === "zones" || mode === "per_kg";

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
