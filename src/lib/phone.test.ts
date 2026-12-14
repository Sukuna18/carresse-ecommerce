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

  it("Sénégal, France, Maroc et États-Unis, avec ou sans le 0 du début, ou avec le +indicatif", () => {
    expect(normalizePhoneNumber("78 660 44 67")).toBe("+221786604467");
    expect(normalizePhoneNumber("06 12 34 56 78", "FR")).toBe("+33612345678");
    expect(normalizePhoneNumber("+330612345678")).toBe("+33612345678"); // 0 tapé après avoir choisi la France
    expect(normalizePhoneNumber("06 61 23 45 67", "MA")).toBe("+212661234567");
    expect(normalizePhoneNumber("+2120661234567")).toBe("+212661234567");
    expect(normalizePhoneNumber("+212 6 61 23 45 67")).toBe("+212661234567");
    expect(normalizePhoneNumber("(202) 555-0123", "US")).toBe("+12025550123");
    expect(normalizePhoneNumber("+1 415 555 2671")).toBe("+14155552671");
    expect(normalizePhoneNumber("06 61 23", "MA")).toBeNull();
    expect(normalizePhoneNumber("123 456 7890", "US")).toBeNull();
    expect(normalizePhoneNumber("555 0123", "US")).toBeNull();
    expect(formatAsYouType("661234567", "MA")).toBe("6 61 23 45 67");
    expect(formatAsYouType("2025550123", "US")).toBe("202 555 0123");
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
