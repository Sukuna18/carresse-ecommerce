import { describe, expect, it } from "vitest";
import { currencyForCountry, formatIn, XOF_PER_EUR } from "./currency";

describe("devise selon le pays", () => {
  it("FCFA pour la zone franc CFA et quand le pays est inconnu", () => {
    expect(currencyForCountry("SN")).toBe("XOF");
    expect(currencyForCountry("ci")).toBe("XOF");
    expect(currencyForCountry(null)).toBe("XOF");
  });

  it("euro en Europe, dollar ailleurs", () => {
    expect(currencyForCountry("FR")).toBe("EUR");
    expect(currencyForCountry("GB")).toBe("EUR");
    expect(currencyForCountry("US")).toBe("USD");
    expect(currencyForCountry("CN")).toBe("USD");
  });
});

describe("affichage des prix", () => {
  const n = (s: string) => s.replace(/[  ]/g, " ");
  it("FCFA sans décimales", () => {
    expect(n(formatIn(13500, "XOF", 600))).toBe("13 500 FCFA");
  });
  it("euro à parité fixe", () => {
    expect(n(formatIn(XOF_PER_EUR * 20, "EUR", 600))).toBe("20,00 €");
  });
  it("dollar au taux réglé", () => {
    expect(n(formatIn(6000, "USD", 600))).toContain("10,00");
  });
});
