import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../tests/factories";
import { flushAfter, jsonRequest, loginAsAdmin, params, readJson, request, testState } from "../../../../tests/helpers";
import { POST as placeOrder } from "../storefront/orders/route";
import { GET as trackOrder } from "../storefront/orders/[id]/route";
import { GET as listOrders } from "./route";
import { POST as bulk } from "./bulk/route";
import { GET as getOrder, PATCH } from "./[id]/route";
import { POST as createOrder } from "./new/route";
import { GET as findCustomers } from "./customers/route";
import { GET as exportOrders } from "./export/route";

type Listed = { results: { id: number; archivedAt: string | null }[]; total_elements: number; search?: boolean };

async function order(extra: Record<string, unknown> = {}) {
  await setShopSettings();
  const product = await createProduct({ price: 10000 });
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], extra)));
  return (await readJson<{ order: { id: number; reference: string; number: number }; accessToken: string }>(res));
}

describe("liste admin des commandes", () => {
  it("refusée sans session admin", async () => {
    expect((await listOrders(request("/api/orders"))).status).toBe(401);
  });

  it("par défaut sans les archivées ; recherche (archives comprises) ; archives paginées avec total", async () => {
    const a = (await order()).order.id;
    const b = (await order({ prenom: "Mariama", telephone: "+221 70 555 44 33" })).order.id;
    await prisma.order.update({ where: { id: b }, data: { archivedAt: new Date() } });
    await loginAsAdmin();

    const main = await readJson<Listed>(await listOrders(request("/api/orders")));
    expect(main.results.map((o) => o.id)).toEqual([a]);

    // Par numéro (format différent), par prénom : l'archivée est trouvée.
    for (const q of ["705554433", "mariama"]) {
      const found = await readJson<Listed>(await listOrders(request(`/api/orders?q=${q}`)));
      expect(found.results.map((o) => o.id)).toEqual([b]);
    }

    const archived = await readJson<Listed>(await listOrders(request("/api/orders?archived=1&limit=1")));
    expect(archived.results.map((o) => o.id)).toEqual([b]);
    expect(archived.total_elements).toBe(1);
  });
});

describe("actions groupées", () => {
  it("payée en masse : chaque commande une fois, factures ; livrée refusée pour les non payées (compteur unpaid)", async () => {
    const a = (await order()).order.id;
    const b = (await order()).order.id;
    await loginAsAdmin();

    let res = await bulk(jsonRequest("/api/orders/bulk", { ids: [a], action: "paid" }));
    expect(await readJson(res)).toEqual({ updated: 1, failed: 0, unpaid: 0 });

    res = await bulk(jsonRequest("/api/orders/bulk", { ids: [a, b], action: "delivered" }));
    expect(await readJson(res)).toEqual({ updated: 1, failed: 0, unpaid: 1 });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: a } })).status).toBe("DELIVERED");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: b } })).status).toBe("PENDING");
    await flushAfter();
    expect(await prisma.auditLog.count({ where: { entiteId: a, action: "RECEIPT" } })).toBe(1);
  });

  it("payée en masse d'une commande PayPal : les frais PayPal restent dans le total, une seule facture", async () => {
    const a = (await order()).order.id;
    const before = await prisma.order.findUniqueOrThrow({ where: { id: a } });
    // Commande passée en PayPal (frais de 500 compris dans le total).
    await prisma.order.update({ where: { id: a }, data: { paiement: "paypal", paymentFee: 500, total: Number(before.total) + 500 } });
    await loginAsAdmin();
    expect(await readJson(await bulk(jsonRequest("/api/orders/bulk", { ids: [a], action: "paid" })))).toEqual({ updated: 1, failed: 0, unpaid: 0 });
    expect(await readJson(await bulk(jsonRequest("/api/orders/bulk", { ids: [a], action: "paid" })))).toEqual({ updated: 0, failed: 0, unpaid: 0 });
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: a } });
    expect(saved.paymentStatus).toBe("paid");
    expect(Number(saved.paymentFee)).toBe(500);
    expect(Number(saved.total)).toBe(Number(before.total) + 500);
    await flushAfter();
    expect(await prisma.auditLog.count({ where: { entiteId: a, action: "RECEIPT" } })).toBe(1);
  });

  it("archiver, annuler ; ancien format « status » accepté ; action inconnue refusée", async () => {
    const a = (await order()).order.id;
    const b = (await order()).order.id;
    await loginAsAdmin();
    expect(await readJson(await bulk(jsonRequest("/api/orders/bulk", { ids: [a, b], action: "archive" })))).toMatchObject({ updated: 2 });
    expect(await readJson(await bulk(jsonRequest("/api/orders/bulk", { ids: [a], status: "CANCELLED" })))).toMatchObject({ updated: 1 });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: a } })).status).toBe("CANCELLED");
    expect((await bulk(jsonRequest("/api/orders/bulk", { ids: [a], action: "supprimer" }))).status).toBe(400);
  });

  it("refusées sans session admin", async () => {
    const a = (await order()).order.id;
    expect((await bulk(jsonRequest("/api/orders/bulk", { ids: [a], action: "paid" }))).status).toBe(401);
  });
});

