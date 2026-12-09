import { describe, expect, it } from "vitest";
import { enabledMethods, manualPaymentInfo } from "./payments";

const none = { waveUrl: null, orangeMoneyUrl: null, orangeMoneyNumber: null };

describe("moyens de paiement", () => {
  it("rien de configuré : aucun moyen proposé", () => {
    expect(enabledMethods(none, false)).toEqual([]);
  });

  it("chaque moyen apparaît dès qu'il est renseigné", () => {
    expect(enabledMethods({ ...none, waveUrl: "https://pay.wave.com/m/X" }, false)).toEqual(["wave"]);
    expect(enabledMethods({ ...none, orangeMoneyNumber: "77 000 00 00" }, true)).toEqual(["orange_money", "card"]);
  });

  it("Wave : montant exact pré-rempli dans le lien", () => {
    expect(manualPaymentInfo({ ...none, waveUrl: "https://pay.wave.com/m/X" }, "wave", 12500.4)?.link).toBe("https://pay.wave.com/m/X?amount=12500");
  });

  it("Orange Money : numéro marchand seul, ou lien", () => {
    expect(manualPaymentInfo({ ...none, orangeMoneyNumber: "77 000 00 00" }, "orange_money", 1000)).toEqual({ method: "orange_money", link: null, number: "77 000 00 00" });
    expect(manualPaymentInfo(none, "orange_money", 1000)).toBeNull();
  });
});
