/**
 * Devises de Caresse : FCFA, euro et dirham. Chaque produit a son prix en FCFA et, s'il est saisi,
 * son prix en dirhams et en euros (sinon calculé depuis le FCFA, arrondi à l'unité). Une commande
 * est passée, enregistrée et payée dans la devise du client (`Order.currency`) ; `Order.xofRate`
 * garde le taux du jour pour ramener les ventes en FCFA (tableau de bord, clients).
 */
export type Currency = "XOF" | "EUR" | "MAD";
export const CURRENCIES: Currency[] = ["XOF", "EUR", "MAD"];
export const CURRENCY_SHORT: Record<Currency, string> = { XOF: "FCFA", EUR: "€", MAD: "DH" };

export function isCurrency(value: unknown): value is Currency {
  return CURRENCIES.includes(value as Currency);
}

/** Parité fixe franc CFA / euro. */
export const XOF_PER_EUR = 655.957;

const CFA_ZONE = new Set(["SN", "CI", "ML", "BF", "NE", "TG", "BJ", "GW", "CM", "GA", "CG", "TD", "CF", "GQ"]);

/** Devise proposée d'après le pays (en-tête IP de Vercel). Inconnu → FCFA ; Maroc → dirham ; ailleurs → euro. */
export function currencyForCountry(country: string | null | undefined): Currency {
  const c = (country ?? "").toUpperCase();
  if (!c || CFA_ZONE.has(c)) return "XOF";
  if (c === "MA") return "MAD";
  return "EUR";
}

/** Fuseaux horaires des pays du franc CFA (Afrique de l'Ouest et centrale). */
const CFA_TIMEZONES = new Set([
  "Africa/Dakar", "Africa/Abidjan", "Africa/Bamako", "Africa/Ouagadougou", "Africa/Niamey", "Africa/Lome",
  "Africa/Porto-Novo", "Africa/Bissau", "Africa/Douala", "Africa/Libreville", "Africa/Brazzaville",
  "Africa/Ndjamena", "Africa/Bangui", "Africa/Malabo",
]);

/**
 * Devise d'après le fuseau horaire du téléphone, plus fiable que l'adresse IP : sur iPhone, le
 * « Relais privé iCloud » et les VPN font croire que le client est en Europe. null = on ne sait pas.
 */
export function currencyForTimezone(timezone: string | null | undefined): Currency | null {
  if (!timezone) return null;
  if (CFA_TIMEZONES.has(timezone)) return "XOF";
  if (timezone === "Africa/Casablanca" || timezone === "Africa/El_Aaiun") return "MAD";
  return null;
}

const fcfa = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const mad = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `madRate` : FCFA pour 1 dirham (réglages). */
export function formatIn(valueXof: number | string | null | undefined, currency: Currency, madRate: number) {
  const n = Number(valueXof ?? 0);
  const v = Number.isFinite(n) ? n : 0;
  if (currency === "EUR") return eur.format(v / XOF_PER_EUR);
  if (currency === "MAD" && madRate > 0) return `${mad.format(v / madRate)} DH`;
  return `${fcfa.format(Math.round(v))} FCFA`;
}

/** Taux pour ramener un montant de cette devise en FCFA (`madRate` : FCFA pour 1 dirham). */
export function xofRateFor(currency: Currency, madRate: number) {
  if (currency === "EUR") return XOF_PER_EUR;
  if (currency === "MAD") return madRate > 0 ? madRate : 1;
  return 1;
}

/** Arrondi d'un montant : FCFA à l'unité, euro et dirham au centime. */
export function roundAmount(value: number, currency: Currency) {
  if (!Number.isFinite(value)) return 0;
  return currency === "XOF" ? Math.round(value) : Math.round(value * 100) / 100;
}

/** Montant en FCFA (frais de zone, code promo fixe, frais PayPal…) converti dans la devise. */
export function fromXof(valueXof: number, currency: Currency, madRate: number) {
  return roundAmount(Number(valueXof) / xofRateFor(currency, madRate), currency);
}

/** Montant d'une devise ramené en FCFA (statistiques). */
export function toXof(value: unknown, rate: unknown) {
  return Math.round(Number(value ?? 0) * (Number(rate ?? 1) || 1));
}

export type PricedProduct = {
  price: number | string | { toString(): string };
  compareAt?: number | string | { toString(): string } | null;
  priceMad?: number | string | { toString(): string } | null;
  priceEur?: number | string | { toString(): string } | null;
  compareAtMad?: number | string | { toString(): string } | null;
  compareAtEur?: number | string | { toString(): string } | null;
};

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

/**
 * Prix d'un produit dans une devise : celui saisi par la boutique, sinon converti depuis le FCFA
 * et arrondi à l'unité (2 800 DH plutôt que 2 800,66 DH). Le prix barré garde la même remise.
 */
export function productPriceIn(product: PricedProduct, currency: Currency, madRate: number) {
  const xof = num(product.price) ?? 0;
  const compareXof = num(product.compareAt);
  if (currency === "XOF") return { price: Math.round(xof), compareAt: compareXof != null ? Math.round(compareXof) : null };
  const own = num(currency === "MAD" ? product.priceMad : product.priceEur);
  const price = own != null && own > 0 ? roundAmount(own, currency) : Math.round(xof / xofRateFor(currency, madRate));
  // Prix barré saisi dans la devise, sinon même remise que le prix barré en FCFA.
  const ownCompare = num(currency === "MAD" ? product.compareAtMad : product.compareAtEur);
  const compareAt =
    ownCompare != null && ownCompare > 0
      ? roundAmount(ownCompare, currency)
      : compareXof != null && xof > 0
        ? Math.round((compareXof * price) / xof)
        : null;
  // Un prix barré n'a de sens qu'au-dessus du prix.
  return { price, compareAt: compareAt != null && compareAt > price ? compareAt : null };
}

const amountFormat = (decimals: boolean) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });

/** Montant déjà exprimé dans sa devise : « 170 000 FCFA », « 2 800 DH », « 259 € » (centimes si besoin). */
export function formatAmount(value: number | string | null | undefined, currency: Currency = "XOF") {
  const n = Number(value ?? 0);
  const v = Number.isFinite(n) ? n : 0;
  if (currency === "XOF") return `${fcfa.format(Math.round(v))} FCFA`;
  const text = amountFormat(Math.round(v * 100) % 100 !== 0).format(v);
  return currency === "EUR" ? `${text} €` : `${text} DH`;
}

/** Devise d'une commande (anciennes commandes : FCFA). */
export function orderCurrency(order: { currency?: string | null }): Currency {
  return isCurrency(order.currency) ? order.currency : "XOF";
}

/** Prix facultatif saisi dans l'admin (DH, €) : nombre positif à 2 décimales, sinon vide. */
export function optionalPrice(value: unknown) {
  const n = Number(value);
  return value == null || value === "" || !Number.isFinite(n) || n <= 0 ? null : Math.round(n * 100) / 100;
}
