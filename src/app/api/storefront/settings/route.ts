import { NextRequest, NextResponse } from "next/server";
import { stripeConfigured } from "@/lib/stripe";
import { getShopSettings } from "@/lib/shop-settings";
import { currencyForCountry } from "@/lib/currency";
import { enabledMethods } from "@/lib/payments";
import { paypalConfigured } from "@/lib/paypal";

/**
 * Réglages publics de la vitrine : livraison (mode, zones, tarifs), moyens de
 * paiement proposés (liens marchands Wave / Orange Money : publics par nature),
 * devise proposée selon le pays (IP).
 */
export async function GET(req: NextRequest) {
  const settings = await getShopSettings();
  const country = req.headers.get("x-vercel-ip-country") ?? req.headers.get("cf-ipcountry");
  const cardPayments = stripeConfigured && Boolean(process.env.STRIPE_PUBLISHABLE_KEY);
  return NextResponse.json(
    {
      ...settings,
      country,
      currency: currencyForCountry(country),
      cardPayments,
      paymentMethods: enabledMethods(settings, cardPayments, paypalConfigured()),
      // Clé publique Stripe (formulaire de carte intégré) : lue à l'exécution, pas au build.
      stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
