import { PAYMENT_LABELS } from "@/lib/payments";
import { BRAND } from "@/config/brand";
import PDFDocument from "pdfkit";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { SHIPPING_LABELS } from "@/lib/shipping";
import { courierChoice, deliveryPriceNote } from "@/lib/delivery";
import { SHOP_NAME, SHOP_WHATSAPP } from "@/lib/shop-info";
import { formatPhone } from "@/lib/phone";
import { formatAmount, orderCurrency } from "@/lib/currency";
import { orderLabel } from "@/lib/order-label";

export type InvoicePdfOrder = {
  id: number;
  reference: string;
  createdAt: Date;
  paidAt: Date | null;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  adresse: string;
  quartier: string | null;
  zone: string | null;
  ville: string;
  country: string;
  livraison: string;
  paiement: string;
  number?: number | null;
  /** Envoi par GP : son numéro et son nom, s'ils sont connus. */
  gpPhone?: string | null;
  gpName?: string | null;
  shippingWeight: unknown;
  shippingRate: number | null;
  deliveryPaid?: boolean;
  deliveryAmount?: number | null;
  subtotal: unknown;
  discount: unknown;
  paymentFee?: unknown;
  total: unknown;
  items: { productName: string; quantity: number; price: unknown; selectedOptions: unknown }[];
  /** Devise de la commande (anciennes commandes : FCFA). */
  currency?: string | null;
};

const ACCENT: string = BRAND.colors.accent;

/** Logo officiel (emblème + nom, PNG de public/brand) ; null s'il n'y en a pas : logo texte. */
let logoCache: { emblem: Buffer; wordmark: Buffer } | null | undefined;
function brandLogo() {
  if (logoCache !== undefined) return logoCache;
  try {
    logoCache = BRAND.logo
      ? {
          emblem: readFileSync(join(process.cwd(), "public", BRAND.logo.emblem)),
          wordmark: readFileSync(join(process.cwd(), "public", BRAND.logo.wordmark)),
        }
      : null;
  } catch {
    logoCache = null;
  }
  return logoCache;
}
const INK: string = BRAND.colors.ink;
const SOFT = "#57534E";
const MUTED = "#78716C";
const LINE = "#E7E5E4";
const GREEN = "#047857";

export const PAYMENT_NAMES: Record<string, string> = PAYMENT_LABELS;


function weight(kg: unknown) {
  const n = Number(kg);
  if (!(n > 0)) return "";
  return n < 1 ? `${Math.round(n * 1000)} g` : `${String(Number(n.toFixed(3))).replace(".", ",")} kg`;
}

