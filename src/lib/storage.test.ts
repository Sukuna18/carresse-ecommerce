import { describe, expect, it } from "vitest";
import { readPublicUpload, readStoredFile, storeFile } from "./storage";

describe("stockage sur le serveur (sans Vercel Blob)", () => {
  it("photo publique servie par /files/…, reçu privé jamais exposé", async () => {
    const photo = await storeFile("uploads/test-photo.jpg", new Uint8Array([1, 2, 3]), "image/jpeg", "public");
    expect(photo).toBe("/files/uploads/test-photo.jpg");
    expect([...(await readPublicUpload("uploads/test-photo.jpg"))!]).toEqual([1, 2, 3]);

    const proof = await storeFile("proofs/abc.bin", new Uint8Array([9]), "application/octet-stream", "private");
    expect(proof).toBe("local:proofs/abc.bin");
    expect([...(await readStoredFile(proof))!]).toEqual([9]);
    // Un reçu ne passe jamais par la route publique.
    expect(await readPublicUpload("proofs/abc.bin")).toBeNull();
  });

  it("refuse les chemins qui sortent du dossier", async () => {
    await expect(storeFile("uploads/../../etc/passwd", new Uint8Array([1]), "text/plain", "public")).rejects.toThrow();
    expect(await readStoredFile("local:proofs/../../secret")).toBeNull();
    expect(await readStoredFile("https://evil.example/x")).toBeNull();
  });
});
