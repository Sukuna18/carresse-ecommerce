import { afterEach, describe, expect, it, vi } from "vitest";
import { jwtSecret } from "./jwt-secret";

afterEach(() => vi.unstubAllEnvs());

describe("clé de signature", () => {
  it("en production, refuse de tourner sans JWT_SECRET (jamais de clé connue de tous)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("JWT_SECRET", "");
    expect(() => jwtSecret()).toThrow("JWT_SECRET manquant");
  });

  it("utilise JWT_SECRET quand elle est définie", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("JWT_SECRET", "abc");
    expect(jwtSecret()).toBe("abc");
  });
});
