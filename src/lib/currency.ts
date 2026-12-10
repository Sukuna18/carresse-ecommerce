/**
 * Affichage des prix dans la devise du visiteur. Les prix restent stockés et
 * payés en FCFA (Wave) : la conversion n'est qu'indicative.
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
