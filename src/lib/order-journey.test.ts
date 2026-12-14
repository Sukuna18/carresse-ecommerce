import { describe, expect, it } from "vitest";
import { JOURNEY_STEPS, journeyStep, orderNumberText, orderStatusLabel } from "./order-journey";

describe("suivi de commande (sans import)", () => {
  it("six étapes, de « Commande reçue » à « Livrée », chacune avec sa phrase", () => {
    expect(JOURNEY_STEPS.map((s) => s.label)).toEqual([
      "Commande reçue",
      "Commande confirmée",
      "En cours de préparation",
      "Prête à être expédiée",
      "En cours de livraison",
      "Livrée",
    ]);
    expect(JOURNEY_STEPS.every((s) => s.text.length > 0)).toBe(true);
    expect(JOURNEY_STEPS.map((s) => s.label).join(" ")).not.toMatch(/fournisseur|dakar|chine/i);
  });

  it("étape selon le statut : reçue, en préparation (confirmée ou payée), en livraison, livrée", () => {
    expect(journeyStep({ status: "PENDING" })).toBe(0);
    expect(journeyStep({ status: "PENDING", paymentStatus: "paid" })).toBe(2);
    expect(journeyStep({ status: "CONFIRMED" })).toBe(2);
    expect(journeyStep({ status: "SHIPPED" })).toBe(4);
    expect(journeyStep({ status: "DELIVERED" })).toBe(5);
    expect(orderStatusLabel({ status: "SHIPPED" })).toBe("En cours de livraison");
    expect(orderStatusLabel({ status: "CANCELLED" })).toBe("Annulée");
  });

  it("numéro sur quatre chiffres : n°0007", () => {
    expect(orderNumberText({ reference: "CMD-X", number: 7 })).toBe("n°0007");
    expect(orderNumberText({ reference: "CMD-X", number: null })).toBe("CMD-X");
  });
});
