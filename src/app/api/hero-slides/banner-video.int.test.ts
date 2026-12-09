import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { setShopSettings } from "../../../../tests/factories";
import { jsonRequest, loginAsAdmin, readJson, request } from "../../../../tests/helpers";
import { POST as createSlide } from "./route";
import { PATCH as editSettings } from "../settings/route";
import { GET as home } from "../storefront/home/route";
import { GET as howToSend, POST as uploadVideo } from "../upload/video/route";
import { GET as serveFile } from "../../files/[...path]/route";

type Home = { heroSlides: { title: string; video: string }[] };

async function slide(data: Record<string, unknown>) {
  return createSlide(jsonRequest("/api/hero-slides", { image: "/files/uploads/a.jpg", active: true, ...data }));
}

describe("bannière du haut de l'accueil : photos ou vidéo", () => {
  it("une vidéo se crée sans titre ; une photo, non ; une vidéo d'ailleurs est refusée", async () => {
    await loginAsAdmin();
    expect((await slide({ title: "" })).status).toBe(400);
    expect((await slide({ title: "", video: "https://exemple.com/v.mp4" })).status).toBe(400);
    expect((await slide({ title: "", video: "/files/videos/banner-1.mp4" })).status).toBe(201);
  });

  it("mode photos : seules les photos défilent ; mode vidéo : la vidéo seule", async () => {
    await loginAsAdmin();
    await setShopSettings();
    await slide({ title: "Photo 1", sortOrder: 0 });
    await slide({ title: "Photo 2", sortOrder: 1 });
    await slide({ title: "", video: "/files/videos/banner-1.mp4", sortOrder: 2 });

    let data = await readJson<Home>(await home());
    expect(data.heroSlides.map((s) => s.title)).toEqual(["Photo 1", "Photo 2"]);

    expect((await editSettings(jsonRequest("/api/settings", { heroMode: "video" }, "PATCH"))).status).toBe(200);
    data = await readJson<Home>(await home());
    expect(data.heroSlides).toHaveLength(1);
    expect(data.heroSlides[0].video).toBe("/files/videos/banner-1.mp4");

    // Mode vidéo sans vidéo visible : les photos restent affichées.
    await prisma.heroSlide.updateMany({ where: { video: { not: "" } }, data: { active: false } });
    data = await readJson<Home>(await home());
    expect(data.heroSlides.map((s) => s.title)).toEqual(["Photo 1", "Photo 2"]);

    expect((await editSettings(jsonRequest("/api/settings", { heroMode: "diaporama" }, "PATCH"))).status).toBe(400);
  });

  it("envoi d'une vidéo : admin seulement, formats vidéo seulement, enregistrée sous /files/videos (sans Vercel Blob)", async () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    const send = (type: string) => uploadVideo(request("/api/upload/video", { method: "POST", headers: { "content-type": type }, body: mp4 }));
    expect((await send("video/mp4")).status).toBe(401);
    await loginAsAdmin();
    expect((await send("image/svg+xml")).status).toBe(415);
    const res = await send("video/mp4");
    expect(res.status).toBe(200);
    const { video } = await readJson<{ video: string }>(res);
    expect(video).toMatch(/^\/files\/videos\/banner-.+\.mp4$/);

    // Servie par /files avec les requêtes partielles (Safari sur iPhone).
    const path = video.replace("/files/", "").split("/");
    const part = await serveFile(new Request(`https://test.local${video}`, { headers: { range: "bytes=4-7" } }), { params: Promise.resolve({ path }) });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 4-7/${mp4.length}`);
    expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([0x66, 0x74, 0x79, 0x70]);
    expect((await serveFile(new Request(`https://test.local${video}`), { params: Promise.resolve({ path }) })).headers.get("content-type")).toBe("video/mp4");
  });

  it("sans Vercel Blob : envoi direct annoncé, jeton Blob refusé", async () => {
    expect((await howToSend(request("/api/upload/video"))).status).toBe(401);
    await loginAsAdmin();
    expect(await readJson<{ mode: string }>(await howToSend(request("/api/upload/video")))).toMatchObject({ mode: "direct" });
    const token = await uploadVideo(jsonRequest("/api/upload/video", { type: "blob.generate-client-token", payload: { pathname: "videos/a.mp4" } }));
    expect(token.status).toBe(400);
  });
});
