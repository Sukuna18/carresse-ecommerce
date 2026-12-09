import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { setShopSettings } from "../../../../tests/factories";
import { jsonRequest, loginAsAdmin, loginAsCustomer, readJson, request } from "../../../../tests/helpers";
import { GET, PATCH } from "./route";

describe("réglages et accès admin", () => {
  it("l'admin change les tarifs ; c'est noté dans l'historique", async () => {
    await setShopSettings();
    await loginAsAdmin();
    const res = await PATCH(jsonRequest("/api/settings", { expressPerKg: 9500 }, "PATCH"));
    expect((await readJson<{ expressPerKg: number }>(res)).expressPerKg).toBe(9500);
    expect(await prisma.auditLog.count({ where: { entite: "ShopSettings" } })).toBe(1);
  });

  it("sans connexion, ou avec une session client, l'admin est fermé", async () => {
    await setShopSettings();
    expect((await GET(request("/api/settings"))).status).toBe(401);
    // Un jeton client (même clé de signature) n'ouvre pas l'admin, même dans l'en-tête.
    await loginAsCustomer(1);
    const customerToken = (await import("../../../../tests/helpers")).testState.cookies.get("customer_token")!;
    expect((await GET(request("/api/settings", { headers: { authorization: `Bearer ${customerToken}` } }))).status).toBe(401);
    expect((await PATCH(jsonRequest("/api/settings", { fretPerKg: 1 }, "PATCH", { authorization: `Bearer ${customerToken}` }))).status).toBe(401);
  });
});
