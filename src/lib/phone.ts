/**
 * Numéros de téléphone contrôlés pays par pays (libphonenumber de Google), comme nadirbeauty.
 * Enregistrés au format international (+221771234567). Partagé par les pages et le serveur.
 */
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";

export type { CountryCode };

export const DEFAULT_PHONE_COUNTRY: CountryCode = "SN";

/** En tête de la liste : le Sénégal, ses voisins et les pays de la diaspora. */
export const FAVORITE_PHONE_COUNTRIES: CountryCode[] = ["SN", "FR", "CI", "ML", "GM", "GN", "MR", "MA", "IT", "ES", "BE", "US", "CA", "GB", "DE"];

export function isPhoneCountry(value: unknown): value is CountryCode {
  return typeof value === "string" && (getCountries() as string[]).includes(value);
}

/** « +221 » */
export function callingCode(country: CountryCode) {
  return `+${getCountryCallingCode(country)}`;
}

/** Tous les pays avec leur indicatif et leur nom en français, les favoris d'abord. */
export function phoneCountries(locale = "fr") {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    names = null;
  }
  const all = getCountries().map((code) => ({ code, name: names?.of(code) ?? code, dial: callingCode(code) }));
  const favorites = FAVORITE_PHONE_COUNTRIES.map((code) => all.find((entry) => entry.code === code)!).filter(Boolean);
  const others = all.filter((entry) => !FAVORITE_PHONE_COUNTRIES.includes(entry.code)).sort((a, b) => a.name.localeCompare(b.name, locale));
  return { favorites, others };
}

/**
 * Lit un numéro tel que saisi ou enregistré : avec son +indicatif, ou sinon comme un numéro
 * de `country` (Sénégal par défaut : un ancien « 77 123 45 67 » est sénégalais).
 */
export function parsePhone(raw: string | null | undefined, country: CountryCode = DEFAULT_PHONE_COUNTRY) {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const cleaned = text.startsWith("00") ? `+${text.slice(2)}` : text;
  return parsePhoneNumberFromString(cleaned, cleaned.startsWith("+") ? undefined : country) ?? null;
}

/** Le numéro au format international s'il existe bien dans son pays, sinon null. */
export function normalizePhoneNumber(raw: string | null | undefined, country: CountryCode = DEFAULT_PHONE_COUNTRY) {
  const parsed = parsePhone(raw, country);
  return parsed && parsed.isValid() ? parsed.number : null;
}

/** Vrai si le numéro est valable pour son pays (vide = non valable). */
export function isValidPhone(raw: string | null | undefined) {
  return normalizePhoneNumber(raw) !== null;
}

/** « +221 77 123 45 67 » pour l'affichage (le texte tel quel s'il ne se lit pas). */
export function formatPhone(raw: string | null | undefined) {
  const parsed = parsePhone(raw);
  return parsed ? parsed.formatInternational() : (raw ?? "");
}

/** Met en forme la partie nationale pendant la saisie (« 77 123 45 67 »). */
export function formatAsYouType(national: string, country: CountryCode) {
  // Saisi comme un numéro international : un français « 6 12… » (sans 0) est groupé aussi.
  const code = callingCode(country);
  const formatted = new AsYouType().input(`${code}${national}`);
  return formatted.startsWith(code) ? formatted.slice(code.length).trim() : national;
}

/** « Numéro invalide pour : Sénégal ». */
export function invalidPhoneMessage(country: CountryCode, locale = "fr") {
  let name: string = country;
  try {
    name = new Intl.DisplayNames([locale], { type: "region" }).of(country) ?? country;
  } catch {
    // on garde le code
  }
  return `Numéro invalide pour : ${name}`;
}

export const INVALID_PHONE = "Numéro de téléphone invalide : vérifiez l'indicatif du pays et le numéro.";
