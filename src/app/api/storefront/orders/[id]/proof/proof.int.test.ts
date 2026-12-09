import { readStoredFile } from "@/lib/storage";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../../../tests/factories";
import { flushAfter, formRequest, jsonRequest, params, readJson, testState } from "../../../../../../../tests/helpers";
import { POST as placeOrder } from "../../route";
import { POST } from "./route";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);

async function waveOrder() {
  await setShopSettings();
  const product = await createProduct();
  const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }])));
  return readJson<{ order: { id: number; reference: string }; accessToken: string }>(res);
}

function proofForm(ref?: string) {
  const form = new FormData();
  form.append("file", new File([png], "recu.png", { type: "image/png" }));
  if (ref) form.append("ref", ref);
  return form;
}

describe("envoi du reçu de paiement mobile money", () => {
  it("avec le lien signé : reçu chiffré, commande « à vérifier », boutique prévenue", async () => {
    const { order, accessToken } = await waveOrder();
    await prisma.pushSubscription.create({ data: { endpoint: "https://fcm.googleapis.com/fcm/send/admin", p256dh: "k", auth: "a", userId: 1 } });
    const res = await POST(formRequest(`/api/storefront/orders/${order.reference}/proof?t=${accessToken}`, proofForm("TX123")), params({ id: order.reference }));
    expect(res.status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paymentDeclaredAt).not.toBeNull();
    expect(saved?.paymentProofRef).toBe("TX123");
    // Stocké sur le serveur, hors de la route publique, et chiffré (le reçu montre le nom et le numéro du client).
    expect(saved?.paymentProofUrl).toMatch(/^local:proofs\/[a-f0-9]+\.bin$/);
    const stored = await readStoredFile(saved!.paymentProofUrl!);
    expect(stored).not.toBeNull();
    expect(stored!.includes(Buffer.from(png))).toBe(false);
    await flushAfter();
    expect(JSON.stringify(testState.pushes)).toContain("Preuve de paiement");
  });

  it("sans le lien signé : refusé", async () => {
    const { order } = await waveOrder();
    const res = await POST(formRequest(`/api/storefront/orders/${order.reference}/proof`, proofForm()), params({ id: order.reference }));
    expect(res.status).toBe(404);
  });

  it("refuse un fichier qui n'est pas une image, et tout envoi après paiement", async () => {
    const { order, accessToken } = await waveOrder();
    const bad = new FormData();
    bad.append("file", new File(["<html>"], "recu.png", { type: "image/png" }));
    expect((await POST(formRequest(`/x?t=${accessToken}`, bad), params({ id: order.reference }))).status).toBe(400);
    await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "paid" } });
    expect((await POST(formRequest(`/x?t=${accessToken}`, proofForm()), params({ id: order.reference }))).status).toBe(409);
  });

  it("commande passée par carte, payée finalement avec Wave : elle passe en Wave (comme nadirbeauty)", async () => {
    const { order, accessToken } = await waveOrder();
    await prisma.order.update({ where: { id: order.id }, data: { paiement: "card" } });
    const form = proofForm();
    form.append("method", "wave");
    const res = await POST(formRequest(`/x?t=${accessToken}`, form), params({ id: order.reference }));
    expect(res.status).toBe(200);
    const saved = await prisma.order.findUnique({ where: { id: order.id } });
    expect(saved?.paiement).toBe("wave");
    expect((await prisma.auditLog.findFirst({ where: { entiteId: order.id, details: { contains: "Mode de paiement changé" } } }))?.details).toContain("Carte bancaire → Wave");
  });

  it("vers Orange Money seulement s'il est configuré", async () => {
    const { order, accessToken } = await waveOrder();
    const form = proofForm();
    form.append("method", "orange_money");
    expect((await POST(formRequest(`/x?t=${accessToken}`, form), params({ id: order.reference }))).status).toBe(400);
    await setShopSettings({ orangeMoneyNumber: "77 000 00 00" });
    const again = proofForm();
    again.append("method", "orange_money");
    expect((await POST(formRequest(`/x?t=${accessToken}`, again), params({ id: order.reference }))).status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paiement).toBe("orange_money");
  });

  it("commande carte, reçu envoyé sans préciser le moyen : c'est du Wave (comme nadirbeauty)", async () => {
    const { order, accessToken } = await waveOrder();
    await prisma.order.update({ where: { id: order.id }, data: { paiement: "card" } });
    expect((await POST(formRequest(`/x?t=${accessToken}`, proofForm()), params({ id: order.reference }))).status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))?.paiement).toBe("wave");
  });
});
