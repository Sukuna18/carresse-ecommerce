import { describe, expect, it } from "vitest";
import { addDays, delayMaxDays, TRACKING_STEPS, trackingLabel, trackingStep } from "./import-lots";

describe("étapes du suivi d'import", () => {
  it("suit la commande puis son lot", () => {
    expect(trackingStep({ status: "PENDING" })).toBe(0);
    expect(trackingStep({ status: "PENDING", paymentStatus: "paid" })).toBe(1);
    expect(trackingStep({ status: "CONFIRMED", lot: { status: "ordered" } })).toBe(2);
    expect(trackingStep({ status: "CONFIRMED", lot: { status: "in_transit" } })).toBe(3);
    expect(trackingStep({ status: "CONFIRMED", lot: { status: "arrived" } })).toBe(4);
    expect(trackingStep({ status: "SHIPPED", lot: { status: "arrived" } })).toBe(5);
    expect(trackingStep({ status: "DELIVERED" })).toBe(6);
    expect(TRACKING_STEPS).toHaveLength(7);
  });

  it("libellés côté client, sans mention du pays d'origine", () => {
    expect(trackingLabel({ status: "CONFIRMED", lot: { status: "in_transit" } })).toBe("Expédiée");
    expect(trackingLabel({ status: "CANCELLED" })).toBe("Annulée");
    expect(TRACKING_STEPS.map((s) => s.label).join(" ")).not.toMatch(/chine/i);
  });

  it("lit le délai maximal des réglages", () => {
    expect(delayMaxDays("4 jours après le départ")).toBe(4);
    expect(delayMaxDays("7 à 15 jours")).toBe(15);
    expect(delayMaxDays("1 à 3 mois")).toBe(90);
    expect(delayMaxDays("2 semaines")).toBe(14);
    expect(delayMaxDays("bientôt")).toBeNull();
  });

  it("ajoute des jours à une date", () => {
    expect(addDays(new Date("2026-12-01T00:00:00Z"), 15).toISOString()).toBe("2026-12-16T00:00:00.000Z");
  });
});
