import { describe, expect, it } from "vitest";
import { matchesOrderNumber, orderFileId, orderLabel } from "./order-label";
import { unpaidOrderMessage } from "./customers";
import { alertWhatsAppText } from "./delivery-alerts";

describe("numéro de commande lisible", () => {
  it("« #27 », la référence en secours", () => {
    expect(orderLabel({ number: 27, reference: "CMD-ABC" })).toBe("#27");
    expect(orderLabel({ number: null, reference: "CMD-ABC" })).toBe("CMD-ABC");
    expect(orderLabel({ reference: "CMD-ABC" })).toBe("CMD-ABC");
    expect(orderFileId({ number: 27, reference: "CMD-ABC" })).toBe("27");
  });

  it("« 27 » et « #27 » retrouvent la commande n° 27, pas la 270", () => {
    expect(matchesOrderNumber({ number: 27 }, "27")).toBe(true);
    expect(matchesOrderNumber({ number: 27 }, " #27 ")).toBe(true);
    expect(matchesOrderNumber({ number: 270 }, "27")).toBe(false);
    expect(matchesOrderNumber({ number: 27 }, "awa")).toBe(false);
  });

  it("messages WhatsApp avec le numéro", () => {
    const label = orderLabel({ number: 27, reference: "CMD-ABC" });
    expect(alertWhatsAppText("delay", label, "Awa")).toContain("commande #27");
    expect(unpaidOrderMessage({ prenom: "Awa", reference: label, total: "8 000 FCFA", link: "https://x" })).toContain("commande #27");
  });
});
