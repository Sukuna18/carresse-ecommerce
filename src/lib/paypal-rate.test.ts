import { describe, expect, it } from "vitest";
import { xofToEur } from "./paypal-rate";
import { captureMatches } from "./paypal";
import { enabledMethods } from "./payments";

describe("PayPal : montant en euros", () => {
  it("parité fixe, arrondi au centime supérieur (la boutique ne reçoit jamais moins)", () => {
    expect(xofToEur(655.957)).toBe("1.00");
    expect(xofToEur(110000)).toBe("167.70");
    expect(xofToEur(1)).toBe("0.01");
  });

  it("le paiement doit correspondre à la commande : référence, euros, montant", () => {
    const order = { reference: "CMD-ABC123", total: 110000 };
    expect(captureMatches({ reference: "CMD-ABC123", currency: "EUR", value: "167.70" }, order)).toBe(true);
    expect(captureMatches({ reference: "CMD-ABC123", currency: "EUR", value: "167.69" }, order)).toBe(false);
    expect(captureMatches({ reference: "CMD-AUTRE", currency: "EUR", value: "167.70" }, order)).toBe(false);
    expect(captureMatches({ reference: "CMD-ABC123", currency: "USD", value: "500.00" }, order)).toBe(false);
  });

  it("PayPal proposé seulement s'il est configuré", () => {
    const settings = { waveUrl: "https://pay.wave.com/m/X", orangeMoneyUrl: null, orangeMoneyNumber: null };
    expect(enabledMethods(settings, false)).toEqual(["wave"]);
    expect(enabledMethods(settings, false, true)).toEqual(["wave", "paypal"]);
  });
});
