import { describe, expect, it } from "vitest";
import { currencyForCountry, currencyForTimezone, formatIn, XOF_PER_EUR } from "./currency";

describe("devise selon le pays", () => {
  it("FCFA pour la zone franc CFA et quand le pays est inconnu", () => {
    expect(currencyForCountry("SN")).toBe("XOF");
    expect(currencyForCountry("ci")).toBe("XOF");
    expect(currencyForCountry(null)).toBe("XOF");
  });

  it("dirham au Maroc, euro ailleurs", () => {
    expect(currencyForCountry("MA")).toBe("MAD");
    expect(currencyForCountry("FR")).toBe("EUR");
    expect(currencyForCountry("US")).toBe("EUR");
    expect(currencyForCountry("CN")).toBe("EUR");
  });
});

describe("devise selon le fuseau horaire du téléphone", () => {
  it("FCFA au Sénégal même si l'IP (Relais privé, VPN) dit Europe", () => {
    expect(currencyForTimezone("Africa/Dakar")).toBe("XOF");
    expect(currencyForTimezone("Africa/Abidjan")).toBe("XOF");
  });
  it("dirham au Maroc ; ailleurs, on ne tranche pas", () => {
    expect(currencyForTimezone("Africa/Casablanca")).toBe("MAD");
    expect(currencyForTimezone("Europe/Paris")).toBeNull();
    expect(currencyForTimezone(undefined)).toBeNull();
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
  it("dirham au taux réglé", () => {
    expect(n(formatIn(6070, "MAD", 60.7))).toBe("100,00 DH");
  });
});
