import { beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../../tests/factories";
import { flushAfter, jsonRequest, readJson, request, testState } from "../../../../../../tests/helpers";

const SECRET = "whsec_test_secret";
let POST: (req: Request) => Promise<Response>;
let placeOrder: (req: Request) => Promise<Response>;

beforeAll(async () => {
  // Stripe « configuré » pour ce fichier (clés de test fictives, aucun appel réseau).
  vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_fake");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("STRIPE_PUBLISHABLE_KEY", "pk_test_fake");
  vi.resetModules();
  POST = (await import("./route")).POST as never;
  placeOrder = (await import("../../orders/route")).POST as never;
});

function signed(event: object, secret = SECRET) {
  const payload = JSON.stringify(event);
  const header = new Stripe("rk_test_fake").webhooks.generateTestHeaderString({ payload, secret });
  return request("/api/storefront/stripe/webhook", { method: "POST", headers: { "stripe-signature": header, "content-type": "application/json" }, body: payload });
}

async function cardOrder() {
  await setShopSettings();
  const product = await createProduct({ price: 8000, weight: 1 });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "card" })));
  expect(res.status).toBe(201);
  return (await readJson<{ order: { id: number; reference: string } }>(res)).order;
}

const succeeded = (orderId: number) => ({
  id: "evt_1",
  object: "event",
  type: "payment_intent.succeeded",
  data: { object: { object: "payment_intent", id: "pi_test_1", metadata: { orderId: String(orderId) } } },
});

describe("webhook Stripe", () => {
  it("paiement intégré réussi : commande payée, historique, alerte boutique", async () => {
    const order = await cardOrder();
    await prisma.pushSubscription.create({ data: { endpoint: "https://fcm.googleapis.com/fcm/send/admin", p256dh: "k", auth: "a", userId: 1 } });
    const res = await POST(signed(succeeded(order.id)));
    expect(res.status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paymentStatus).toBe("paid");
    expect(saved?.paymentRef).toBe("pi_test_1");
    expect(await prisma.auditLog.count({ where: { entiteId: order.id, action: "PAYMENT" } })).toBe(1);
    await flushAfter();
    expect(JSON.stringify(testState.pushes)).toContain("Paiement par carte reçu");
  });

  it("le même événement renvoyé par Stripe ne compte qu'une fois", async () => {
    const order = await cardOrder();
    await POST(signed(succeeded(order.id)));
    await POST(signed(succeeded(order.id)));
    expect(await prisma.auditLog.count({ where: { entiteId: order.id, action: "PAYMENT" } })).toBe(1);
  });

  it("refuse une signature fausse : rien n'est marqué payé", async () => {
    const order = await cardOrder();
    const res = await POST(signed(succeeded(order.id), "whsec_pirate"));
    expect(res.status).toBe(400);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentStatus).toBe("pending");
  });
});
