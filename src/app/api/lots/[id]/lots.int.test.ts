import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { jsonRequest, loginAsAdmin, params, readJson, request } from "../../../../../tests/helpers";
import { POST as placeOrder } from "../../storefront/orders/route";
import { POST as createLot } from "../route";
import { PATCH } from "./route";
import { GET as logistics } from "../../logistics/route";

async function paidOrder() {
  const product = await createProduct({ weight: 0.5 });
  const { order } = await readJson<{ order: { id: number } }>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))));
  await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "paid" } });
  return order.id;
}

describe("lots d'import", () => {
  it("toutes les commandes du lot avancent ensemble, avec historique", async () => {
    await setShopSettings({ fretDelay: "7 à 15 jours" });
    await loginAsAdmin();
    const [o1, o2] = [await paidOrder(), await paidOrder()];
    const lot = await readJson<{ id: number; name: string }>(await createLot(jsonRequest("/api/lots", { mode: "fret" })));
    expect(lot.name).toBe("Fret #1");

    await PATCH(jsonRequest(`/api/lots/${lot.id}`, { addOrderIds: [o1, o2] }, "PATCH"), params({ id: String(lot.id) }));
    // Une commande payée qui part dans un lot est confirmée.
    expect((await prisma.order.findUnique({ where: { id: o1 } }))?.status).toBe("CONFIRMED");

    const before = Date.now();
    const transit = await readJson<{ status: string; eta: string }>(
      await PATCH(jsonRequest(`/api/lots/${lot.id}`, { status: "in_transit" }, "PATCH"), params({ id: String(lot.id) })),
    );
    expect(transit.status).toBe("in_transit");
    // Arrivée prévue = départ + délai maximal du fret (15 jours).
    const days = (new Date(transit.eta).getTime() - before) / 86400000;
    expect(Math.round(days)).toBe(15);

    // Pas encore arrivées : pas dans la préparation locale.
    const prep1 = await readJson<{ toPrep: { id: number }[] }>(await logistics(request("/api/logistics")));
    expect(prep1.toPrep.map((o) => o.id)).not.toContain(o1);

    await PATCH(jsonRequest(`/api/lots/${lot.id}`, { status: "arrived" }, "PATCH"), params({ id: String(lot.id) }));
    const prep2 = await readJson<{ toPrep: { id: number }[] }>(await logistics(request("/api/logistics")));
    expect(prep2.toPrep.map((o) => o.id).sort()).toEqual([o1, o2].sort());

    const events = await prisma.auditLog.findMany({ where: { entite: "Order", entiteId: o1, action: "LOT" } });
    expect(events.map((e) => e.details).join(" | ")).toMatch(/Expédié.*\| .*Arrivé|Arrivé/);
  });

  it("une commande non payée ne peut pas entrer dans un lot", async () => {
    await setShopSettings();
    await loginAsAdmin();
    const product = await createProduct();
    const { order } = await readJson<{ order: { id: number } }>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))));
    const lot = await readJson<{ id: number }>(await createLot(jsonRequest("/api/lots", { mode: "fret" })));
    await PATCH(jsonRequest(`/api/lots/${lot.id}`, { addOrderIds: [order.id] }, "PATCH"), params({ id: String(lot.id) }));
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.lotId).toBeNull();
  });
});