describe("fiche commande", () => {
  it("PATCH action : refus expliqué (409) ; alerte avec message", async () => {
    const { order: placed } = await order();
    await loginAsAdmin();
    let res = await PATCH(jsonRequest(`/api/orders/${placed.id}`, { action: "delivered" }, "PATCH"), params({ id: String(placed.id) }));
    expect(res.status).toBe(409);
    expect((await readJson<{ message: string }>(res)).message).toContain("payée");

    res = await PATCH(jsonRequest(`/api/orders/${placed.id}`, { action: "alert-delay", message: "Demain" }, "PATCH"), params({ id: String(placed.id) }));
    expect(res.status).toBe(200);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
    expect(saved.alertType).toBe("delay");
    expect(saved.alertMessage).toBe("Demain");
  });

  it("ancien format : status CANCELLED annule, puis PENDING rétablit", async () => {
    const { order: placed } = await order();
    await loginAsAdmin();
    await PATCH(jsonRequest(`/api/orders/${placed.id}`, { status: "CANCELLED" }, "PATCH"), params({ id: String(placed.id) }));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("CANCELLED");
    await PATCH(jsonRequest(`/api/orders/${placed.id}`, { status: "PENDING" }, "PATCH"), params({ id: String(placed.id) }));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING");
  });

  it("incidents du client sur toutes ses commandes (même numéro) et nombre de commandes", async () => {
    const first = (await order()).order;
    const second = (await order({ email: "autre@test.local" })).order;
    await loginAsAdmin();
    await PATCH(jsonRequest(`/api/orders/${first.id}`, { action: "alert-unreachable" }, "PATCH"), params({ id: String(first.id) }));
    await PATCH(jsonRequest(`/api/orders/${second.id}`, { action: "alert-delay" }, "PATCH"), params({ id: String(second.id) }));

    const detail = await readJson<{ customerOrdersCount: number; customerIncidents: number; customerIncidentList: { order: { id: number } }[] }>(
      await getOrder(request(`/api/orders/${second.id}`), params({ id: String(second.id) })),
    );
    expect(detail.customerOrdersCount).toBe(2);
    // Un retard n'est pas un incident du client ; « injoignable » sur son autre commande, oui.
    expect(detail.customerIncidents).toBe(1);
    expect(detail.customerIncidentList[0].order.id).toBe(first.id);
  });
});

describe("alertes sur le suivi du client", () => {
  it("le suivi montre l'alerte et son message, puis plus rien une fois levée", async () => {
    const { order: placed, accessToken } = await order();
    await loginAsAdmin();
    await PATCH(jsonRequest(`/api/orders/${placed.id}`, { action: "alert-wrong-phone", message: "Le 77 ne répond pas" }, "PATCH"), params({ id: String(placed.id) }));

    testState.cookies.clear();
    const track = async () =>
      (await readJson<{ order: { alertType: string | null; alertMessage: string | null } }>(
        await trackOrder(request(`/api/storefront/orders/${placed.reference}?t=${accessToken}`), params({ id: placed.reference })),
      )).order;
    expect(await track()).toMatchObject({ alertType: "wrong_phone", alertMessage: "Le 77 ne répond pas" });

    await loginAsAdmin();
    await PATCH(jsonRequest(`/api/orders/${placed.id}`, { action: "clear-alert" }, "PATCH"), params({ id: String(placed.id) }));
    testState.cookies.clear();
    expect(await track()).toMatchObject({ alertType: null, alertMessage: null });
  });
});

