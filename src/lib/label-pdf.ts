import PDFDocument from "pdfkit";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { SHIPPING_LABELS } from "@/lib/shipping";
import { orderLabel } from "@/lib/order-label";
import { BRAND } from "@/config/brand";

/**
 * Étiquettes d'expédition en PDF (10 × 15 cm, une page par commande), même dessin que
 * l'étiquette HTML de l'admin (print-labels.ts). Sert à l'app installée sur iPhone : elle ne
 * peut pas ouvrir la fenêtre d'impression, le PDF passe par le partage iOS (« Imprimer »),
 * comme nadirbeauty. Pas de QR code.
 */
export type LabelPdfOrder = {
  number?: number | null;
  reference: string;
  createdAt: Date | string;
  prenom: string;
  nom: string;
  telephone: string;
  adresse: string;
  quartier?: string | null;
  zone?: string | null;
  ville: string;
  country?: string | null;
  notes?: string | null;
  livraison: string;
  paymentStatus: string;
  shippingWeight?: unknown;
  items: { productName: string; quantity: number; selectedOptions?: unknown }[];
};

export const LABEL_BRAND = { wordmark: BRAND.wordmark, dot: Boolean(BRAND.wordmarkDot), accent: BRAND.colors.accent };

const MM = 72 / 25.4;
const W = 100 * MM;
const H = 150 * MM;
const PAD = 5 * MM;
const INK = "#111111";
const MUTED = "#78716C";
const MAX_ITEMS = 5;

/** Polices intégrées (Latin-1) : espaces fines, guillemets courbes et symboles remplacés. */
function clean(value: unknown) {
  return String(value ?? "")
    .replace(/[   ]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[–—]/g, "-")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, "")
    .trim();
}

