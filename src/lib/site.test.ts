import { afterEach, describe, expect, it, vi } from "vitest";
import { siteOrigin } from "./site";

afterEach(() => vi.unstubAllEnvs());

describe("adresse publique du site", () => {
  it("APP_URL du serveur l'emporte sur l'adresse figée au build", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://ancienne.example");
    vi.stubEnv("APP_URL", "https://189-105-63-120.sslip.io/");
    expect(siteOrigin("http://127.0.0.1:3000")).toBe("https://189-105-63-120.sslip.io");
  });
  it("sans adresse configurée : celle de la requête", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "");
    expect(siteOrigin("https://boutique.test")).toBe("https://boutique.test");
  });
});