describe("nouvelle commande saisie par l'admin", () => {
  it("prix depuis la base, remise plafonnée, e-mail facultatif, source admin, client enregistré", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 8000, colors: ["Noir", "Rouge"] });
    await loginAsAdmin();
    const res = await createOrder(
      jsonRequest("/api/orders/new", {
        prenom: "Fatou",
        telephone: "77 000 11 22",
        adresse: "Sacré-Cœur",
        ville: "Dakar",
        livraison: "dakar",
        paiement: "wave",
        discount: 50_000,
        items: [{ productId: product.id, quantity: 2, selectedOptions: { Couleur: "Rouge" }, price: 1 }],
      }),
    );
    expect(res.status).toBe(201);
    const { order: created } = await readJson<{ order: { id: number; reference: string } }>(res);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: created.id }, include: { items: true } });
    expect(saved.source).toBe("admin");
    expect(Number(saved.subtotal)).toBe(16000);
    expect(Number(saved.discount)).toBe(16000);
    // Remise plafonnée au sous-total ; la livraison de la zone (Dakar, 2 000) reste due.
    expect(Number(saved.shipping)).toBe(2000);
    expect(saved.livraison).toBe("Dakar");
    expect(Number(saved.total)).toBe(2000);
    expect(saved.email).toBe("");
    expect(saved.items[0].selectedOptions).toEqual({ Couleur: "Rouge" });
    expect(saved.paymentStatus).toBe("pending");
    expect(await prisma.customerProfile.count()).toBe(1);
  });

  it("envoi par GP : pays de livraison enregistré, transport non encaissé", async () => {
    await setShopSettings({ deliveryMode: "courier" });
    const product = await createProduct({ price: 8000 });
    await loginAsAdmin();
    const res = await createOrder(
      jsonRequest("/api/orders/new", {
        prenom: "Awa",
        telephone: "+33 6 12 34 56 78",
        adresse: "12 rue de Paris",
        ville: "Lyon",
        country: "France",
        livraison: "gp",
        paiement: "wave",
        items: [{ productId: product.id, quantity: 1 }],
      }),
    );
    expect(res.status).toBe(201);
    const { order: created } = await readJson<{ order: { id: number } }>(res);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: created.id } });
    expect(saved.livraison).toBe("Envoi par GP (international)");
    expect(saved.country).toBe("France");
    expect(Number(saved.shipping)).toBe(0);
    expect(Number(saved.total)).toBe(8000);
    expect(saved.gpMode).toBe("shop");

    // La boutique a trouvé un GP : enregistré avec le prix convenu (pour mémoire, hors total).
    const bad = await PATCH(jsonRequest(`/api/orders/${created.id}`, { gp: { phone: "12" } }, "PATCH"), params({ id: String(created.id) }));
    expect(bad.status).toBe(400);
    const res2 = await PATCH(
      jsonRequest(`/api/orders/${created.id}`, { gp: { name: "Moussa GP Paris", phone: "+33 6 12 34 56 78", agreedPrice: 15000 } }, "PATCH"),
      params({ id: String(created.id) }),
    );
    expect(res2.status).toBe(200);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: created.id } });
    expect(after).toMatchObject({ gpPhone: "+33612345678", gpName: "Moussa GP Paris", gpAgreedPrice: 15000 });
    expect(Number(after.total)).toBe(8000);
  });

  it("déjà payée : marquée payée et confirmée tout de suite (facture) ; options obligatoires vérifiées", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 5000, colors: ["Noir"] });
    await loginAsAdmin();
    const base = { prenom: "Fatou", telephone: "770001122", adresse: "Rue 1", ville: "Dakar", livraison: "dakar", paiement: "wave" };
    const missing = await createOrder(jsonRequest("/api/orders/new", { ...base, items: [{ productId: product.id, quantity: 1 }] }));
    expect(missing.status).toBe(400);
    expect((await readJson<{ message: string }>(missing)).message).toContain("Couleur");

    const res = await createOrder(jsonRequest("/api/orders/new", { ...base, paid: true, items: [{ productId: product.id, quantity: 1, selectedOptions: { Couleur: "Noir" } }] }));
    const { order: created } = await readJson<{ order: { id: number } }>(res);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: created.id } });
    expect(saved.paymentStatus).toBe("paid");
    expect(saved.status).toBe("CONFIRMED");
    await flushAfter();
    expect(await prisma.auditLog.count({ where: { entiteId: created.id, action: "RECEIPT" } })).toBe(1);
  });

  it("pas de paiement à la livraison ; carte refusée sans Stripe ; sans session : 401", async () => {
    await setShopSettings();
    const product = await createProduct();
    const body = { prenom: "A", telephone: "770001122", adresse: "Rue 1", ville: "Dakar", livraison: "dakar", items: [{ productId: product.id, quantity: 1 }] };
    expect((await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "wave" }))).status).toBe(401);
    await loginAsAdmin();
    expect((await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "livraison" }))).status).toBe(400);
    expect((await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "card" }))).status).toBe(400);
  });

  it("frais PayPal : ajoutés si le client paiera par PayPal, jamais sur une commande déjà payée ; option de livraison inconnue refusée", async () => {
    vi.stubEnv("PAYPAL_CLIENT_ID", "client-test");
    vi.stubEnv("PAYPAL_CLIENT_SECRET", "secret-test");
    try {
      await setShopSettings({ paypalFeePercent: 4, paypalFeeFixed: 100 });
      const product = await createProduct({ price: 10000 });
      await loginAsAdmin();
      const body = { prenom: "A", telephone: "770001122", adresse: "Rue 1", ville: "Dakar", livraison: "dakar", items: [{ productId: product.id, quantity: 1 }] };

      const toPay = await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "paypal" }));
      expect(toPay.status).toBe(201);
      const unpaid = await prisma.order.findUniqueOrThrow({ where: { id: (await readJson<{ order: { id: number } }>(toPay)).order.id } });
      // (10 000 + 2 000 de livraison) × 4 % + 100 = 580
      expect(Number(unpaid.paymentFee)).toBe(580);
      expect(Number(unpaid.total)).toBe(12580);

      const already = await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "paypal", paid: true }));
      const paidOrder = await prisma.order.findUniqueOrThrow({ where: { id: (await readJson<{ order: { id: number } }>(already)).order.id } });
      expect(Number(paidOrder.paymentFee)).toBe(0);
      expect(Number(paidOrder.total)).toBe(12000);
      expect(paidOrder.paymentStatus).toBe("paid");

      expect((await createOrder(jsonRequest("/api/orders/new", { ...body, paiement: "wave", livraison: "lune" }))).status).toBe(400);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("recherche d'un client déjà venu : un résultat par numéro, avec sa dernière adresse", async () => {
    await order({ adresse: "Ancienne adresse" });
    await order({ adresse: "Nouvelle adresse" });
    await loginAsAdmin();
    const { results } = await readJson<{ results: { adresse: string }[] }>(await findCustomers(request("/api/orders/customers?q=77 123")));
    expect(results).toHaveLength(1);
    expect(results[0].adresse).toBe("Nouvelle adresse");
  });
});