/** Coupe le texte (avec « ... ») pour qu'il tienne dans `max` points, police courante. */
function fit(doc: PDFKit.PDFDocument, text: string, max: number) {
  if (max <= 0) return "";
  if (doc.widthOfString(text) <= max) return text;
  let cut = text;
  while (cut.length > 1 && doc.widthOfString(`${cut}...`) > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

function weight(kg: unknown) {
  const n = Number(kg);
  if (!(n > 0)) return "";
  return n < 1 ? `${Math.round(n * 1000)} g` : `${String(Number(n.toFixed(3))).replace(".", ",")} kg`;
}

function optionsOf(value: unknown) {
  if (!value || typeof value !== "object") return "";
  return Object.values(value as Record<string, string>).filter(Boolean).join(" · ");
}

function address(order: LabelPdfOrder) {
  return [order.adresse, order.quartier, order.zone, order.ville, order.country].filter(Boolean).join(", ");
}

function drawLabel(doc: PDFKit.PDFDocument, order: LabelPdfOrder) {
  const left = PAD;
  const right = W - PAD;
  const width = right - left;
  let y = PAD;

  // En-tête : logo + mode de transport
  doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text(LABEL_BRAND.wordmark, left, y, { continued: LABEL_BRAND.dot, lineBreak: false });
  if (LABEL_BRAND.dot) doc.fillColor(LABEL_BRAND.accent).text(".", { lineBreak: false });
  const mode = clean((SHIPPING_LABELS[order.livraison] ?? order.livraison).toUpperCase());
  doc.font("Helvetica-Bold").fontSize(12);
  const modeW = doc.widthOfString(mode) + 7 * MM;
  const modeH = 7 * MM;
  const modeX = right - modeW;
  const outlined = order.livraison === "fret";
  doc.roundedRect(modeX, y, modeW, modeH, 1.5 * MM).lineWidth(1.5);
  if (outlined) doc.strokeColor(INK).stroke();
  else doc.fillColor(INK).fill();
  doc.fillColor(outlined ? INK : "#FFFFFF").text(mode, modeX, y + (modeH - 12) / 2 + 1, { width: modeW, align: "center", lineBreak: false });
  y += Math.max(modeH, 20) + 2.5 * MM;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(2).strokeColor(INK).stroke();
  y += 3 * MM;

  // Destinataire (cadre)
  const inner = width - 7 * MM;
  const name = clean(`${order.prenom} ${order.nom}`);
  const addr = clean(address(order));
  const note = clean(order.notes);
  doc.font("Helvetica-Bold").fontSize(17);
  const nameH = doc.heightOfString(name, { width: inner });
  doc.font("Helvetica").fontSize(10.5);
  const addrH = doc.heightOfString(addr, { width: inner, lineGap: 1 });
  doc.font("Helvetica").fontSize(9);
  const noteH = note ? doc.heightOfString(note, { width: inner - 3 * MM }) + 3 * MM : 0;
  const boxH = 3 * MM + 9 + 1 * MM + nameH + 1 * MM + 16 + 1.5 * MM + addrH + (note ? 2 * MM + noteH : 0) + 3 * MM;
  doc.roundedRect(left, y, width, boxH, 2 * MM).lineWidth(2).strokeColor(INK).stroke();
  let by = y + 3 * MM;
  const bx = left + 3.5 * MM;
  doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text("DESTINATAIRE", bx, by, { characterSpacing: 1 });
  by += 9 + 1 * MM;
  doc.font("Helvetica-Bold").fontSize(17).fillColor(INK).text(name, bx, by, { width: inner });
  by += nameH + 1 * MM;
  doc.font("Helvetica-Bold").fontSize(15).text(clean(order.telephone), bx, by, { width: inner, lineBreak: false });
  by += 16 + 1.5 * MM;
  doc.font("Helvetica").fontSize(10.5).text(addr, bx, by, { width: inner, lineGap: 1 });
  by += addrH;
  if (note) {
    by += 2 * MM;
    doc.rect(bx, by, inner, noteH).fill("#F5F5F3");
    doc.rect(bx, by, 1, noteH).fill(LABEL_BRAND.accent);
    doc.font("Helvetica").fontSize(9).fillColor(INK).text(note, bx + 2 * MM, by + 1.5 * MM, { width: inner - 3 * MM });
  }
  y += boxH + 3 * MM;

  // Pied (fixé en bas) : commande, date, paiement
  const payH = 7 * MM;
  const payY = H - PAD - payH;
  const dateY = payY - 2 * MM - 9;
  const refY = dateY - 2 - 13;
  const capY = refY - 1 * MM - 9;
  const footY = capY - 3 * MM;

  // Contenu (entre le destinataire et le pied)
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const w = weight(order.shippingWeight);
  doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED)
    .text(`CONTENU · ${units} ARTICLE${units > 1 ? "S" : ""}${w ? ` · ${clean(w).toUpperCase()}` : ""}`, left, y, { characterSpacing: 1 });
  y += 9 + 1 * MM;
  const lineH = 13;
  const room = Math.max(0, Math.floor((footY - 2 * MM - y) / lineH));
  const limit = Math.min(MAX_ITEMS, order.items.length > room ? Math.max(0, room - 1) : room);
  const shown = order.items.slice(0, limit);
  const rest = order.items.length - shown.length;
  for (const item of shown) {
    const options = clean(optionsOf(item.selectedOptions));
    const qty = `${item.quantity}× `;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(qty, left, y, { lineBreak: false });
    let x = left + doc.widthOfString(qty);
    doc.font("Helvetica");
    const name = fit(doc, clean(item.productName), right - x);
    doc.text(name, x, y, { lineBreak: false });
    x += doc.widthOfString(name);
    if (options && right - x > 20) doc.fillColor(MUTED).text(fit(doc, `  ${options}`, right - x), x, y, { lineBreak: false });
    y += lineH;
    doc.moveTo(left, y - 2).lineTo(right, y - 2).lineWidth(0.5).dash(2, { space: 2 }).strokeColor("#E7E5E4").stroke().undash();
  }
  if (rest > 0 && y + lineH <= footY) {
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(`+ ${rest} autre${rest > 1 ? "s" : ""} article${rest > 1 ? "s" : ""}`, left, y, { lineBreak: false });
  }

  doc.moveTo(left, footY).lineTo(right, footY).lineWidth(2).strokeColor(INK).stroke();
  doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text("COMMANDE", left, capY, { characterSpacing: 1 });
  doc.font("Courier-Bold").fontSize(13).fillColor(INK).text(clean(orderLabel(order)), left, refY, { lineBreak: false });
  doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(clean(format(new Date(order.createdAt), "d MMM yyyy", { locale: fr })), left, dateY, { lineBreak: false });
  const paid = order.paymentStatus === "paid";
  doc.roundedRect(left, payY, width, payH, 1.5 * MM).fill(paid ? "#D1FAE5" : "#FEF3C7");
  doc.font("Helvetica-Bold").fontSize(10).fillColor(paid ? "#065F46" : "#92400E")
    .text(paid ? "PAYÉ" : "NON PAYÉ", left, payY + (payH - 10) / 2 + 1, { width, align: "center", characterSpacing: 0.6, lineBreak: false });
}

/** PDF des étiquettes : une page 10 × 15 cm par commande. */
export function renderLabelsPdf(orders: LabelPdfOrder[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: false, info: { Title: orders.length > 1 ? `Étiquettes (${orders.length})` : "Étiquette" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    for (const order of orders) {
      doc.addPage({ size: [W, H], margin: 0 });
      drawLabel(doc, order);
    }
    doc.end();
  });
}
