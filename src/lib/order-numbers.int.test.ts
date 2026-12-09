import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../tests/factories";
import { jsonRequest, readJson } from "../../tests/helpers";
import { POST as placeOrder } from "@/app/api/storefront/orders/route";
import { ensureOrderNumbers } from "@/lib/order-numbers";

type Placed = { order: { id: number; number: number; reference: string } };

async function shopOrder(extra: Record<string, unknown> = {}) {
  const product = await createProduct({ price: 10000 });
  return (await readJson<Placed>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], extra))))).order;
}

describe("numéros de commande (#1, #2…) — mise en ligne", () => {
  it("mise en ligne : commandes existantes renumérotées par date une seule fois, compteur après la dernière", async () => {
    await setShopSettings();
    const first = await shopOrder();
    const second = await shopOrder();
    const third = await shopOrder();
    // Comme si Postgres avait numéroté les commandes existantes dans le désordre.
    const now = Date.now();
    await prisma.order.update({ where: { id: first.id }, data: { number: 7, createdAt: new Date(now - 3_000) } });
    await prisma.order.update({ where: { id: second.id }, data: { number: 5, createdAt: new Date(now - 1_000) } });
    await prisma.order.update({ where: { id: third.id }, data: { number: 6, createdAt: new Date(now - 2_000) } });

    expect(await ensureOrderNumbers()).toBe(true);
    const numbers = async () =>
      Object.fromEntries((await prisma.order.findMany({ select: { id: true, number: true } })).map((o) => [o.id, o.number]));
    expect(await numbers()).toEqual({ [first.id]: 1, [third.id]: 2, [second.id]: 3 });

    const next = await shopOrder();
    expect(next.number).toBe(4);

    // Déjà fait : on n'y touche plus.
    await prisma.order.update({ where: { id: next.id }, data: { number: 40 } });
    expect(await ensureOrderNumbers()).toBe(false);
    expect((await numbers())[next.id]).toBe(40);
  });
});
