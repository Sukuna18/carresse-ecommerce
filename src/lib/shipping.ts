/**
 * Transport au poids (import), facturé au kilo et payé à la commande.
 * Calcul pur, partagé par le serveur (source de vérité) et l'affichage.
 */
export type ShippingMode = "express" | "fret";
export const SHIPPING_MODES: ShippingMode[] = ["express", "fret"];

export const SHIPPING_LABELS: Record<string, string> = {
  express: "Express",
  fret: "Fret",
  // Anciennes commandes (avant le transport au kilo).
  standard: "Standard",
};

export type ShippingRates = {
  expressPerKg: number;
  fretPerKg: number;
  expressDelay: string;
  fretDelay: string;
  defaultWeightKg: number;
};

export const DEFAULT_RATES: ShippingRates = {
  expressPerKg: 11000,
  fretPerKg: 8000,
  expressDelay: "7 à 15 jours",
  fretDelay: "1 à 3 mois",
  defaultWeightKg: 1,
};

export function ratePerKg(rates: ShippingRates, mode: string) {
  return mode === "fret" ? rates.fretPerKg : rates.expressPerKg;
}

export function shippingDelay(rates: ShippingRates, mode: string) {
  return mode === "fret" ? rates.fretDelay : rates.expressDelay;
}

/** Poids total (kg, au gramme près) ; un produit sans poids compte pour le poids par défaut. */
export function totalWeightKg(items: { weight: number | string | null | undefined; quantity: number }[], defaultWeightKg: number) {
  const grams = items.reduce((sum, it) => {
    const w = Number(it.weight);
    return sum + Math.round((w > 0 ? w : defaultWeightKg) * 1000) * it.quantity;
  }, 0);
  return grams / 1000;
}

/** Frais de transport en FCFA (arrondis au franc). */
export function shippingFee(weightKg: number, perKg: number) {
  return Math.round(weightKg * perKg);
}

/** « 350 g » ou « 1,25 kg ». */
export function formatWeight(kg: number | string | null | undefined) {
  const n = Number(kg);
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n < 1) return `${Math.round(n * 1000)} g`;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n)} kg`;
}
