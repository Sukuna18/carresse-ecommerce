import { BRAND } from "@/config/brand";
/** Identité de la boutique (site, factures, e-mails, étiquettes). */
export const SHOP_NAME = BRAND.name;
export const SHOP_CITY = BRAND.city;

/** WhatsApp de la boutique (contact client). Modifiable par NEXT_PUBLIC_SHOP_WHATSAPP. */
export const SHOP_WHATSAPP = process.env.NEXT_PUBLIC_SHOP_WHATSAPP?.trim() || BRAND.whatsapp;

/** Lien wa.me vers la boutique, avec un message pré-rempli facultatif. */
export function shopWhatsappUrl(message?: string) {
  let digits = SHOP_WHATSAPP.replace(/\D/g, "");
  if (digits.length === 9) digits = `${BRAND.phoneCountryCode}${digits}`;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
