import { describe, expect, it } from "vitest";
import { VIDEO_PATHNAME, videoField } from "./banner-video";

describe("videoField : seules nos vidéos sont acceptées", () => {
  it("non envoyé, retiré, ou lien accepté", () => {
    expect(videoField(undefined)).toBeUndefined();
    expect(videoField("")).toBe("");
    expect(videoField(null)).toBe("");
    expect(videoField("/files/videos/banner-1.mp4")).toBe("/files/videos/banner-1.mp4");
    const blob = "https://abc123.public.blob.vercel-storage.com/videos/banner-1-Xy9.mp4";
    expect(videoField(blob)).toBe(blob);
  });

  it("refuse les vidéos d'ailleurs et les chemins douteux", () => {
    expect(videoField("https://exemple.com/videos/v.mp4")).toBeNull();
    expect(videoField("https://abc.public.blob.vercel-storage.com/uploads/v.mp4")).toBeNull();
    expect(videoField("/files/videos/../secret.mp4")).toBeNull();
    expect(videoField("/files/videos/v.exe")).toBeNull();
    expect(videoField(42)).toBeNull();
  });

  it("chemin d'envoi vers le stockage", () => {
    expect(VIDEO_PATHNAME.test("videos/banner-1.mp4")).toBe(true);
    expect(VIDEO_PATHNAME.test("uploads/banner-1.mp4")).toBe(false);
    expect(VIDEO_PATHNAME.test("videos/../x.mp4")).toBe(false);
  });
});
