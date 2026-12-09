import { describe, expect, it } from "vitest";
import { DEFAULT_RATES, formatWeight, ratePerKg, shippingDelay, shippingFee, totalWeightKg } from "./shipping";

const rates = { ...DEFAULT_RATES, expressPerKg: 10000, fretPerKg: 8000, expressDelay: "4 jours après le départ", fretDelay: "7 à 15 jours", defaultWeightKg: 1 };

describe("transport au kilo", () => {
  it("additionne les poids au gramme près, quantités comprises", () => {
    expect(totalWeightKg([{ weight: 0.35, quantity: 2 }, { weight: "1.2", quantity: 1 }], 1)).toBe(1.9);
  });

  it("compte le poids par défaut pour un produit sans poids", () => {
    expect(totalWeightKg([{ weight: null, quantity: 2 }, { weight: 0, quantity: 1 }], 0.5)).toBe(1.5);
  });

  it("calcule les frais selon le mode, arrondis au franc", () => {
    expect(shippingFee(0.7, ratePerKg(rates, "express"))).toBe(7000);
    expect(shippingFee(0.7, ratePerKg(rates, "fret"))).toBe(5600);
    expect(shippingFee(1.333, 8000)).toBe(10664);
  });

  it("renvoie le délai du mode", () => {
    expect(shippingDelay(rates, "express")).toBe("4 jours après le départ");
    expect(shippingDelay(rates, "fret")).toBe("7 à 15 jours");
  });

  it("affiche le poids en g sous 1 kg, en kg au-delà", () => {
    expect(formatWeight(0.35)).toBe("350 g");
    expect(formatWeight(1.25)).toBe("1,25 kg");
    expect(formatWeight(0)).toBe("—");
    expect(formatWeight(null)).toBe("—");
  });
});
