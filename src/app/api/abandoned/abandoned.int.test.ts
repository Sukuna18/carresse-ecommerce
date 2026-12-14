import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../tests/factories";
import { jsonRequest, loginAsAdmin, params, readJson, request, testState } from "../../../../tests/helpers";
import { POST as saveDraft } from "../storefront/checkout-draft/route";
import { GET as recoverDraft } from "../storefront/checkout-draft/[id]/route";
import { POST as placeOrder } from "../storefront/orders/route";
import { GET } from "./route";
import { POST as act } from "./[id]/route";

const KEY = "testattemptkey000001";

async function leaveCart() {
  await setShopSettings();
  const product = await createProduct({ price: 13500 });
  await saveDraft(
    jsonRequest("/api/storefront/checkout-draft", {
      attemptKey: KEY,
      prenom: "Khady",
      nom: "Ndiaye",
      email: "k@test.local",
      telephone: "+221 76 222 33 44",
      items: [{ productId: product.id, quantity: 2, selectedOptions: {} }, { productId: 99999, quantity: 1 }],
    }),
  );
  // Abandonné depuis plus de 30 minutes.
  await prisma.abandonedCheckout.updateMany({ data: { updatedAt: new Date(Date.now() - 2 * 3600 * 1000) } });
  return product;
}

describe("paniers abandonnés", () => {
  it("panier gardé (prix du catalogue), listé avec relance WhatsApp et lien signé qui le restaure", async () => {
    await leaveCart();
    await loginAsAdmin();
    const data = await readJson<{ carts: { id: number; subtotal: number; whatsappUrl: string }[] }>(await GET(request("/api/abandoned")));
    expect(data.carts).toHaveLength(1);
    expect(data.carts[0].subtotal).toBe(27000); // produit inconnu ignoré
    const message = decodeURIComponent(data.carts[0].whatsappUrl.split("text=")[1]);
    const link = message.match(/https:\/\/test\.local\/panier\/recuperer\/(\d+)\?t=(\S+)/)!;
    const restored = await readJson<{ items: unknown[]; contact: { prenom: string } }>(
      await recoverDraft(request(`/api/storefront/checkout-draft/${link[1]}?t=${link[2]}`), params({ id: link[1] })),
    );
    expect(restored.items).toHaveLength(1);
    expect(restored.contact.prenom).toBe("Khady");
    // Faux jeton : refusé.
    expect((await recoverDraft(request(`/api/storefront/checkout-draft/${link[1]}?t=faux.jeton`), params({ id: link[1] }))).status).toBe(404);
  });

  it("devient « récupéré » quand le client commande", async () => {
    const product = await leaveCart();
    await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone: "+221 76 222 33 44", draftKey: KEY })));
    expect((await prisma.abandonedCheckout.findFirst())?.status).toBe("recovered");
  });

  it("relance par e-mail : lien qui restaure le panier, relance comptée", async () => {
    await leaveCart();
    await loginAsAdmin();
    testState.emailConfigured = true;
    const cart = (await prisma.abandonedCheckout.findFirst())!;
    const res = await act(jsonRequest(`/api/abandoned/${cart.id}`, { kind: "cart", action: "email" }), params({ id: String(cart.id) }));
    expect(res.status).toBe(200);
    expect(testState.emails).toHaveLength(1);
    expect(testState.emails[0].to).toBe("k@test.local");
    expect(testState.emails[0].text).toMatch(new RegExp(`/panier/recuperer/${cart.id}\\?t=`));
    expect((await prisma.abandonedCheckout.findUnique({ where: { id: cart.id } }))?.reminderCount).toBe(1);
    const data = await readJson<{ emailEnabled: boolean }>(await GET(request("/api/abandoned")));
    expect(data.emailEnabled).toBe(true);
  });

  it("relance par e-mail refusée sans envoi configuré ou sans adresse", async () => {
    await leaveCart();
    await loginAsAdmin();
    const cart = (await prisma.abandonedCheckout.findFirst())!;
    testState.emailConfigured = false;
    const off = await act(jsonRequest(`/api/abandoned/${cart.id}`, { kind: "cart", action: "email" }), params({ id: String(cart.id) }));
    expect(off.status).toBe(400);
    testState.emailConfigured = true;
    await prisma.abandonedCheckout.update({ where: { id: cart.id }, data: { email: null } });
    const none = await act(jsonRequest(`/api/abandoned/${cart.id}`, { kind: "cart", action: "email" }), params({ id: String(cart.id) }));
    expect(none.status).toBe(400);
    expect(testState.emails).toHaveLength(0);
    expect((await prisma.abandonedCheckout.findUnique({ where: { id: cart.id } }))?.reminderCount).toBe(0);
  });

  it("commande non payée : relance par e-mail avec le lien de suivi", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 9000 });
    await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
    const order = (await prisma.order.findFirst())!;
    await loginAsAdmin();
    testState.emailConfigured = true;
    testState.emails = [];
    const res = await act(jsonRequest(`/api/abandoned/${order.id}`, { kind: "order", action: "email" }), params({ id: String(order.id) }));
    expect(res.status).toBe(200);
    expect(testState.emails).toHaveLength(1);
    expect(testState.emails[0].to).toBe(order.email);
    expect(testState.emails[0].text).toContain(`/commande/${order.reference}?t=`);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paymentReminderCount).toBe(1);
  });

  it("relance par e-mail réservée à l'admin", async () => {
    const res = await act(jsonRequest("/api/abandoned/1", { kind: "cart", action: "email" }), params({ id: "1" }));
    expect(res.status).toBe(401);
  });
});
