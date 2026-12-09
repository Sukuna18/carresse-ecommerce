import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { flushAfter, jsonRequest, loginAsAdmin, params, readJson } from "../../../../../tests/helpers";
import { POST as placeOrder } from "../../storefront/orders/route";
import { PATCH } from "./route";

async function order() {
  await setShopSettings();
  const product = await createProduct();
  return (await readJson<{ order: { id: number } }>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))))).order.id;
}

describe("facture après paiement marqué reçu (comme nadirbeauty)", () => {
  it("sans e-mail configuré : rappel dans l'historique", async () => {
    const id = await order();
    await loginAsAdmin();
    const res = await PATCH(jsonRequest(`/api/orders/${id}`, { paymentStatus: "paid" }, "PATCH"), params({ id: String(id) }));
    expect(res.status).toBe(200);
    await flushAfter();
    expect((await prisma.auditLog.findFirst({ where: { entiteId: id, action: "RECEIPT" } }))?.details).toContain("Facture à envoyer");
  });

  it("rien quand le paiement repasse en attente", async () => {
    const id = await order();
    await loginAsAdmin();
    await PATCH(jsonRequest(`/api/orders/${id}`, { paymentStatus: "pending" }, "PATCH"), params({ id: String(id) }));
    await flushAfter();
    expect(await prisma.auditLog.count({ where: { entiteId: id, action: "RECEIPT" } })).toBe(0);
  });
});
