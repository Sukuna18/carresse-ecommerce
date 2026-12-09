/**
 * Affichage des prix dans la devise du visiteur. Les prix restent stockés et
 * payés en FCFA (Wave) : la conversion n'est qu'indicative.
 */
export type Currency = "XOF" | "EUR" | "USD";
export const CURRENCIES: Currency[] = ["XOF", "EUR", "USD"];
export const CURRENCY_SHORT: Record<Currency, string> = { XOF: "FCFA", EUR: "€", USD: "$" };

/** Parité fixe franc CFA / euro. */
export const XOF_PER_EUR = 655.957;

const CFA_ZONE = new Set(["SN", "CI", "ML", "BF", "NE", "TG", "BJ", "GW", "CM", "GA", "CG", "TD", "CF", "GQ"]);
const EUROPE = new Set([
  "FR", "BE", "DE", "IT", "ES", "PT", "NL", "LU", "IE", "AT", "FI", "GR", "SK", "SI", "EE", "LV", "LT", "MT", "CY", "HR",
  "MC", "AD", "SM", "VA", "ME", "XK", "CH", "GB", "NO", "SE", "DK", "PL", "CZ", "HU", "RO", "BG", "IS", "LI", "AL", "RS",
  "BA", "MK", "MD", "UA",
]);

/** Devise proposée d'après le pays (en-tête IP de Vercel). Inconnu → FCFA. */
export function currencyForCountry(country: string | null | undefined): Currency {
  const c = (country ?? "").toUpperCase();
  if (!c || CFA_ZONE.has(c)) return "XOF";
  if (EUROPE.has(c)) return "EUR";
  return "USD";
}

const fcfa = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const usd = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" });

export function formatIn(valueXof: number | string | null | undefined, currency: Currency, usdRate: number) {
  const n = Number(valueXof ?? 0);
  const v = Number.isFinite(n) ? n : 0;
  if (currency === "EUR") return eur.format(v / XOF_PER_EUR);
  if (currency === "USD" && usdRate > 0) return usd.format(v / usdRate);
  return `${fcfa.format(Math.round(v))} FCFA`;
}
