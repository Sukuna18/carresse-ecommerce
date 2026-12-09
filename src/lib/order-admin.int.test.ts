import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../tests/factories";
import { flushAfter, jsonRequest, readJson, testState } from "../../tests/helpers";
import { POST as placeOrder } from "@/app/api/storefront/orders/route";
import { applyOrderAction } from "./order-admin";

async function order(extra: Record<string, unknown> = {}) {
  await setShopSettings();
  const product = await createProduct({ price: 10000 });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], extra)));
  expect(res.status).toBe(201);
  return (await readJson<{ order: { id: number } }>(res)).order.id;
}

const load = (id: number) => prisma.order.findUniqueOrThrow({ where: { id } });
const logs = (id: number, action: string) => prisma.auditLog.findMany({ where: { entite: "Order", entiteId: id, action } });

describe("applyOrderAction — paiement", () => {
  it("payée : paidAt, statut confirmé, historique, facture (rappel sans e-mail configuré) ; une seule fois", async () => {
    const id = await order();
    expect(await applyOrderAction(id, "paid", { author: "Awa" })).toBe(true);
    const saved = await load(id);
    expect(saved.paymentStatus).toBe("paid");
    expect(saved.paidAt).not.toBeNull();
    expect(saved.status).toBe("CONFIRMED");
    expect((await logs(id, "PAYMENT"))[0].details).toContain("par Awa");
    await flushAfter();
    expect(await logs(id, "RECEIPT")).toHaveLength(1);

    // Double clic : rien de plus.
    expect(await applyOrderAction(id, "paid")).toBe(false);
    expect(await logs(id, "PAYMENT")).toHaveLength(1);
  });

  it("payée : la facture part par e-mail quand l'envoi est configuré", async () => {
    testState.emailConfigured = true;
    const id = await order();
    await applyOrderAction(id, "paid");
    await flushAfter();
    expect(testState.emails.some((mail) => mail.subject.toLowerCase().includes("facture"))).toBe(true);
  });

  it("payée lève l'alerte « paiement non reçu »", async () => {
    const id = await order();
    expect(await applyOrderAction(id, "alert-payment-missing")).toBe(true);
    expect((await load(id)).alertType).toBe("payment_missing");
    await applyOrderAction(id, "paid");
    expect((await load(id)).alertType).toBeNull();
  });

  it("non payée : repasse en attente", async () => {
    const id = await order();
    await applyOrderAction(id, "paid");
    expect(await applyOrderAction(id, "unpaid")).toBe(true);
    const saved = await load(id);
    expect(saved.paymentStatus).toBe("pending");
    expect(saved.paidAt).toBeNull();
    expect(saved.status).toBe("PENDING");
    expect(await applyOrderAction(id, "unpaid")).toBe(false);
  });
});

describe("applyOrderAction — livraison", () => {
  it("livraison refusée tant que la commande n'est pas payée", async () => {
    const id = await order();
    expect(await applyOrderAction(id, "delivered")).toBe("Marque d'abord la commande comme payée.");
    expect(await applyOrderAction(id, "shipped")).toBe("Marque d'abord la commande comme payée.");
    expect((await load(id)).status).toBe("PENDING");
  });

  it("en livraison → livrée (alertes levées) → non livrée", async () => {
    const id = await order();
    await applyOrderAction(id, "paid");
    expect(await applyOrderAction(id, "shipped")).toBe(true);
    expect((await load(id)).status).toBe("SHIPPED");
    await applyOrderAction(id, "alert-delay", { message: "Demain matin" });
    expect(await applyOrderAction(id, "delivered")).toBe(true);
    let saved = await load(id);
    expect(saved.status).toBe("DELIVERED");
    expect(saved.alertType).toBeNull();
    expect(await applyOrderAction(id, "undelivered")).toBe(true);
    saved = await load(id);
    expect(saved.status).toBe("CONFIRMED");
  });
});

