import { describe, expect, it } from "vitest";
import type { PromoCode } from "@prisma/client";
import { evaluatePromo } from "./promo";

function promo(data: Partial<Record<keyof PromoCode, unknown>> = {}) {
  return { id: 1, code: "TEST", type: "percent", value: 10, minOrder: null, maxUses: null, usedCount: 0, expiresAt: null, active: true, createdAt: new Date(), ...data } as unknown as PromoCode;
}

describe("codes promo", () => {
  it("pourcentage arrondi au franc", () => {
    expect(evaluatePromo(promo({ value: 10 }), 13500)).toEqual({ ok: true, discount: 1350 });
  });
  it("montant fixe, jamais plus que le sous-total", () => {
    expect(evaluatePromo(promo({ type: "fixed", value: 20000 }), 8000)).toEqual({ ok: true, discount: 8000 });
  });
  it("refuse un code inactif, expiré, épuisé ou sous le minimum", () => {
    expect(evaluatePromo(null, 10000).ok).toBe(false);
    expect(evaluatePromo(promo({ active: false }), 10000).ok).toBe(false);
    expect(evaluatePromo(promo({ expiresAt: new Date(Date.now() - 1000) }), 10000).ok).toBe(false);
    expect(evaluatePromo(promo({ maxUses: 5, usedCount: 5 }), 10000).ok).toBe(false);
    expect(evaluatePromo(promo({ minOrder: 20000 }), 10000).ok).toBe(false);
  });
});
