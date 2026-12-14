import { describe, expect, it } from "vitest";
import { formatAsYouType, formatPhone, isValidPhone, normalizePhoneNumber, phoneCountries } from "./phone";

describe("numéros de téléphone", () => {
  it("valables selon le pays, enregistrés au format international ; un ancien numéro sénégalais se lit encore", () => {
    expect(normalizePhoneNumber("77 123 45 67")).toBe("+221771234567");
    expect(normalizePhoneNumber("+221 77 123 45 67")).toBe("+221771234567");
    expect(normalizePhoneNumber("+221 70 000 00 99")).toBe("+221700000099");
    expect(normalizePhoneNumber("0612345678", "FR")).toBe("+33612345678");
    expect(normalizePhoneNumber("00393331234567")).toBe("+393331234567");
    expect(normalizePhoneNumber("+225 07 07 12 34 56")).toBe("+2250707123456");
  });

  it("refuse un numéro qui ne peut pas exister dans ce pays", () => {
    expect(normalizePhoneNumber("57 123 45 67")).toBeNull();
    expect(normalizePhoneNumber("771234")).toBeNull();
    expect(normalizePhoneNumber("+33 1")).toBeNull();
    expect(isValidPhone("")).toBe(false);
  });

  it("met en forme pendant la saisie et à l'affichage ; le Sénégal en tête de liste", () => {
    expect(formatAsYouType("771234567", "SN")).toBe("77 123 45 67");
    expect(formatAsYouType("612345678", "FR")).toBe("6 12 34 56 78");
    expect(formatPhone("+221771234567")).toBe("+221 77 123 45 67");
    expect(phoneCountries().favorites[0]).toMatchObject({ code: "SN", dial: "+221" });
  });
});
