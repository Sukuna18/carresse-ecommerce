import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../tests/factories";
import { jsonRequest, loginAsAdmin, params, readJson, request } from "../../../../tests/helpers";
import { POST as saveDraft } from "../storefront/checkout-draft/route";
import { GET as recoverDraft } from "../storefront/checkout-draft/[id]/route";
import { POST as placeOrder } from "../storefront/orders/route";
import { GET } from "./route";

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
});