describe("export CSV", () => {
  it("une ligne par commande, accents (BOM), séparateur « ; », archivées seulement sur demande, pas de formule", async () => {
    const a = (await order({ prenom: "=HYPERLINK(1)" })).order;
    const b = (await order()).order;
    await prisma.order.update({ where: { id: b.id }, data: { archivedAt: new Date() } });
    await loginAsAdmin();

    let res = await exportOrders(request("/api/orders/export"));
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("commandes-");
    const bytes = new Uint8Array(await res.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    let csv = await res.text();
    if (csv.charCodeAt(0) !== 0xfeff) csv = `\uFEFF${csv}`;
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0].split(";").slice(0, 2)).toEqual(["N°", "Référence"]);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(a.reference);
    const aNumber = (await prisma.order.findUniqueOrThrow({ where: { id: a.id } })).number;
    expect(lines[1].split(";")[0]).toBe(String(aNumber));
    expect(lines[1]).toContain("'=HYPERLINK(1)");

    res = await exportOrders(request("/api/orders/export?archived=1"));
    csv = await res.text();
    expect(csv.slice(1).split("\r\n")).toHaveLength(3);
  });

  it("refusé sans session admin", async () => {
    expect((await exportOrders(request("/api/orders/export"))).status).toBe(401);
  });
});

describe("numéro de commande (#1, #2…)", () => {
  it("numéros qui se suivent, renvoyés à la commande et dans l'e-mail de confirmation", async () => {
    testState.emailConfigured = true;
    const first = (await order()).order;
    const second = (await order()).order;
    expect(first.number).toBeGreaterThan(0);
    expect(second.number).toBe(first.number + 1);
    await flushAfter();
    expect(testState.emails.some((e) => e.subject.includes(`#${second.number}`) && e.text?.includes(`#${second.number}`))).toBe(true);
    expect(testState.emails.some((e) => e.subject.includes(second.reference))).toBe(false);
  });

  it("la recherche « 27 » ou « #27 » trouve la commande par son numéro", async () => {
    const target = (await order()).order;
    await order();
    await loginAsAdmin();
    for (const q of [String(target.number), `%23${target.number}`]) {
      const found = await readJson<Listed>(await listOrders(request(`/api/orders?q=${q}`)));
      expect(found.results.map((o) => o.id)).toContain(target.id);
    }
  });
});
