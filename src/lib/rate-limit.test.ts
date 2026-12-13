import { describe, expect, it } from "vitest";
import { phoneKey } from "./rate-limit";

describe("numéro de téléphone comme clé de limite", () => {
  it("le même numéro, écrit de différentes façons, donne la même clé", () => {
    const key = phoneKey("771234567");
    for (const f of ["77 123 45 67", "+221 77 123 45 67", "00221771234567", "+221-77-123-45-67"]) expect(phoneKey(f)).toBe(key);
  });
});
