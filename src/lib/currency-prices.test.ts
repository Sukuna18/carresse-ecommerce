import { describe, expect, it } from "vitest";
import { formatAmount, fromXof, productPriceIn, roundAmount, toXof, xofRateFor } from "./currency";

describe("prix par devise (Caresse)", () => {
  const madRate = 60.7;
  it("prix saisis en DH et en € utilisés tels quels", () => {
    const p = { price: 170000, priceMad: 2500, priceEur: 259.9 };
    expect(productPriceIn(p, "XOF", madRate)).toEqual({ price: 170000, compareAt: null });
    expect(productPriceIn(p, "MAD", madRate).price).toBe(2500);
    expect(productPriceIn(p, "EUR", madRate).price).toBe(259.9);
  });
  it("prix vide : converti depuis le FCFA, arrondi à l'unité ; prix barré à la même remise", () => {
    const p = { price: 170000, compareAt: 200000, priceMad: null, priceEur: "" };
    expect(productPriceIn(p, "MAD", madRate)).toEqual({ price: 2801, compareAt: 3295 });
    expect(productPriceIn(p, "EUR", madRate).price).toBe(259);
  });
  it("prix barré saisi en DH / € utilisé tel quel, sinon même remise ; jamais sous le prix", () => {
    const p = { price: 170000, compareAt: 200000, priceMad: 2500, compareAtMad: 3000, priceEur: 259.9, compareAtEur: null };
    expect(productPriceIn(p, "MAD", madRate)).toEqual({ price: 2500, compareAt: 3000 });
    expect(productPriceIn(p, "EUR", madRate)).toEqual({ price: 259.9, compareAt: 306 });
    // Promo seulement en dirhams.
    expect(productPriceIn({ price: 170000, priceMad: 2500, compareAtMad: 2900 }, "MAD", madRate).compareAt).toBe(2900);
    expect(productPriceIn({ price: 170000, priceMad: 2500, compareAtMad: 2000 }, "MAD", madRate).compareAt).toBeNull();
  });
  it("conversions et arrondis", () => {
    expect(xofRateFor("EUR", madRate)).toBe(655.957);
    expect(xofRateFor("MAD", madRate)).toBe(60.7);
    expect(fromXof(2000, "MAD", madRate)).toBe(32.95);
    expect(roundAmount(12.345, "EUR")).toBe(12.35);
    expect(toXof(2500, 60.7)).toBe(151750);
    expect(toXof(100, null)).toBe(100);
  });
  it("affichage", () => {
    expect(formatAmount(170000, "XOF")).toBe("170\u202f000 FCFA");
    expect(formatAmount(2500, "MAD")).toBe("2 500 DH");
    expect(formatAmount(259.9, "EUR")).toBe("259,90 €");
  });
});

describe("paiement selon la devise", async () => {
  const { methodsForCurrency } = await import("./payments");
  const { paymentFeeFor } = await import("./payment-fees");
  const { paypalEurFor } = await import("./paypal-rate");
  const { evaluatePromo } = await import("./storefront/promo");
  it("en DH : PayPal et paiement à la livraison ; en € : PayPal seulement", () => {
    expect(methodsForCurrency(["wave", "orange_money", "paypal", "cash"], "MAD")).toEqual(["paypal", "cash"]);
    expect(methodsForCurrency(["wave", "orange_money", "paypal", "cash"], "EUR")).toEqual(["paypal"]);
    expect(methodsForCurrency(["wave", "paypal"], "XOF")).toEqual(["wave", "paypal"]);
  });
  it("montant PayPal en euros selon la devise de la commande", () => {
    expect(paypalEurFor(259.9, "EUR", 655.957)).toBe("259.90");
    expect(paypalEurFor(2500, "MAD", 60.7)).toBe(paypalEurFor(2500 * 60.7, "XOF", 1));
  });
  it("frais PayPal : partie fixe (FCFA) convertie, pourcentage au centime", () => {
    expect(paymentFeeFor({ paypalFeePercent: 5, paypalFeeFixed: 607 }, "paypal", 1000, "MAD", 60.7)).toBe(60);
  });
  it("code promo : minimum et remise fixe (FCFA) convertis dans la devise", () => {
    const promo = { id: 1, code: "X", type: "fixed", value: 6070, minOrder: 60_700, active: true, expiresAt: null, maxUses: null, usedCount: 0 } as never;
    expect(evaluatePromo(promo, 999, "MAD", 60.7)).toMatchObject({ ok: false });
    expect(evaluatePromo(promo, 1000, "MAD", 60.7)).toEqual({ ok: true, discount: 100 });
  });
});
