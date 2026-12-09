import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../../../../tests/factories";
import { jsonRequest, loginAsAdmin, readJson, request } from "../../../../../tests/helpers";
import { POST as placeOrder } from "../../storefront/orders/route";
import { GET } from "./route";

async function order(extra: Record<string, unknown> = {}) {
  const product = await createProduct({ price: 10000 });
  return (await readJson<{ order: { id: number; number: number } }>(await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], extra))))).order;
}

/** Texte des pages du PDF (flux décompressés), pour y chercher le numéro de commande. */
function pdfText(pdf: Buffer) {
  const raw = pdf.toString("latin1");
  let out = "";
  const re = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    try {
      out += inflateSync(Buffer.from(raw.slice(start, end), "latin1")).toString("latin1");
    } catch {
      // flux non compressé ou image : ignoré
    }
  }
  return out;
}

describe("étiquettes en PDF (app installée sur iPhone)", () => {
  it("réservé à l'admin", async () => {
    await setShopSettings();
    const a = await order();
    expect((await GET(request(`/api/orders/labels?ids=${a.id}`) as never)).status).toBe(401);
  });

  it("une page 10 × 15 cm par commande, avec le numéro #N ; ids inconnus ignorés", async () => {
    await setShopSettings();
    const a = await order();
    const b = await order({ notes: "Sonner deux fois" });
    await loginAsAdmin();
    const res = await GET(request(`/api/orders/labels?ids=${b.id},${a.id},999999`) as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    const pdf = Buffer.from(await res.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(2);
    expect(pdf.toString("latin1")).toContain("/MediaBox [0 0 283.46");
    const text = pdfText(pdf);
    expect(text).toContain(`#${a.number}`.split("").map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
    expect(await prisma.order.count()).toBe(2);
  });

  it("sans commande choisie : 400 ; commande inexistante : 404", async () => {
    await loginAsAdmin();
    expect((await GET(request("/api/orders/labels?ids=") as never)).status).toBe(400);
    expect((await GET(request("/api/orders/labels?ids=424242") as never)).status).toBe(404);
  });
});
