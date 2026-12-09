import { describe, expect, it } from "vitest";
import { paymentFeeFor } from "./payment-fees";

describe("frais de paiement PayPal", () => {
  it("sans frais par défaut, et seulement pour PayPal", () => {
    expect(paymentFeeFor({ paypalFeePercent: 0, paypalFeeFixed: 0 }, "paypal", 100000)).toBe(0);
    expect(paymentFeeFor({ paypalFeePercent: 4, paypalFeeFixed: 300 }, "wave", 100000)).toBe(0);
  });
  it("pourcentage + fixe, arrondi à l'unité supérieure", () => {
    expect(paymentFeeFor({ paypalFeePercent: 4, paypalFeeFixed: 0 }, "paypal", 110000)).toBe(4400);
    expect(paymentFeeFor({ paypalFeePercent: 3.4, paypalFeeFixed: 300 }, "paypal", 1001)).toBe(35 + 300);
  });
});
