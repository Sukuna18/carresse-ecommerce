import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { jsonRequest, loginAsAdmin, readJson, request } from "../../../../../tests/helpers";
import { POST } from "./route";
import { GET as dashboard } from "../../dashboard/route";
import { GET as clients } from "../../clients/route";

type Created = { order: { id: number; subtotal: string; shipping: string; total: string; currency: string; xofRate: string } };

/** Commande d'une cliente du Maroc ou d'Europe, payée à la livraison (Wave et OM : FCFA seulement). */
function foreignBody(productId: number, currency: string, extra: Record<string, unknown> = {}) {
  return orderBody([{ productId, quantity: 2 }], { currency, paiement: "cash", telephone: "+212 6 12 34 56 78", ...extra });
}

describe("prix en FCFA, en dirhams et en euros (Caresse)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prix saisi en dirhams : commande enregistrée en DH, livraison convertie, taux du jour gardé", async () => {
    await setShopSettings({ madRate: 60.7 });
    const product = await createProduct({ price: 170_000 });
    await prisma.product.update({ where: { id: product.id }, data: { priceMad: 2500 } });
    const res = await POST(jsonRequest("/api/storefront/orders", foreignBody(product.id, "MAD")));
    expect(res.status).toBe(201);
    const { order } = await readJson<Created>(res);
    expect(order.currency).toBe("MAD");
    expect(Number(order.subtotal)).toBe(5000);
    expect(Number(order.shipping)).toBe(32.95); // zone Dakar : 2 000 FCFA ÷ 60,7
    expect(Number(order.total)).toBe(5032.95);
    expect(Number(order.xofRate)).toBe(60.7);
    const items = await prisma.orderItem.findMany({ where: { orderId: order.id } });
    expect(Number(items[0].price)).toBe(2500);
  });

  it("prix en euros non saisi : calculé depuis le FCFA et arrondi à l'unité", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 170_000 });
    vi.stubEnv("PAYPAL_CLIENT_ID", "client-test");
    vi.stubEnv("PAYPAL_CLIENT_SECRET", "secret-test");
    const res = await POST(jsonRequest("/api/storefront/orders", foreignBody(product.id, "EUR", { paiement: "paypal" })));
    expect(res.status).toBe(201);
    const { order } = await readJson<Created>(res);
    expect(order.currency).toBe("EUR");
    expect(Number(order.subtotal)).toBe(518); // 2 × 259 €
    expect(Number(order.xofRate)).toBe(655.957);
  });

  it("paiement à la livraison refusé pour une commande en euros (PayPal seulement)", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 10_000 });
    const res = await POST(jsonRequest("/api/storefront/orders", foreignBody(product.id, "EUR")));
    expect(res.status).toBe(400);
  });

  it("Wave refusé pour une commande en dirhams (Wave et Orange Money se paient en FCFA)", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 10_000 });
    const res = await POST(jsonRequest("/api/storefront/orders", foreignBody(product.id, "MAD", { paiement: "wave" })));
    expect(res.status).toBe(400);
  });

  it("sans devise : FCFA comme avant", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 8000 });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
    const { order } = await readJson<Created>(res);
    expect(order.currency).toBe("XOF");
    expect(Number(order.total)).toBe(10_000);
  });

  it("ventes et total du client ramenés en FCFA au taux de la commande", async () => {
    await setShopSettings({ madRate: 60 });
    const product = await createProduct({ price: 120_000, name: "Parfum DH" });
    await prisma.product.update({ where: { id: product.id }, data: { priceMad: 2000 } });
    const res = await POST(jsonRequest("/api/storefront/orders", foreignBody(product.id, "MAD", { livraison: "dakar" })));
    const { order } = await readJson<Created>(res);
    await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "paid", paidAt: new Date() } });
    await loginAsAdmin();
    const stats = await readJson<{ kpis: { weekRevenue: number }; topProducts: { name: string; revenue: number }[] }>(await dashboard(request("/api/dashboard")));
    // 4 000 DH + 33,33 DH de livraison, à 60 FCFA le dirham.
    expect(stats.kpis.weekRevenue).toBe(Math.round(Number(order.total) * 60));
    expect(stats.topProducts[0]).toMatchObject({ name: "Parfum DH", revenue: 240_000 });
    const list = await readJson<{ results: { totalSpent: number }[] }>(await clients(request("/api/clients")));
    expect(list.results[0].totalSpent).toBe(Math.round(Number(order.total) * 60));
  });
});
