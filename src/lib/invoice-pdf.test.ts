import { describe, expect, it } from "vitest";
import { latin1 } from "./invoice-pdf";

describe("texte de la facture (polices intégrées Latin-1)", () => {
  it("retire les emojis et les caractères non imprimables d'un nom", () => {
    expect(latin1("Aya 🌸 🌸")).toBe("Aya ");
    expect(latin1("Ndèye Fatou")).toBe("Ndèye Fatou");
  });
  it("remplace espaces fines, guillemets et tirets courbes", () => {
    expect(latin1("1 000 – l’été … « ok »")).toBe("1 000 - l'été ... « ok »");
    expect(latin1("Cœur")).toBe("Coeur");
  });
});

describe("facture PDF", () => {
  it("un emoji dans le nom n'imprime pas de caractères illisibles", async () => {
    const { renderInvoicePdf } = await import("./invoice-pdf");
    const pdf = await renderInvoicePdf({
      id: 1, number: 7, reference: "CMD-TEST", createdAt: new Date(), paidAt: new Date(),
      prenom: "Aya 🌸", nom: "🌸", email: "a@b.c", telephone: "770000000", adresse: "Rue 1", quartier: null, zone: null,
      ville: "Dakar", country: "SN", livraison: "express", paiement: "wave", shippingWeight: 1, shippingRate: null,
      subtotal: 60000, discount: 0, total: 60000, items: [{ productName: "Parfum ✨", quantity: 1, price: 60000, selectedOptions: null }],
    });
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf) }).promise;
    const content = await (await doc.getPage(1)).getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
    expect(text).toContain("Aya");
    expect(text).toContain("Parfum");
    expect(text).not.toMatch(/Ø|Ý@/);
  });

  it("porte le logo officiel de la marque (images de l'emblème et du nom)", async () => {
    const { renderInvoicePdf } = await import("./invoice-pdf");
    const pdf = await renderInvoicePdf({
      id: 2, number: 8, reference: "CMD-LOGO", createdAt: new Date(), paidAt: new Date(),
      prenom: "Awa", nom: "Diop", email: "a@b.c", telephone: "770000000", adresse: "Rue 1", quartier: null, zone: null,
      ville: "Dakar", country: "SN", livraison: "express", paiement: "wave", shippingWeight: 1, shippingRate: null,
      subtotal: 60000, discount: 0, total: 60000, items: [{ productName: "Parfum", quantity: 1, price: 60000, selectedOptions: null }],
    });
    const images = (pdf.toString("latin1").match(/\/Subtype \/Image/g) ?? []).length;
    expect(images).toBeGreaterThanOrEqual(2);
  });
});
