import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../../../tests/factories";
import { flushAfter, jsonRequest, params, readJson, request, testState } from "../../../../../../../tests/helpers";

type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
let start: Handler;
let capture: Handler;
let placeOrder: (req: Request) => Promise<Response>;
let settings: (req: Request) => Promise<Response>;

/** Faux PayPal : rien ne quitte la machine. `captured` = montant que PayPal dit avoir encaissé. */
const paypal = { captured: null as null | { value: string; reference: string }, calls: [] as string[] };

beforeAll(async () => {
  vi.stubEnv("PAYPAL_CLIENT_ID", "client-test");
  vi.stubEnv("PAYPAL_CLIENT_SECRET", "secret-test");
  vi.stubEnv("PAYPAL_ENV", "sandbox");
  vi.resetModules();
  start = (await import("./route")).POST as never;
  capture = (await import("./capture/route")).POST as never;
  placeOrder = (await import("../../route")).POST as never;
  settings = (await import("../../../settings/route")).GET as never;
});

beforeEach(() => {
  paypal.captured = null;
  paypal.calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    paypal.calls.push(`${init?.method ?? "GET"} ${path}`);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/v1/oauth2/token") return json({ access_token: "tok", expires_in: 3600 });
    if (path === "/v2/checkout/orders") {
      const body = JSON.parse(String(init?.body));
      paypal.calls.push(`montant ${body.purchase_units[0].amount.value} ${body.purchase_units[0].amount.currency_code}`);
      return json({ id: "PAYPALORDER123", status: "PAYER_ACTION_REQUIRED", links: [{ rel: "payer-action", href: "https://www.sandbox.paypal.com/checkoutnow?token=PAYPALORDER123" }] }, 201);
    }
    if (path.endsWith("/capture")) {
      if (!paypal.captured) return json({ name: "UNPROCESSABLE_ENTITY" }, 422);
      return json({
        id: "PAYPALORDER123",
        status: "COMPLETED",
        purchase_units: [{ custom_id: paypal.captured.reference, payments: { captures: [{ id: "CAP1", status: "COMPLETED", amount: { currency_code: "EUR", value: paypal.captured.value } }] } }],
      });
    }
    if (path.startsWith("/v2/checkout/orders/")) return json({ id: "PAYPALORDER123", status: "PAYER_ACTION_REQUIRED" });
    return json({}, 404);
  }));
});

async function paypalOrder(price = 110000, fees: { paypalFeePercent?: number; paypalFeeFixed?: number } = {}) {
  await setShopSettings({ deliveryMode: "whatsapp", paypalFeePercent: 0, paypalFeeFixed: 0, ...fees });
  const product = await createProduct({ price });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "paypal" })));
  expect(res.status).toBe(201);
  return readJson<{ order: { id: number; reference: string; total: string }; accessToken: string }>(res);
}

const call = (handler: Handler, reference: string, token: string | null, suffix = "") =>
  handler(request(`/api/storefront/orders/${reference}/paypal${suffix}${token ? `?t=${token}` : ""}`, { method: "POST" }), params({ id: reference }));

