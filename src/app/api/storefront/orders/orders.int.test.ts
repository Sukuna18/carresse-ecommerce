import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { flushAfter, jsonRequest, params, readJson, request } from "../../../../../tests/helpers";
import { POST } from "./route";
import { GET as getOrder } from "./[id]/route";

type Created = { order: { id: number; reference: string; subtotal: string; shipping: string; total: string; shippingWeight: string; customerId: number | null }; accessToken: string };

describe("passer une commande", () => {
  it("prix et livraison de la zone calculés par le serveur, jamais par le navigateur", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 8000 });
    const body = orderBody([{ productId: product.id, quantity: 2 }], { livraison: "banlieue" });
    // Un navigateur malveillant ne peut pas imposer son prix.
    (body.items[0] as Record<string, unknown>).price = 1;
    const res = await POST(jsonRequest("/api/storefront/orders", body));
    expect(res.status).toBe(201);
    const { order, accessToken } = await readJson<Created & { order: { livraison: string } }>(res);
    expect(Number(order.subtotal)).toBe(16000);
    expect(Number(order.shipping)).toBe(3000);
    expect(Number(order.total)).toBe(19000);
    expect(order.livraison).toBe("Banlieue");
    expect(order.customerId).toBeNull(); // sans compte
    expect(accessToken).toMatch(/\./);
  });

  it("téléphone contrôlé pour son pays et enregistré au format international", async () => {
    await setShopSettings();
    const product = await createProduct();
    const bad = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone: "57 123 45 67" })));
    expect(bad.status).toBe(400);
    expect((await readJson<{ message: string }>(bad)).message).toMatch(/téléphone invalide/i);
    const fr = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone: "+33 6 12 34 56 78" })));
    expect(fr.status).toBe(201);
    const { order } = await readJson<Created>(fr);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).telephone).toBe("+33612345678");
  });

  it("zone inconnue refusée", async () => {
    await setShopSettings();
    const product = await createProduct();
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "lune" })));
    expect(res.status).toBe(400);
  });

  it("livraison sur WhatsApp : le site n'encaisse que les produits", async () => {
    await setShopSettings({ deliveryMode: "whatsapp" });
    const product = await createProduct({ price: 5000 });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "regions" })));
    const { order } = await readJson<Created & { order: { livraison: string } }>(res);
    expect(order.livraison).toBe("Régions");
    expect(Number(order.shipping)).toBe(0);
    expect(Number(order.total)).toBe(5000);
  });

  it("avec un livreur : prix jamais encaissé ; son propre livreur sans adresse, celui de la boutique avec", async () => {
    await setShopSettings({ deliveryMode: "courier" });
    const product = await createProduct({ price: 5000 });
    const own = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "mon-livreur", adresse: "", ville: "" })));
    expect(own.status).toBe(201);
    const { order } = await readJson<Created & { order: { livraison: string; adresse: string } }>(own);
    expect(order.livraison).toBe("J'envoie mon livreur");
    expect(order.adresse).toBe("Récupérée par le livreur du client");
    expect(Number(order.shipping)).toBe(0);
    expect(Number(order.total)).toBe(5000);

    const missing = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "livreur-boutique", adresse: "", telephone: "+221 77 999 88 77" })));
    expect(missing.status).toBe(400);
    const shop = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "livreur-boutique", telephone: "+221 77 999 88 76" })));
    const placed = await readJson<Created & { order: { livraison: string; adresse: string } }>(shop);
    expect(placed.order.livraison).toBe("La boutique m'envoie un livreur");
    expect(placed.order.adresse).toBe("Rue 10");
    expect(Number(placed.order.shipping)).toBe(0);
  });

  it("envoi par GP (international) : adresse et pays demandés, transport jamais encaissé", async () => {
    await setShopSettings({ deliveryMode: "courier" });
    const product = await createProduct({ price: 5000 });
    const noCountry = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "gp", country: "", telephone: "+33 6 12 34 56 78" })));
    expect(noCountry.status).toBe(400);
    expect((await readJson<{ message: string }>(noCountry)).message).toMatch(/pays/);
    const res = await POST(
      jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "gp", adresse: "12 rue de Paris", ville: "Lyon", country: "France", telephone: "+33 6 12 34 56 79" })),
    );
    expect(res.status).toBe(201);
    const { order } = await readJson<Created & { order: { livraison: string; country: string; adresse: string } }>(res);
    expect(order.livraison).toBe("Envoi par GP (international)");
    expect(order.country).toBe("France");
    expect(order.adresse).toBe("12 rue de Paris");
    expect(Number(order.shipping)).toBe(0);
    expect(Number(order.total)).toBe(5000);
    // Sans choix : « Trouvez-moi un GP », aucun numéro de GP.
    expect(await prisma.order.findUniqueOrThrow({ where: { id: (order as unknown as { id: number }).id } })).toMatchObject({ gpMode: "shop", gpPhone: null });
  });

  it("GP : « J'ai déjà mon GP » demande son numéro (vérifié, au format international), sans frais", async () => {
    await setShopSettings({ deliveryMode: "courier" });
    const product = await createProduct({ price: 5000 });
    const gpOrder = (extra: Record<string, unknown>) =>
      POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { livraison: "gp", adresse: "Rue 1", ville: "Paris", country: "France", ...extra })));
    const missing = await gpOrder({ gpMode: "own", gpPhone: "", telephone: "+33 6 12 34 56 70" });
    expect(missing.status).toBe(400);
    expect((await readJson<{ message: string }>(missing)).message).toBe("Indiquez le numéro de votre GP.");
    expect((await gpOrder({ gpMode: "own", gpPhone: "12", telephone: "+33 6 12 34 56 71" })).status).toBe(400);

    const ok = await gpOrder({ gpMode: "own", gpPhone: "77 123 45 67", gpName: "Moussa GP Paris", telephone: "+33 6 12 34 56 72" });
    expect(ok.status).toBe(201);
    const { order } = await readJson<{ order: { id: number; total: string } }>(ok);
    expect(Number(order.total)).toBe(5000);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ gpMode: "own", gpPhone: "+221771234567", gpName: "Moussa GP Paris" });

    // « Trouvez-moi un GP » : un numéro envoyé quand même n'est pas gardé.
    const shop = await gpOrder({ gpMode: "shop", gpPhone: "77 123 45 67", telephone: "+33 6 12 34 56 73" });
    const placed = await readJson<{ order: { id: number } }>(shop);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: placed.order.id } })).toMatchObject({ gpMode: "shop", gpPhone: null });
  });

  it("au kilo sans le module import : ramené aux zones", async () => {
    await setShopSettings({ deliveryMode: "per_kg" });
    const product = await createProduct({ price: 5000, weight: 2 });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
    const { order } = await readJson<Created>(res);
    expect(Number(order.shipping)).toBe(2000);
    expect(Number(order.shippingWeight)).toBe(0);
  });

  it("Orange Money : proposé seulement une fois configuré", async () => {
    await setShopSettings();
    const product = await createProduct();
    const body = orderBody([{ productId: product.id }], { paiement: "orange_money" });
    expect((await POST(jsonRequest("/api/storefront/orders", body))).status).toBe(400);
    await setShopSettings({ orangeMoneyNumber: "77 000 00 00" });
    expect((await POST(jsonRequest("/api/storefront/orders", body))).status).toBe(201);
  });

  it("Wave non configuré : refusé", async () => {
    await setShopSettings({ waveUrl: null });
    const product = await createProduct();
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])))).status).toBe(400);
  });

  it("refuse une commande sans le choix de couleur", async () => {
    await setShopSettings();
    const product = await createProduct({ colors: ["Noir", "Rouge"] });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
    expect(res.status).toBe(400);
    expect((await readJson(res)).message).toContain("Couleur");
    const ok = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id, selectedOptions: { Couleur: "Rouge" } }])));
    expect(ok.status).toBe(201);
  });

  it("refuse une couleur qui n'existe pas et un produit masqué", async () => {
    await setShopSettings();
    const product = await createProduct({ colors: ["Noir"] });
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id, selectedOptions: { Couleur: "Or" } }])))).status).toBe(400);
    const hidden = await createProduct({ disabled: true });
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: hidden.id }])))).status).toBe(409);
  });

  it("paiement à la livraison refusé une fois désactivé ; la carte est refusée tant que Stripe n'est pas configuré", async () => {
    await setShopSettings({ cashOnDelivery: false });
    const product = await createProduct();
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "cash" })))).status).toBe(400);
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "card" })))).status).toBe(400);
    expect(await prisma.order.count()).toBe(0);
  });

  it("paiement à la livraison : commande créée non payée, sans frais, total produits + livraison", async () => {
    await setShopSettings({ paypalFeePercent: 5 });
    const product = await createProduct({ price: 10000 });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { paiement: "cash" })));
    expect(res.status).toBe(201);
    const order = await prisma.order.findFirstOrThrow();
    expect(order.paiement).toBe("cash");
    expect(order.paymentStatus).not.toBe("paid");
    expect(Number(order.paymentFee)).toBe(0);
    expect(Number(order.total)).toBe(Number(order.subtotal) + Number(order.shipping));
  });

  it("applique un code promo et compte son utilisation", async () => {
    await setShopSettings();
    const product = await createProduct({ price: 10000, weight: 1 });
    const promo = await prisma.promoCode.create({ data: { code: "DIX", type: "percent", value: 10, active: true, maxUses: 1 } });
    const res = await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { promoCodeId: promo.id })));
    const { order } = await readJson<Created>(res);
    expect(Number(order.total)).toBe(10000 - 1000 + 2000); // + zone Dakar
    expect((await prisma.promoCode.findUnique({ where: { id: promo.id } }))?.usedCount).toBe(1);
    // Épuisé : la seconde commande est refusée.
    expect((await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { promoCodeId: promo.id })))).status).toBe(400);
  });

  it("crée la fiche client et prévient la boutique", async () => {
    await setShopSettings();
    const product = await createProduct();
    await prisma.pushSubscription.create({ data: { endpoint: "https://fcm.googleapis.com/fcm/send/admin", p256dh: "k", auth: "a", userId: 1 } });
    await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
    await flushAfter();
    expect(await prisma.customerProfile.findUnique({ where: { key: "tel:771234567" } })).not.toBeNull();
  });
});

describe("page de suivi", () => {
  it("coordonnées visibles seulement avec le lien signé", async () => {
    await setShopSettings();
    const product = await createProduct();
    const { order, accessToken } = await readJson<Created>(await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))));

    const limited = await readJson<{ order: Record<string, unknown> }>(await getOrder(request(`/api/storefront/orders/${order.reference}`), params({ id: order.reference })));
    expect(limited.order.access).toBe("limited");
    expect(limited.order.adresse).toBe("");
    expect(limited.order.telephone).toBe("");

    const full = await readJson<{ order: Record<string, unknown> }>(
      await getOrder(request(`/api/storefront/orders/${order.reference}?t=${accessToken}`), params({ id: order.reference })),
    );
    expect(full.order.access).toBe("full");
    expect(full.order.adresse).toBe("Rue 10");
    expect(full.order).not.toHaveProperty("paymentProofUrl");
  });

  it("un numéro de commande deviné ne donne rien", async () => {
    await setShopSettings();
    const product = await createProduct();
    const { order } = await readJson<Created>(await POST(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }]))));
    const res = await getOrder(request(`/api/storefront/orders/${order.id}`), params({ id: String(order.id) }));
    expect(res.status).toBe(404);
  });
});