function optionsOf(value: unknown) {
  if (!value || typeof value !== "object") return "";
  return Object.entries(value as Record<string, string>)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} : ${v}`)
    .join(" · ");
}

/** Texte imprimable avec les polices intégrées (Latin-1) : symboles remplacés, emojis retirés. */
export function latin1(value: unknown) {
  return String(value ?? "")
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u0153/g, "oe")
    .replace(/\u0152/g, "OE")
    // « € » existe dans l'encodage des polices intégrées (WinAnsi) : gardé.
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff\u20ac]/g, "")
    .replace(/ {2,}/g, " ");
}

/** Facture A4 d'une commande payée. */
export function renderInvoicePdf(order: InvoicePdfOrder): Promise<Buffer> {
  // Montants dans la devise de la commande (polices Latin-1 : espaces fines remplacées par latin1()).
  const money = (value: unknown) => formatAmount(Number(value) || 0, orderCurrency(order));
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, info: { Title: `Facture ${orderLabel(order)} — ${SHOP_NAME}` } });
    // Polices intégrées (Latin-1) : tout le texte passe par latin1(), sinon un emoji dans un nom
    // (« Aya 🌸 ») s'imprimait en caractères illisibles.
    const write = doc.text.bind(doc) as (...args: unknown[]) => typeof doc;
    doc.text = ((value: unknown, ...rest: unknown[]) => write(latin1(value), ...rest)) as unknown as typeof doc.text;
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const width = right - left;

    // En-tête : logo officiel (ou logo texte) + coordonnées / « Facture » à droite
    const logo = brandLogo();
    if (logo) {
      // Emblème (378 × 423) puis le nom (816 × 151), alignés sur leur centre.
      const emblemH = 46;
      const emblemW = (emblemH * 378) / 423;
      const wordH = 19;
      doc.image(logo.emblem, left, 40, { height: emblemH });
      doc.image(logo.wordmark, left + emblemW + 8, 40 + (emblemH - wordH) / 2, { height: wordH });
      doc.y = 40 + emblemH + 6;
      doc.x = left;
    } else {
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(28).text(BRAND.wordmark, left, 44, { continued: BRAND.wordmarkDot });
      if (BRAND.wordmarkDot) doc.fillColor(ACCENT).text(".");
      doc.moveDown(0.3);
    }
    doc.fillColor(SOFT).font("Helvetica").fontSize(8.5);
    if (SHOP_WHATSAPP) doc.text(`WhatsApp ${SHOP_WHATSAPP}`, left);

    doc.fillColor(INK).font("Helvetica-Bold").fontSize(22).text("Facture", left, 48, { width, align: "right" });
    doc.font("Helvetica").fontSize(9).fillColor(SOFT);
    doc.text(`Commande ${orderLabel(order)}`, left, doc.y + 2, { width, align: "right" });
    doc.text(`Émise le ${format(new Date(), "d MMMM yyyy", { locale: fr })}`, { width, align: "right" });
    const paidLabel = `PAYÉE${order.paidAt ? ` LE ${format(order.paidAt, "d MMM yyyy", { locale: fr }).toUpperCase()}` : ""}`;
    doc.font("Helvetica-Bold").fontSize(8);
    const badgeWidth = doc.widthOfString(paidLabel) + 16;
    const badgeY = doc.y + 6;
    doc.roundedRect(right - badgeWidth, badgeY, badgeWidth, 16, 8).fill("#D1FAE5");
    doc.fillColor("#065F46").text(paidLabel, right - badgeWidth, badgeY + 4.5, { width: badgeWidth, align: "center" });

    const ruleY = Math.max(badgeY + 30, 132);
    doc.moveTo(left, ruleY).lineTo(right, ruleY).lineWidth(1.5).strokeColor(INK).stroke();

    // Client / livraison
    const boxY = ruleY + 18;
    const boxW = (width - 18) / 2;
    const box = (x: number, title: string, lines: { text: string; bold?: boolean }[]) => {
      doc.roundedRect(x, boxY, boxW, 96, 8).lineWidth(1).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(7.5).text(title, x + 14, boxY + 12, { characterSpacing: 1.4 });
      let y = boxY + 28;
      for (const line of lines) {
        doc.fillColor(INK).font(line.bold ? "Helvetica-Bold" : "Helvetica").fontSize(line.bold ? 11 : 9.5);
        doc.text(line.text, x + 14, y, { width: boxW - 28 });
        y = doc.y + 2;
      }
    };
    box(left, "FACTURÉ À", [
      { text: `${order.prenom} ${order.nom}`.trim(), bold: true },
      { text: order.telephone },
      ...(order.email ? [{ text: order.email }] : []),
    ]);
    const mode = SHIPPING_LABELS[order.livraison] ?? order.livraison;
    const courier = courierChoice(order.livraison);
    box(left + boxW + 18, "LIVRÉ À", [
      ...(courier === "own"
        ? [{ text: "Récupérée par le livreur du client" }]
        : [{ text: [order.adresse, order.quartier, order.zone].filter(Boolean).join(", ") }, { text: `${order.ville}, ${order.country}` }]),
      ...(courier === "gp" && order.gpPhone ? [{ text: `GP : ${[order.gpName, formatPhone(order.gpPhone)].filter(Boolean).join(" · ")}` }] : []),
      { text: `Commande du ${format(order.createdAt, "d MMMM yyyy", { locale: fr })} · ${courier ? mode : `transport ${mode.toLowerCase()}`}` },
    ]);

    // Articles
    let y = boxY + 120;
    const cols = { qty: right - 230, unit: right - 175, total: right - 80 };
    doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(7.5);
    doc.text("ARTICLE", left + 4, y, { characterSpacing: 1.2 });
    doc.text("QTÉ", cols.qty, y, { width: 40, align: "right", characterSpacing: 1.2 });
    doc.text("PRIX UNITAIRE", cols.unit, y, { width: 90, align: "right", characterSpacing: 1.2 });
    doc.text("TOTAL", cols.total, y, { width: 76, align: "right", characterSpacing: 1.2 });
    y += 14;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(1.2).strokeColor(INK).stroke();
    y += 8;

    for (const item of order.items) {
      const options = optionsOf(item.selectedOptions);
      if (y + 40 > doc.page.height - 200) {
        doc.addPage();
        y = doc.page.margins.top;
      }
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(10).text(item.productName, left + 4, y, { width: cols.qty - left - 16 });
      if (options) doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text(options, left + 4, doc.y);
      const rowEnd = doc.y;
      doc.fillColor(INK).font("Helvetica").fontSize(10);
      doc.text(String(item.quantity), cols.qty, y, { width: 40, align: "right" });
      doc.text(money(item.price), cols.unit, y, { width: 90, align: "right" });
      doc.text(money(Number(item.price) * item.quantity), cols.total, y, { width: 76, align: "right" });
      y = Math.max(rowEnd, y + 18) + 6;
      doc.moveTo(left, y - 3).lineTo(right, y - 3).lineWidth(0.6).strokeColor("#F1ECE8").stroke();
    }

    // Totaux
    const discount = Number(order.discount) || 0;
    const fee = Number(order.paymentFee) || 0;
    const shipping = Math.max(0, Number(order.total) - fee - Number(order.subtotal) + discount);
    const totalsX = right - 240;
    y += 10;
    const totalLine = (label: string, value: string, color = INK) => {
      doc.fillColor(color).font("Helvetica").fontSize(10);
      doc.text(label, totalsX, y, { width: 150 });
      doc.text(value, totalsX + 70, y, { width: 170, align: "right" });
      y += 17;
    };
    totalLine("Sous-total", money(order.subtotal));
    if (discount > 0) totalLine("Remise", `-${money(discount)}`, GREEN);
    const w = weight(order.shippingWeight);
    if (shipping > 0) {
      totalLine(`Transport ${mode}${w ? ` (${w})` : ""}`, money(shipping));
    } else {
      // Livraison réglée à part, sur WhatsApp : hors total de la facture.
      if (courier) totalLine("Livraison", `${deliveryPriceNote(order.livraison)}, hors facture`);
      else totalLine(`Livraison ${mode}`, order.deliveryPaid ? (order.deliveryAmount ? `${money(order.deliveryAmount)} (à part)` : "payée à part") : "réglée à part");
    }
    if (shipping > 0 && w && order.shippingRate) {
      doc.fillColor(MUTED).fontSize(8).text(`${w} × ${money(order.shippingRate)}/kg`, totalsX, y - 5, { width: 240 });
      y += 8;
    }
    if (fee > 0) totalLine(`Frais ${PAYMENT_NAMES[order.paiement] ?? "de paiement"}`, money(fee));
    doc.roundedRect(totalsX, y + 2, 240, 30, 7).fill(INK);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(13);
    doc.text("Total payé", totalsX + 12, y + 11, { width: 110 });
    doc.text(money(order.total), totalsX + 100, y + 11, { width: 128, align: "right" });
    y += 42;
    totalLine("Moyen de paiement", PAYMENT_NAMES[order.paiement] ?? order.paiement);

    // Remerciement sous les totaux, puis mentions légales fixées en bas de page (BRAND.legal),
    // une ligne centrée chacune, sur toute la largeur, sous un filet.
    const legalTop = doc.page.height - doc.page.margins.bottom - BRAND.legal.length * 15 - 14;
    if (y + 24 + 80 > legalTop) {
      doc.addPage();
      y = doc.page.margins.top - 24;
    }
    y += 24;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.8).strokeColor(LINE).stroke();
    doc.fillColor(ACCENT).font("Helvetica-Oblique").fontSize(12).text("Merci de faire partie de notre univers.", left, y + 16, { width, align: "center" });
    doc.font("Helvetica").fontSize(10).text("Avec toute notre attention,", left, doc.y + 4, { width, align: "center" });
    doc.fillColor(BRAND.colors.gold).font("Helvetica-Bold").fontSize(13).text(BRAND.name, left, doc.y + 4, { width, align: "center" });

    // Mentions légales en bas de chaque page.
    const range = doc.bufferedPageRange();
    for (let page = range.start; page < range.start + range.count; page++) {
      doc.switchToPage(page);
      doc.moveTo(left, legalTop).lineTo(right, legalTop).lineWidth(0.6).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font("Helvetica").fontSize(10);
      BRAND.legal.forEach((line, i) => {
        doc.text(line, left, legalTop + 12 + i * 15, { width, align: "center", lineBreak: false });
      });
    }

    doc.end();
  });
}
