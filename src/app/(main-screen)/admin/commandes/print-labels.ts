import { BRAND } from "@/config/brand";
import QRCode from "qrcode";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { fullAddress, type Order } from "./order-shared";
import { SHIPPING_LABELS, formatWeight } from "@/lib/shipping";
import { formatMoney } from "@/lib/money";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const MAX_ITEMS = 5;

/** État du paiement imprimé sur le colis (ce que le livreur doit encaisser). */
function paymentBlock(order: Order) {
  if (order.paymentStatus === "paid") return `<div class="pay paid">PAYÉ</div>`;
  if (order.paiement === "cash") {
    return `<div class="pay cash"><span>À ENCAISSER</span><strong>${escapeHtml(formatMoney(order.total))}</strong></div>`;
  }
  return `<div class="pay due">NON PAYÉ</div>`;
}

async function labelHtml(order: Order, origin: string) {
  const trackUrl = `${origin}/commande/${encodeURIComponent(order.reference)}`;
  const qr = await QRCode.toDataURL(trackUrl, { margin: 0, width: 220, errorCorrectionLevel: "M" });
  const mode = SHIPPING_LABELS[order.livraison] ?? order.livraison;
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const shown = order.items.slice(0, MAX_ITEMS);
  const rest = order.items.length - shown.length;
  const items = shown
    .map((item) => {
      const options = Object.values(item.selectedOptions ?? {}).filter(Boolean).join(" · ");
      return `<li><b>${item.quantity}×</b> ${escapeHtml(item.productName)}${options ? ` <em>${escapeHtml(options)}</em>` : ""}</li>`;
    })
    .join("");
  const weight = Number(order.shippingWeight) > 0 ? formatWeight(order.shippingWeight) : null;

  return `<section class="label">
    <header>
      <div class="logo">${escapeHtml(BRAND.wordmark)}${BRAND.wordmarkDot ? "<span>.</span>" : ""}</div>
      <div class="mode mode-${escapeHtml(order.livraison)}">${escapeHtml(mode.toUpperCase())}</div>
    </header>

    <div class="to">
      <div class="caption">DESTINATAIRE</div>
      <div class="name">${escapeHtml(`${order.prenom} ${order.nom}`.trim())}</div>
      <div class="phone">${escapeHtml(order.telephone)}</div>
      <div class="addr">${escapeHtml(fullAddress(order))}</div>
      ${order.notes ? `<div class="note">${escapeHtml(order.notes)}</div>` : ""}
    </div>

    <div class="content">
      <div class="caption">CONTENU · ${units} article${units > 1 ? "s" : ""}${weight ? ` · ${escapeHtml(weight)}` : ""}</div>
      <ul>${items}${rest > 0 ? `<li class="more">+ ${rest} autre${rest > 1 ? "s" : ""} article${rest > 1 ? "s" : ""}</li>` : ""}</ul>
    </div>

    <footer>
      <div class="ref">
        <div class="caption">COMMANDE</div>
        <div class="refcode">${escapeHtml(order.reference)}</div>
        <div class="date">${escapeHtml(format(new Date(order.createdAt), "d MMM yyyy", { locale: fr }))}</div>
        ${paymentBlock(order)}
      </div>
      <div class="qr">
        <img src="${qr}" alt="" />
        <div>Suivi</div>
      </div>
    </footer>
  </section>`;
}

const STYLES = `
  @page { size: 100mm 150mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: "Helvetica Neue", Helvetica, Arial, system-ui, sans-serif; color: #111; background: #e7e5e4;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .label { width: 100mm; height: 150mm; background: #fff; margin: 6mm auto; padding: 5mm; display: flex; flex-direction: column;
    gap: 3mm; overflow: hidden; page-break-after: always; break-after: page; border-radius: 2mm; }
  .label:last-child { page-break-after: auto; break-after: auto; }
  .caption { font-size: 7pt; font-weight: 700; letter-spacing: .14em; color: #78716c; margin-bottom: 1mm; }
  header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2.5px solid #111; padding-bottom: 2.5mm; }
  .logo { font-size: 20pt; font-weight: 800; letter-spacing: -.04em; line-height: 1; }
  .logo span { color: ${BRAND.colors.accent}; }
  .mode { font-size: 12pt; font-weight: 900; letter-spacing: .08em; padding: 1.5mm 3.5mm; border-radius: 1.5mm; background: #111; color: #fff; }
  .mode-fret { background: #fff; color: #111; border: 2px solid #111; }
  .to { border: 2px solid #111; border-radius: 2mm; padding: 3mm 3.5mm; }
  .name { font-size: 17pt; font-weight: 800; line-height: 1.1; }
  .phone { font-size: 15pt; font-weight: 800; margin-top: 1mm; letter-spacing: .02em; }
  .addr { font-size: 10.5pt; line-height: 1.35; margin-top: 1.5mm; }
  .note { margin-top: 2mm; font-size: 9pt; background: #f5f5f3; border-left: 3px solid ${BRAND.colors.accent}; padding: 1.5mm 2mm; }
  .content { flex: 1; min-height: 0; overflow: hidden; }
  ul { list-style: none; margin: 0; padding: 0; font-size: 9pt; line-height: 1.35; }
  li { padding: .8mm 0; border-bottom: 1px dashed #e7e5e4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  li em { color: #78716c; font-style: normal; }
  li.more { color: #78716c; border: 0; }
  footer { display: flex; gap: 3mm; align-items: stretch; border-top: 2.5px solid #111; padding-top: 3mm; }
  .ref { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .refcode { font-family: "SFMono-Regular", Menlo, Consolas, monospace; font-size: 11.5pt; font-weight: 800; letter-spacing: .02em; }
  .date { font-size: 8pt; color: #78716c; margin-top: .5mm; }
  .pay { margin-top: auto; font-size: 10pt; font-weight: 900; letter-spacing: .06em; border-radius: 1.5mm; padding: 1.5mm 2.5mm; text-align: center; }
  .pay.paid { background: #d1fae5; color: #065f46; }
  .pay.due { background: #fef3c7; color: #92400e; }
  .pay.cash { background: #111; color: #fff; display: flex; justify-content: space-between; gap: 2mm; }
  .qr { width: 27mm; text-align: center; font-size: 7pt; font-weight: 700; letter-spacing: .1em; color: #78716c; }
  .qr img { width: 27mm; height: 27mm; display: block; margin-bottom: 1mm; }
  @media print { body { background: #fff; } .label { margin: 0; border-radius: 0; } }
`;

/** Document HTML complet des étiquettes (sans lancement de l'impression). */
export async function labelsDocument(orders: Order[], origin: string, autoPrint = false) {
  const labels = await Promise.all(orders.map((order) => labelHtml(order, origin)));
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Étiquettes (${orders.length})</title>
    <style>${STYLES}</style></head><body>${labels.join("")}${
      autoPrint ? "<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script>" : ""
    }</body></html>`;
}

/** Ouvre une fenêtre d'impression avec une étiquette 10×15 cm par commande. */
export function printOrderLabels(orders: Order[]) {
  // Ouverte tout de suite (dans le clic) pour ne pas être bloquée, remplie ensuite.
  const win = window.open("", "_blank", "width=520,height=820");
  if (!win) return false;
  win.document.write(`<!doctype html><title>Étiquettes</title><p style="font-family:system-ui;padding:24px">Préparation des étiquettes…</p>`);

  labelsDocument(orders, window.location.origin, true)
    .then((html) => {
      win.document.open();
      win.document.write(html);
      win.document.close();
    })
    .catch(() => {
      win.document.body.textContent = "Impossible de préparer les étiquettes.";
    });
  return true;
}
