import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { jsonRequest, loginAsAdmin, params, readJson } from "../../../../../tests/helpers";
import { POST as placeOrder } from "../../storefront/orders/route";
import { PATCH } from "./route";

async function order() {
  await setShopSettings();
  const product = await createProduct();
  return (await readJson<{ order: { id: number } }>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))))).order.id;
}

describe("livraison réglée sur WhatsApp", () => {
  it("l'admin marque la livraison payée avec le montant convenu, puis peut annuler", async () => {
    const id = await order();
    await loginAsAdmin();
    const res = await PATCH(jsonRequest(`/api/orders/${id}`, { delivery: { paid: true, amount: 8000 } }, "PATCH"), params({ id: String(id) }));
    expect(res.status).toBe(200);
    let saved = await prisma.order.findUnique({ where: { id } });
    expect(saved?.deliveryPaid).toBe(true);
    expect(saved?.deliveryAmount).toBe(8000);
    expect(saved?.deliveryPaidAt).not.toBeNull();
    // Le total de la commande (produits) ne bouge pas.
    expect(Number(saved?.total)).toBe(12000); // produit + zone Dakar
    expect((await prisma.auditLog.findFirst({ where: { entiteId: id, action: "DELIVERY" } }))?.details).toContain("8");

    await PATCH(jsonRequest(`/api/orders/${id}`, { delivery: { paid: false } }, "PATCH"), params({ id: String(id) }));
    saved = await prisma.order.findUnique({ where: { id } });
    expect(saved?.deliveryPaid).toBe(false);
    expect(saved?.deliveryAmount).toBeNull();
  });

  it("refusé sans session admin", async () => {
    const id = await order();
    const res = await PATCH(jsonRequest(`/api/orders/${id}`, { delivery: { paid: true } }, "PATCH"), params({ id: String(id) }));
    expect(res.status).toBe(401);
  });
});
