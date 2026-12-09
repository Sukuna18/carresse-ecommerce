import { describe, expect, it } from "vitest";
import { decryptProof, detectProofImage, encryptProof } from "./proof-crypto";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);

describe("reçus Wave chiffrés", () => {
  it("chiffre puis déchiffre le reçu à l'identique", () => {
    const stored = encryptProof(png, "image/png");
    expect(Buffer.from(stored).includes(Buffer.from(png))).toBe(false);
    const back = decryptProof(stored);
    expect(back?.type).toBe("image/png");
    expect(Buffer.compare(back!.bytes, Buffer.from(png))).toBe(0);
  });

  it("refuse un fichier modifié ou qui n'est pas un reçu chiffré", () => {
    const stored = encryptProof(png, "image/png");
    stored[stored.length - 1] ^= 1;
    expect(decryptProof(stored)).toBeNull();
    expect(decryptProof(Buffer.from("pas un reçu du tout, juste du texte"))).toBeNull();
  });

  it("reconnaît le vrai type d'image d'après son contenu", () => {
    expect(detectProofImage(png)).toBe("image/png");
    expect(detectProofImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/jpeg");
    expect(detectProofImage(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(detectProofImage(new TextEncoder().encode("<html>pas une image</html>"))).toBeNull();
  });
});