describe("paiement PayPal", () => {
  it("proposé au checkout quand les clés sont là", async () => {
    await setShopSettings();
    const data = await readJson<{ paymentMethods: string[] }>(await settings(request("/api/storefront/settings")));
    expect(data.paymentMethods).toContain("paypal");
  });

  it("création : montant de la commande enregistrée, converti en euros ; lien signé obligatoire", async () => {
    const { order, accessToken } = await paypalOrder();
    expect((await call(start, order.reference, null)).status).toBe(404);
    const res = await call(start, order.reference, accessToken);
    expect(res.status).toBe(200);
    expect((await readJson<{ approveUrl: string }>(res)).approveUrl).toContain("paypal.com");
    expect(paypal.calls).toContain(`montant 167.70 EUR`);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentRef).toBe("PAYPALORDER123");
  });

  it("retour : paiement encaissé → commande payée, historique, alerte ; une seule fois", async () => {
    const { order, accessToken } = await paypalOrder();
    await call(start, order.reference, accessToken);
    // Pas encore payé chez PayPal : la commande reste à payer.
    expect((await call(capture, order.reference, accessToken, "/capture")).status).toBe(402);
    await prisma.pushSubscription.create({ data: { endpoint: "https://fcm.googleapis.com/fcm/send/admin", p256dh: "k", auth: "a", userId: 1 } });
    paypal.captured = { value: "167.70", reference: order.reference };
    expect((await call(capture, order.reference, accessToken, "/capture")).status).toBe(200);
    expect((await call(capture, order.reference, accessToken, "/capture")).status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paymentStatus).toBe("paid");
    expect(await prisma.auditLog.count({ where: { entiteId: order.id, action: "PAYMENT" } })).toBe(1);
    await flushAfter();
    expect(JSON.stringify(testState.pushes)).toContain("Paiement PayPal reçu");
  });

  it("frais PayPal réglés dans l'admin : ajoutés au total par le serveur, et payés chez PayPal", async () => {
    const { order, accessToken } = await paypalOrder(110000, { paypalFeePercent: 4, paypalFeeFixed: 100 });
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(Number(saved?.paymentFee)).toBe(4400 + 100);
    expect(Number(saved?.total)).toBe(110000 + 4500);
    await call(start, order.reference, accessToken);
    // 114 500 FCFA → 174,56 €
    expect(paypal.calls).toContain("montant 174.56 EUR");
  });

  it("facture : envoyée par e-mail si l'e-mail est configuré, sinon rappel dans l'historique", async () => {
    const pay = async () => {
      const { order, accessToken } = await paypalOrder();
      await call(start, order.reference, accessToken);
      paypal.captured = { value: "167.70", reference: order.reference };
      await call(capture, order.reference, accessToken, "/capture");
      await flushAfter();
      return order;
    };
    const first = await pay();
    expect(testState.emails).toHaveLength(0);
    expect((await prisma.auditLog.findFirst({ where: { entiteId: first.id, action: "RECEIPT" } }))?.details).toContain("pas encore configuré");
    testState.emailConfigured = true;
    const second = await pay();
    const { number } = await prisma.order.findUniqueOrThrow({ where: { id: second.id } });
    expect(testState.emails.map((e) => e.subject).join()).toContain(`Votre facture #${number}`);
  });

  it("montant encaissé inférieur à la commande : refusée, reste à payer", async () => {
    const { order, accessToken } = await paypalOrder();
    await call(start, order.reference, accessToken);
    paypal.captured = { value: "1.00", reference: order.reference };
    expect((await call(capture, order.reference, accessToken, "/capture")).status).toBe(409);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentStatus).toBe("pending");
  });

  it("commande Wave payée finalement par PayPal (comme nadirbeauty) : passe en PayPal, frais ajoutés une fois", async () => {
    await setShopSettings({ deliveryMode: "whatsapp", paypalFeePercent: 4, paypalFeeFixed: 100 });
    const product = await createProduct({ price: 110000 });
    const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "wave" })));
    const { order, accessToken } = await readJson<{ order: { id: number; reference: string }; accessToken: string }>(res);
    expect(Number((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentFee)).toBe(0);
    expect((await call(start, order.reference, accessToken)).status).toBe(200);
    expect((await call(start, order.reference, accessToken)).status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paiement).toBe("paypal");
    expect(Number(saved?.paymentFee)).toBe(4500);
    expect(Number(saved?.total)).toBe(114500);
    expect(paypal.calls).toContain("montant 174.56 EUR");
    expect((await prisma.auditLog.findFirst({ where: { entiteId: order.id, action: "PAYMENT" } }))?.details).toContain("Wave → PayPal");
  });

  it("refusé si un reçu attend d'être vérifié : rien ne change", async () => {
    await setShopSettings({ deliveryMode: "whatsapp" });
    const product = await createProduct({ price: 5000 });
    const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "wave" })));
    const { order, accessToken } = await readJson<{ order: { id: number; reference: string }; accessToken: string }>(res);
    await prisma.order.update({ where: { id: order.id }, data: { paymentDeclaredAt: new Date() } });
    expect((await call(start, order.reference, accessToken)).status).toBe(409);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paiement).toBe("wave");
  });

  it("commande PayPal payée finalement avec Wave : passe en Wave, frais PayPal retirés", async () => {
    const { POST: proof } = await import("../proof/route");
    const { order, accessToken } = await paypalOrder(110000, { paypalFeePercent: 4, paypalFeeFixed: 100 });
    const form = new FormData();
    form.append("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4])], "recu.png", { type: "image/png" }));
    form.append("method", "wave");
    const res = await proof(request(`/x?t=${accessToken}`, { method: "POST", body: form }) as never, params({ id: order.reference }));
    expect(res.status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paiement).toBe("wave");
    expect(Number(saved?.paymentFee)).toBe(0);
    expect(Number(saved?.total)).toBe(110000);
    expect(saved?.paymentDeclaredAt).not.toBeNull();
  });

  it("PayPal ouvert puis annulé, payé finalement par Wave : frais PayPal retirés, total d'origine (correctif nadirbeauty)", async () => {
    const { POST: proof } = await import("../proof/route");
    await setShopSettings({ deliveryMode: "whatsapp", paypalFeePercent: 4, paypalFeeFixed: 100 });
    const product = await createProduct({ price: 110000 });
    const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "wave" })));
    const { order, accessToken } = await readJson<{ order: { id: number; reference: string }; accessToken: string }>(res);
    // Elle ouvre PayPal (frais ajoutés)…
    expect((await call(start, order.reference, accessToken)).status).toBe(200);
    expect(Number((await prisma.order.findUnique({ where: { id: order.id } }))?.total)).toBe(114500);
    // … annule, puis envoie sa capture Wave (même sans préciser le moyen).
    const form = new FormData();
    form.append("file", new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4])], "recu.png", { type: "image/png" }));
    expect((await proof(request(`/x?t=${accessToken}`, { method: "POST", body: form }) as never, params({ id: order.reference }))).status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paiement).toBe("wave");
    expect(Number(saved?.paymentFee)).toBe(0);
    expect(Number(saved?.total)).toBe(110000);
  });
});
