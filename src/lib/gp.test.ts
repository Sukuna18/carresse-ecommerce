import { describe, expect, it } from "vitest";
import { gpFields, INVALID_GP_PHONE } from "./gp";

describe("envoi par GP", () => {
  it("« Trouvez-moi un GP » : rien à donner (choix par défaut)", () => {
    expect(gpFields({ gpMode: "shop", gpPhone: "77 123 45 67" })).toEqual({ gpMode: "shop", gpPhone: null, gpName: null });
    expect(gpFields({})).toEqual({ gpMode: "shop", gpPhone: null, gpName: null });
  });
  it("« J'ai déjà mon GP » : numéro obligatoire, vérifié et enregistré au format international", () => {
    expect(gpFields({ gpMode: "own", gpPhone: "77 123 45 67", gpName: " Moussa GP Paris " })).toEqual({ gpMode: "own", gpPhone: "+221771234567", gpName: "Moussa GP Paris" });
    expect(gpFields({ gpMode: "own", gpPhone: "+33 6 12 34 56 78" })).toMatchObject({ gpPhone: "+33612345678", gpName: null });
    expect(gpFields({ gpMode: "own", gpPhone: "" })).toEqual({ error: "Indiquez le numéro de votre GP." });
    expect(gpFields({ gpMode: "own", gpPhone: "12" })).toEqual({ error: INVALID_GP_PHONE });
  });
});
