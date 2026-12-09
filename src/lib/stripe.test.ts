import { describe, expect, it } from "vitest";
import { STRIPE_CURRENCY, stripeAmount, stripeConfigured } from "./stripe";

describe("montants Stripe", () => {
  it("le franc CFA n'a pas de centimes : le montant est le total en FCFA", () => {
    expect(STRIPE_CURRENCY).toBe("xof");
    expect(stripeAmount(16000, 600)).toBe(16000);
    expect(stripeAmount(16000.4, 600)).toBe(16000);
  });
  it("sans clé, le paiement par carte est désactivé", () => {
    expect(stripeConfigured).toBe(false);
  });
});
