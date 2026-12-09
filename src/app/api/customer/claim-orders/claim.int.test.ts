import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { jsonRequest, loginAsCustomer, readJson } from "../../../../../tests/helpers";
import { POST as placeOrder } from "../../storefront/orders/route";
import { POST } from "./route";

async function guestOrder() {
  await setShopSettings();
  const product = await createProduct();
  return readJson<{ order: { id: number; reference: string }; accessToken: string }>(
    await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))),
  );
}

describe("rattacher les commandes sans compte au compte créé", () => {
  it("avec le lien signé gardé sur le téléphone", async () => {
    const a = await guestOrder();
    const customer = await prisma.customer.create({ data: { email: "awa@test.local", password: "x", nom: "Diop", prenom: "Awa", telephone: "771234567" } });
    await loginAsCustomer(customer.id);
    const res = await POST(jsonRequest("/api/customer/claim-orders", { orders: [{ reference: a.order.reference, token: a.accessToken }] }));
    expect(await readJson(res)).toMatchObject({ claimed: 1 });
    expect((await prisma.order.findUnique({ where: { id: a.order.id } }))?.customerId).toBe(customer.id);
  });

  it("jamais avec un faux jeton, ni la commande déjà rattachée à un autre compte", async () => {
    const a = await guestOrder();
    const b = await guestOrder();
    const other = await prisma.customer.create({ data: { email: "o@test.local", password: "x", nom: "O", prenom: "O", telephone: "770000001" } });
    await prisma.order.update({ where: { id: b.order.id }, data: { customerId: other.id } });
    const me = await prisma.customer.create({ data: { email: "me@test.local", password: "x", nom: "M", prenom: "M", telephone: "770000002" } });
    await loginAsCustomer(me.id);
    const res = await POST(
      jsonRequest("/api/customer/claim-orders", {
        orders: [
          { reference: a.order.reference, token: b.accessToken }, // jeton d'une autre commande
          { reference: b.order.reference, token: b.accessToken }, // déjà à quelqu'un
        ],
      }),
    );
    expect(await readJson(res)).toMatchObject({ claimed: 0 });
    expect((await prisma.order.findUnique({ where: { id: a.order.id } }))?.customerId).toBeNull();
    expect((await prisma.order.findUnique({ where: { id: b.order.id } }))?.customerId).toBe(other.id);
  });

  it("sans être connecté : refusé", async () => {
    expect((await POST(jsonRequest("/api/customer/claim-orders", { orders: [] }))).status).toBe(401);
  });
});
