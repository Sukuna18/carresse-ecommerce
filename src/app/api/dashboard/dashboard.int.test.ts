import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../tests/factories";
import { jsonRequest, loginAsAdmin, readJson, request } from "../../../../tests/helpers";
import { POST as placeOrder } from "../storefront/orders/route";
import { GET as dashboard } from "./route";
import { GET as clients } from "../clients/route";

type Dashboard = { kpis: { weekRevenue: number; weekOrders: number; totalRevenue: number }; topProducts: { name: string }[] };
type Clients = { results: { telephone: string | null; totalSpent: number; ordersCount: number; segments: string[] }[] };

async function place(price: number, telephone = "+221 77 123 45 67") {
  const product = await createProduct({ price, name: `Parfum ${price}` });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone, livraison: "dakar" })));
  return (await readJson<{ order: { id: number } }>(res)).order.id;
}

describe("ventes et clients : seul l'argent reçu compte", () => {
  it("une commande non payée n'entre ni dans les ventes ni dans le total du client ; payée, elle y entre", async () => {
    await setShopSettings();
    const id = await place(200_000);
    await loginAsAdmin();

    let stats = await readJson<Dashboard>(await dashboard(request("/api/dashboard")));
    expect(stats.kpis.weekRevenue).toBe(0);
    expect(stats.kpis.weekOrders).toBe(0);
    expect(stats.kpis.totalRevenue).toBe(0);
    expect(stats.topProducts).toEqual([]);
    let list = await readJson<Clients>(await clients(request("/api/clients")));
    expect(list.results[0]).toMatchObject({ totalSpent: 0, ordersCount: 1 });
    // 200 000 FCFA commandés mais pas payés : pas VIP.
    expect(list.results[0].segments).not.toContain("vip");

    await prisma.order.update({ where: { id }, data: { paymentStatus: "paid", paidAt: new Date() } });
    stats = await readJson<Dashboard>(await dashboard(request("/api/dashboard")));
    expect(stats.kpis.weekOrders).toBe(1);
    expect(stats.kpis.weekRevenue).toBeGreaterThanOrEqual(200_000);
    expect(stats.topProducts.map((p) => p.name)).toEqual(["Parfum 200000"]);
    list = await readJson<Clients>(await clients(request("/api/clients")));
    expect(list.results[0].totalSpent).toBeGreaterThanOrEqual(200_000);
    expect(list.results[0].segments).toContain("vip");
  });

  it("VIP seulement à partir de 150 000 FCFA payés, quel que soit le nombre de commandes", async () => {
    await setShopSettings();
    const phone = "+221 77 123 45 69";
    for (let i = 0; i < 3; i++) {
      const id = await place(20_000 + i, phone);
      await prisma.order.update({ where: { id }, data: { paymentStatus: "paid", paidAt: new Date() } });
    }
    await loginAsAdmin();
    let list = await readJson<Clients>(await clients(request("/api/clients")));
    let row = list.results.find((r) => r.telephone === "+221771234569")!;
    expect(row.segments).not.toContain("vip"); // 3 commandes payées, mais moins de 150 000 FCFA
    const id = await place(100_000, phone);
    await prisma.order.update({ where: { id }, data: { paymentStatus: "paid", paidAt: new Date() } });
    list = await readJson<Clients>(await clients(request("/api/clients")));
    row = list.results.find((r) => r.telephone === "+221771234569")!;
    expect(row.segments).toContain("vip");
  });

  it("payée puis annulée : retirée des ventes", async () => {
    await setShopSettings();
    const id = await place(50_000, "+221 77 123 45 68");
    await prisma.order.update({ where: { id }, data: { paymentStatus: "paid", paidAt: new Date(), status: "CANCELLED" } });
    await loginAsAdmin();
    const stats = await readJson<Dashboard>(await dashboard(request("/api/dashboard")));
    expect(stats.kpis.weekRevenue).toBe(0);
  });
});