describe("applyOrderAction — annuler / rétablir", () => {
  it("annuler libère le code promo, rétablir le reprend ; gardé contre le double clic", async () => {
    const promo = await prisma.promoCode.create({ data: { code: "BIENVENUE", type: "fixed", value: 1000, maxUses: 5 } });
    const id = await order({ promoCodeId: promo.id });
    expect((await prisma.promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount).toBe(1);

    expect(await applyOrderAction(id, "cancel")).toBe(true);
    expect((await load(id)).status).toBe("CANCELLED");
    expect((await prisma.promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount).toBe(0);
    expect(await applyOrderAction(id, "cancel")).toBe(false);
    expect((await prisma.promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount).toBe(0);

    expect(await applyOrderAction(id, "restore")).toBe(true);
    expect((await load(id)).status).toBe("PENDING");
    expect((await prisma.promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount).toBe(1);
    expect(await applyOrderAction(id, "restore")).toBe(false);
  });

  it("une commande annulée ne peut pas être payée ; payée puis annulée → note de remboursement", async () => {
    const id = await order();
    await applyOrderAction(id, "paid");
    await applyOrderAction(id, "cancel");
    expect((await logs(id, "STATUS")).some((log) => log.details?.includes("remboursement"))).toBe(true);
    expect(await applyOrderAction(id, "unpaid")).toBe(false);
    // Rétablie payée : confirmée.
    await applyOrderAction(id, "restore");
    expect((await load(id)).status).toBe("CONFIRMED");
  });

  it("onlyIf : condition en plus dans la même mise à jour", async () => {
    const id = await order();
    expect(await applyOrderAction(id, "cancel", { onlyIf: { paymentStatus: "paid" } })).toBe(false);
    expect((await load(id)).status).toBe("PENDING");
  });
});

describe("applyOrderAction — archives et alertes", () => {
  it("archiver / désarchiver", async () => {
    const id = await order();
    expect(await applyOrderAction(id, "archive")).toBe(true);
    expect((await load(id)).archivedAt).not.toBeNull();
    expect(await applyOrderAction(id, "archive")).toBe(false);
    expect(await applyOrderAction(id, "unarchive")).toBe(true);
    expect((await load(id)).archivedAt).toBeNull();
  });

  it("alerte : message coupé à 200 caractères, historique, e-mail au client si configuré", async () => {
    testState.emailConfigured = true;
    const id = await order();
    expect(await applyOrderAction(id, "alert-unreachable", { message: "x".repeat(300) })).toBe(true);
    const saved = await load(id);
    expect(saved.alertType).toBe("unreachable");
    expect(saved.alertMessage).toHaveLength(200);
    expect(saved.alertAt).not.toBeNull();
    expect(await logs(id, "ALERT_UNREACHABLE")).toHaveLength(1);
    await flushAfter();
    const mail = testState.emails.find((entry) => entry.subject.includes("n'arrive pas à vous joindre"));
    expect(mail?.to).toBe("awa@test.local");
    expect(mail?.text).toContain("/commande/");
  });

  it("alerte sans e-mail configuré : notée dans l'historique, rien n'est envoyé", async () => {
    const id = await order();
    await applyOrderAction(id, "alert-wrong-phone");
    await flushAfter();
    expect(testState.emails).toHaveLength(0);
    expect((await logs(id, "ALERT_EMAIL"))[0].details).toContain("pas envoyée par e-mail");
  });

  it("« paiement non reçu » refusé sur une commande payée ; pas d'alerte sur une commande livrée ; lever l'alerte", async () => {
    const id = await order();
    await applyOrderAction(id, "paid");
    expect(await applyOrderAction(id, "alert-payment-missing")).toBe("Cette commande est déjà marquée payée.");
    await applyOrderAction(id, "alert-delay");
    expect(await applyOrderAction(id, "clear-alert")).toBe(true);
    expect((await load(id)).alertType).toBeNull();
    expect(await applyOrderAction(id, "clear-alert")).toBe(false);
    await applyOrderAction(id, "delivered");
    expect(await applyOrderAction(id, "alert-delay")).toBe(false);
  });
});
