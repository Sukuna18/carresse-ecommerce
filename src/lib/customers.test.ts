import { describe, expect, it } from "vitest";
import { abandonedCartMessage, cleanTags, customerKey, emailKey, phoneKey, whatsappLink } from "./customers";

describe("fiche client", () => {
  it("même personne quel que soit le format du numéro", () => {
    expect(phoneKey("+221 77 123 45 67")).toBe("tel:771234567");
    expect(phoneKey("771234567")).toBe("tel:771234567");
    expect(phoneKey("00221771234567")).toBe("tel:771234567");
    expect(phoneKey("12")).toBeNull();
  });
  it("e-mail en minuscules, téléphone prioritaire", () => {
    expect(emailKey(" Awa@Test.LOCAL ")).toBe("mail:awa@test.local");
    expect(customerKey("771234567", "awa@test.local")).toBe("tel:771234567");
    expect(customerKey(null, "awa@test.local")).toBe("mail:awa@test.local");
  });
  it("étiquettes nettoyées, sans doublon", () => {
    expect(cleanTags(["VIP", " vip ", "  grossiste  revendeur ", "", 3])).toEqual(["VIP", "grossiste revendeur"]);
    expect(cleanTags("VIP")).toEqual([]);
  });
});

describe("relances WhatsApp", () => {
  it("numéro sénégalais complété avec l'indicatif", () => {
    expect(whatsappLink("77 123 45 67", "Bonjour")).toBe("https://wa.me/221771234567?text=Bonjour");
    expect(whatsappLink("12", "x")).toBeNull();
  });
  it("message de panier abandonné avec le lien", () => {
    const msg = abandonedCartMessage({ prenom: "Awa", items: [{ name: "Sac", quantity: 2 }], link: "https://x/l" });
    expect(msg).toContain("Bonjour Awa");
    expect(msg).toContain("Sac ×2");
    expect(msg).toContain("https://x/l");
    expect(msg).not.toMatch(/chine/i);
  });
});
