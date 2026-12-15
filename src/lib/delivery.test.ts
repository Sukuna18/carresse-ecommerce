import { describe, expect, it } from "vitest";
import { COURIER_GP, COURIER_OWN, COURIER_SHOP, DEFAULT_ZONES, courierChoice, deliveryChargedOnline, deliveryNeedsAddress, deliveryOptions, deliveryPriceNote, normalizeZones, quoteDelivery, type DeliverySettings } from "./delivery";

const base: DeliverySettings = {
  expressPerKg: 10000,
  fretPerKg: 8000,
  expressDelay: "4 jours",
  fretDelay: "7 à 15 jours",
  defaultWeightKg: 1,
  deliveryMode: "zones",
  deliveryZones: DEFAULT_ZONES,
};

describe("livraison", () => {
  it("zones : prix fixe de la zone, nom enregistré sur la commande", () => {
    expect(quoteDelivery(base, "regions", 0)).toEqual({ livraison: "Régions", fee: 5000, rate: null });
    expect(quoteDelivery(base, "inconnue", 0)).toBeNull();
  });

  it("WhatsApp : options sans prix", () => {
    const options = deliveryOptions({ ...base, deliveryMode: "whatsapp" });
    expect(options.map((o) => o.price)).toEqual([null, null, null]);
  });

  it("au kilo : Express / Fret au poids", () => {
    const settings = { ...base, deliveryMode: "per_kg" as const };
    expect(deliveryOptions(settings).map((o) => o.id)).toEqual(["express", "fret"]);
    expect(quoteDelivery(settings, "fret", 0.7)).toEqual({ livraison: "fret", fee: 5600, rate: 8000 });
  });

  it("zones saisies dans l'admin : identifiants propres et uniques, lignes vides ignorées", () => {
    const zones = normalizeZones([
      { name: "Médina / Plateau", price: 1500.4 },
      { name: "Médina / Plateau", price: 2000, delay: " 24 h " },
      { name: "   ", price: 0 },
      { name: "Thiès", price: -5 },
    ]);
    expect(zones).toEqual([
      { id: "medina-plateau", name: "Médina / Plateau", price: 1500, delay: "" },
      { id: "medina-plateau-2", name: "Médina / Plateau", price: 2000, delay: "24 h" },
      { id: "thies", name: "Thiès", price: 0, delay: "" },
    ]);
  });

  it("avec un livreur (Caresse) : trois choix sans prix, rien d'encaissé, pas d'adresse pour son propre livreur", () => {
    const settings: DeliverySettings = { ...base, deliveryMode: "courier" };
    const options = deliveryOptions(settings);
    expect(options.map((o) => o.id)).toEqual([COURIER_SHOP.id, COURIER_OWN.id, COURIER_GP.id]);
    expect(options.every((o) => o.price === null)).toBe(true);
    expect(deliveryChargedOnline("courier")).toBe(false);
    expect(quoteDelivery(settings, COURIER_OWN.id, 1)).toEqual({ livraison: COURIER_OWN.name, fee: 0, rate: null });
    expect(deliveryNeedsAddress("courier", COURIER_OWN.id)).toBe(false);
    expect(deliveryNeedsAddress("courier", COURIER_SHOP.id)).toBe(true);
    expect(deliveryNeedsAddress("zones", "dakar")).toBe(true);
    expect(courierChoice(COURIER_OWN.name)).toBe("own");
    expect(courierChoice(COURIER_SHOP.name)).toBe("shop");
    expect(courierChoice(COURIER_GP.name)).toBe("gp");
    expect(courierChoice("Dakar")).toBeNull();
    expect(deliveryPriceNote(COURIER_SHOP.name)).toBe("À régler au livreur");
    // GP (international) : adresse à l'étranger demandée, transport réglé avec le GP.
    expect(deliveryNeedsAddress("courier", COURIER_GP.id)).toBe(true);
    expect(quoteDelivery(settings, COURIER_GP.id, 1)).toEqual({ livraison: COURIER_GP.name, fee: 0, rate: null });
    expect(deliveryPriceNote(COURIER_GP.name)).toBe("À régler au GP");
    expect(deliveryPriceNote("Dakar")).toBe("Sur WhatsApp");
  });
});
