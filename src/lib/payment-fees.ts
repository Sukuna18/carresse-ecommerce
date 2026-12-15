/**
 * Frais du moyen de paiement (repris de nadirbeauty) : seul PayPal en a, réglés dans
 * Admin → Réglages (pourcentage + montant fixe en FCFA, 0 par défaut). Ajoutés au total
 * par le serveur ; le client les voit avant de payer.
 */
import { fromXof, roundAmount, type Currency } from "@/lib/currency";

export type PaymentFeeSettings = { paypalFeePercent: number; paypalFeeFixed: number };

/**
 * Frais pour payer `base` avec ce moyen, dans la devise de la commande (arrondis à l'unité
 * supérieure en FCFA, au centime supérieur en euros / dirhams ; montant fixe saisi en FCFA, converti).
 */
export function paymentFeeFor(settings: PaymentFeeSettings, method: string, base: number, currency: Currency = "XOF", madRate = 0) {
  if (method !== "paypal" || base <= 0) return 0;
  const percent = Math.max(0, Number(settings.paypalFeePercent) || 0);
  const fixedXof = Math.max(0, Math.round(Number(settings.paypalFeeFixed) || 0));
  if (!percent && !fixedXof) return 0;
  const unit = currency === "XOF" ? 1 : 100;
  const fixed = currency === "XOF" ? fixedXof : fromXof(fixedXof, currency, madRate);
  return roundAmount(Math.ceil(((base * percent) / 100) * unit - 1e-9) / unit + fixed, currency);
}
