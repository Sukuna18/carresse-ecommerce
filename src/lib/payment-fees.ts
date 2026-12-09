/**
 * Frais du moyen de paiement (repris de nadirbeauty) : seul PayPal en a, réglés dans
 * Admin → Réglages (pourcentage + montant fixe en FCFA, 0 par défaut). Ajoutés au total
 * par le serveur ; le client les voit avant de payer.
 */
export type PaymentFeeSettings = { paypalFeePercent: number; paypalFeeFixed: number };

/** Frais (FCFA, arrondis à l'unité supérieure) pour payer `base` avec ce moyen. */
export function paymentFeeFor(settings: PaymentFeeSettings, method: string, base: number) {
  if (method !== "paypal" || base <= 0) return 0;
  const percent = Math.max(0, Number(settings.paypalFeePercent) || 0);
  const fixed = Math.max(0, Math.round(Number(settings.paypalFeeFixed) || 0));
  if (!percent && !fixed) return 0;
  return Math.ceil((base * percent) / 100) + fixed;
}
