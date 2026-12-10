import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../tests/factories";
import { jsonRequest, loginAsAdmin, params, readJson, request } from "../../tests/helpers";
import { POST as placeOrder } from "@/app/api/storefront/orders/route";
import { GET as getOrder } from "@/app/api/storefront/orders/[id]/route";
import { POST as createShipment } from "@/app/api/logistics/shipments/route";
import { PATCH as updateShipment } from "@/app/api/logistics/shipments/[id]/route";
import { GET as logistics } from "@/app/api/logistics/route";
import { applyOrderAction } from "./order-admin";

type Placed = { order: { id: number; reference: string }; accessToken: string };

async function place(paiement = "wave") {
  await setShopSettings();
  const product = await createProduct({ price: 10000 });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement })));
  expect(res.status).toBe(201);
  return readJson<Placed>(res);
}

const livreur = () => prisma.livreur.create({ data: { nom: "Moussa", telephone: "770000000", zones: ["Dakar"] } });
const isFree = async (id: number) => (await prisma.livreur.findUniqueOrThrow({ where: { id } })).disponible;

describe("paiement à la livraison", () => {
  it("préparée, expédiée et livrée sans être payée ; livrée ≠ payée, l'argent reçu se confirme à part", async () => {
    const { order } = await place("cash");
    await loginAsAdmin();
    // Dans « Préparation » de la logistique tout de suite.
    const prep = await readJson<{ toPrep: { id: number }[] }>(await logistics(request("/api/logistics")));
    expect(prep.toPrep.map((o) => o.id)).toContain(order.id);

    expect(await applyOrderAction(order.id, "shipped")).toBe(true);
    expect(await applyOrderAction(order.id, "delivered")).toBe(true);
    let saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.status).toBe("DELIVERED");
    expect(saved.paymentStatus).toBe("pending");
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entite: "Order", entiteId: order.id, action: "STATUS" }, orderBy: { id: "desc" } });
    expect(log.details).toContain("paiement à encaisser");

    expect(await applyOrderAction(order.id, "paid")).toBe(true);
    saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.paymentStatus).toBe("paid");
    expect(saved.status).toBe("DELIVERED");
  });

  it("les autres moyens de paiement attendent toujours d'être payés pour partir", async () => {
    const { order } = await place("wave");
    expect(await applyOrderAction(order.id, "shipped")).toBe("Marque d'abord la commande comme payée.");
    await loginAsAdmin();
    const prep = await readJson<{ toPrep: { id: number }[] }>(await logistics(request("/api/logistics")));
    expect(prep.toPrep.map((o) => o.id)).not.toContain(order.id);
  });
});

describe("disponibilité automatique des livreurs", () => {
  it("occupé dès qu'une livraison lui est confiée, disponible quand il n'en a plus", async () => {
    const a = await place("cash");
    const b = await place("cash");
    const moussa = await livreur();
    await loginAsAdmin();

    const s1 = await readJson<{ id: number }>(await createShipment(jsonRequest("/api/logistics/shipments", { orderId: a.order.id, livreurId: moussa.id })));
    const s2 = await readJson<{ id: number }>(await createShipment(jsonRequest("/api/logistics/shipments", { orderId: b.order.id, livreurId: moussa.id })));
    expect(await isFree(moussa.id)).toBe(false);

    // Une livrée, l'autre encore en cours : toujours occupé.
    await updateShipment(jsonRequest(`/api/logistics/shipments/${s1.id}`, { status: "delivered" }, "PATCH"), params({ id: String(s1.id) }));
    expect(await isFree(moussa.id)).toBe(false);

    // La dernière livrée depuis la fiche commande : disponible.
    expect(await applyOrderAction(b.order.id, "delivered")).toBe(true);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id: s2.id } })).status).toBe("delivered");
    expect(await isFree(moussa.id)).toBe(true);
  });

  it("changer de livreur libère l'ancien ; annuler la commande libère le livreur", async () => {
    const { order } = await place("cash");
    const moussa = await livreur();
    const fatou = await prisma.livreur.create({ data: { nom: "Fatou", telephone: "780000000", zones: [] } });
    await loginAsAdmin();
    const s = await readJson<{ id: number }>(await createShipment(jsonRequest("/api/logistics/shipments", { orderId: order.id, livreurId: moussa.id })));
    await updateShipment(jsonRequest(`/api/logistics/shipments/${s.id}`, { livreurId: fatou.id }, "PATCH"), params({ id: String(s.id) }));
    expect(await isFree(moussa.id)).toBe(true);
    expect(await isFree(fatou.id)).toBe(false);

    expect(await applyOrderAction(order.id, "cancel")).toBe(true);
    expect(await isFree(fatou.id)).toBe(true);
  });

  it("un colis récupéré par le livreur ne fait pas passer une commande non payée en « paiement confirmé »", async () => {
    const { order } = await place("cash");
    await loginAsAdmin();
    const s = await readJson<{ id: number }>(await createShipment(jsonRequest("/api/logistics/shipments", { orderId: order.id })));
    await updateShipment(jsonRequest(`/api/logistics/shipments/${s.id}`, { status: "picked_up" }, "PATCH"), params({ id: String(s.id) }));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING");
  });
});

describe("liens de suivi : informations personnelles protégées", () => {
  it("sans le lien signé : ni coordonnées, ni référence de transaction, ni champs internes", async () => {
    const { order, accessToken } = await place("wave");
    await prisma.order.update({ where: { id: order.id }, data: { paymentProofRef: "TX-123", paymentRef: "pi_123", alertMessage: "Rappel au 77…" } });

    const limited = (await readJson<{ order: Record<string, unknown> }>(await getOrder(request(`/api/storefront/orders/${order.reference}`), params({ id: order.reference })))).order;
    expect(limited.access).toBe("limited");
    expect(limited.telephone).toBe("");
    expect(limited.email).toBe("");
    expect(limited.paymentProofRef).toBeNull();
    expect(limited.alertMessage).toBeNull();
    for (const key of ["paymentRef", "customerId", "paymentProofUrl", "archivedAt", "paymentReminderCount"]) expect(limited).not.toHaveProperty(key);

    const full = (await readJson<{ order: Record<string, unknown> }>(await getOrder(request(`/api/storefront/orders/${order.reference}?t=${accessToken}`), params({ id: order.reference })))).order;
    expect(full.access).toBe("full");
    expect(full.paymentProofRef).toBe("TX-123");
    expect(full).not.toHaveProperty("paymentRef");

    // Un jeton d'une autre commande ou modifié ne donne rien de plus.
    const forged = (await readJson<{ order: Record<string, unknown> }>(await getOrder(request(`/api/storefront/orders/${order.reference}?t=${accessToken}x`), params({ id: order.reference })))).order;
    expect(forged.access).toBe("limited");
  });
});
