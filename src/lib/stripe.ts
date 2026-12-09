/**
 * Paiement par carte via Stripe Checkout (page de paiement hébergée par Stripe :
 * aucune donnée de carte ne passe par notre serveur). Le paiement est confirmé
 * par le webhook Stripe, jamais par le navigateur.
 *
 * Variables : STRIPE_SECRET_KEY (clé restreinte rk_test_… / rk_live_…, ou sk_…), STRIPE_WEBHOOK_SECRET (whsec_…),
 *             STRIPE_CURRENCY = xof (défaut) | eur | usd — selon ce que le compte Stripe accepte.
 */
import Stripe from "stripe";
import { XOF_PER_EUR } from "@/lib/currency";

const SECRET = process.env.STRIPE_SECRET_KEY ?? "";
// Clé secrète (sk_…) ou clé restreinte (rk_…, conseillée : seulement les droits utiles).
export const stripeConfigured = /^(sk|rk)_(test|live)_/.test(SECRET);
export const stripe = stripeConfigured ? new Stripe(SECRET) : null;

export const STRIPE_CURRENCY = (process.env.STRIPE_CURRENCY ?? "xof").toLowerCase();

/**
 * Montant Stripe (plus petite unité) d'un total en FCFA.
 * Le franc CFA n'a pas de centimes pour Stripe ; l'euro et le dollar en ont.
 */
export function stripeAmount(totalXof: number, usdRate: number) {
  if (STRIPE_CURRENCY === "eur") return Math.round((totalXof / XOF_PER_EUR) * 100);
  if (STRIPE_CURRENCY === "usd") return Math.round((totalXof / usdRate) * 100);
  return Math.round(totalXof);
}
