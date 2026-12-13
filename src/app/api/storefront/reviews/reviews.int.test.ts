import { beforeEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import { resetReviewLimits } from "@/lib/reviews";
import { createProduct } from "../../../../../tests/factories";
import { jsonRequest, readJson, request } from "../../../../../tests/helpers";
import { POST } from "./route";
import { GET as summary } from "./summary/route";
import { POST as upload } from "./upload/route";
import { GET as productPage } from "../products/[slug]/route";

const ip = (n: number) => ({ "x-forwarded-for": `10.0.0.${n}` });

beforeEach(() => resetReviewLimits());

describe("avis clients", () => {
  it("un nouvel avis attend la validation ; seuls les avis publiés sont affichés et comptés", async () => {
    const product = await createProduct();
    const res = await POST(jsonRequest("/api/storefront/reviews", { productSlug: product.slug, prenom: "Awa", rating: 5, body: "Top" }, "POST", ip(1)));
    expect(res.status).toBe(201);
    expect(await readJson(await summary())).toEqual({});
    const page = await productPage(request(`/api/storefront/products/${product.slug}`), { params: Promise.resolve({ slug: product.slug }) });
    expect((await readJson<{ reviews: unknown[] }>(page)).reviews).toHaveLength(0);

    await prisma.review.updateMany({ data: { approved: true } });
    await POST(jsonRequest("/x", { productSlug: product.slug, prenom: "Fatou", rating: 4, body: "Bien" }, "POST", ip(1)));
    await prisma.review.updateMany({ data: { approved: true } });
    expect(await readJson(await summary())).toEqual({ [product.slug]: { avg: 4.5, total: 2 } });
  });

  it("valide la note, les champs et le produit ; garde seulement nos propres photos", async () => {
    const product = await createProduct();
    const base = { productSlug: product.slug, prenom: "Awa", body: "Super" };
    expect((await POST(jsonRequest("/x", { ...base, rating: 6 }, "POST", ip(2)))).status).toBe(400);
    expect((await POST(jsonRequest("/x", { ...base, rating: 4.5 }, "POST", ip(2)))).status).toBe(400);
    expect((await POST(jsonRequest("/x", { ...base, prenom: " ", rating: 4 }, "POST", ip(2)))).status).toBe(400);
    expect((await POST(jsonRequest("/x", { ...base, productSlug: "inconnu", rating: 4 }, "POST", ip(3)))).status).toBe(404);
    const hidden = await createProduct({ disabled: true });
    expect((await POST(jsonRequest("/x", { ...base, productSlug: hidden.slug, rating: 4 }, "POST", ip(3)))).status).toBe(404);

    await POST(jsonRequest("/x", { ...base, rating: 4, approved: true, photos: ["/files/uploads/review-1-a.jpg", "https://evil.com/x.jpg", "/files/uploads/b.jpg", "https://shop.public.blob.vercel-storage.com/uploads/review-2-b.jpg", "/files/uploads/review-../x"] }, "POST", ip(4)));
    const saved = await prisma.review.findFirstOrThrow();
    expect(saved.photos).toEqual(["/files/uploads/review-1-a.jpg", "https://shop.public.blob.vercel-storage.com/uploads/review-2-b.jpg"]);
    expect(saved.approved).toBe(false); // jamais publié directement
  });

  it("5 avis par heure et par visiteuse, sans bloquer les autres clientes derrière la même IP (Orange)", async () => {
    const product = await createProduct();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      statuses.push((await POST(jsonRequest("/x", { productSlug: product.slug, prenom: "A", rating: 5, body: "x" }, "POST", ip(5)))).status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    // Une autre cliente, même adresse IP d'opérateur : acceptée.
    expect((await POST(jsonRequest("/x", { productSlug: product.slug, prenom: "Fatou", rating: 5, body: "x" }, "POST", ip(5)))).status).toBe(201);
  });

  it("photos : vraies images seulement, position GPS retirée, 5 Mo maximum", async () => {
    const send = (bytes: Uint8Array, n = 6) => {
      const form = new FormData();
      form.append("file", new File([Buffer.from(bytes)], "photo.jpg", { type: "image/jpeg" }));
      return upload(request("/api/storefront/reviews/upload", { method: "POST", headers: ip(n), body: form }));
    };
    // JPEG avec un bloc EXIF (APP1) contenant une « position ».
    const exif = [0xff, 0xe1, 0x00, 0x08, ...Buffer.from("GPS!xx")];
    const jpeg = Uint8Array.from([0xff, 0xd8, ...exif, 0xff, 0xda, 0x00, 0x02, 1, 2, 3, 0xff, 0xd9]);
    const ok = await send(jpeg);
    expect(ok.status).toBe(201);
    const { url } = await readJson<{ url: string }>(ok);
    expect(url).toMatch(/^\/files\/uploads\/review-[\w-]+\.jpg$/);
    const stored = await readFile(path.join(UPLOAD_DIR, url.replace("/files/", "")));
    expect(stored.includes(Buffer.from("GPS!"))).toBe(false);

    expect((await send(Uint8Array.from(Buffer.from("<script>alert(1)</script>")))).status).toBe(400);
    expect((await send(new Uint8Array(5 * 1024 * 1024 + 1).fill(0xff))).status).toBe(413);
  });
});
