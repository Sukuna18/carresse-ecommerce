import { describe, expect, it } from "vitest";
import { DEFAULT_ZONES, deliveryOptions, normalizeZones, quoteDelivery, type DeliverySettings } from "./delivery";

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
});
