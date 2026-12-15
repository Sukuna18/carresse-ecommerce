import { CURRENCY_SHORT, orderCurrency, toXof } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { ORDER_STATUS_LABELS } from "../order-events";
import { SHIPPING_LABELS } from "@/lib/shipping";
import { ORDER_ALERT_LABELS, isOrderAlert } from "@/lib/delivery-alerts";
import { PAYMENT_LABELS } from "@/lib/payments";

const PAYMENT: Record<string, string> = PAYMENT_LABELS;

/** Une cellule CSV (séparateur « ; » pour Excel en français). */
function cell(value: unknown) {
  const text = value == null ? "" : String(value);
  // Pas de formule exécutée à l'ouverture dans un tableur.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function day(date: Date) {
  return date.toLocaleString("fr-FR", { timeZone: "Africa/Dakar", dateStyle: "short", timeStyle: "short" });
}

/**
 * Export CSV des commandes (s'ouvre dans Excel / Google Sheets).
 * `?from=AAAA-MM-JJ&to=AAAA-MM-JJ` (facultatifs), `?archived=1` pour inclure les archivées.
 */
export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const from = params.get("from");
  const to = params.get("to");
  const createdAt: Prisma.DateTimeFilter = {};
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) createdAt.gte = new Date(`${from}T00:00:00Z`);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) createdAt.lte = new Date(`${to}T23:59:59.999Z`);

  const orders = await prisma.order.findMany({
    where: {
      ...(Object.keys(createdAt).length ? { createdAt } : {}),
      ...(params.get("archived") === "1" ? {} : { archivedAt: null }),
    },
    include: { items: true, lot: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 10_000,
  });

  const header = [
    "N°", "Référence", "Date", "Statut", "Paiement", "Payée le", "Moyen de paiement", "Prénom", "Nom", "Téléphone", "E-mail",
    "Adresse", "Quartier", "Ville", "Transport", "Poids (kg)", "Articles", "Sous-total", "Remise", "Livraison", "Frais de paiement", "Total",
    "Devise", "Total (FCFA)", "Livraison payée (WhatsApp)", "Montant livraison", "Lot", "Alerte", "Archivée", "Source",
  ];
  const rows = orders.map((o) => [
    o.number ?? "",
    o.reference,
    day(o.createdAt),
    ORDER_STATUS_LABELS[o.status] ?? o.status,
    o.paymentStatus === "paid" ? "Payée" : "Non payée",
    o.paidAt ? day(o.paidAt) : "",
    PAYMENT[o.paiement] ?? o.paiement,
    o.prenom,
    o.nom,
    o.telephone,
    o.email,
    o.adresse,
    o.quartier ?? "",
    o.ville,
    SHIPPING_LABELS[o.livraison] ?? o.livraison,
    o.shippingWeight != null ? Number(o.shippingWeight).toLocaleString("fr-FR") : "",
    o.items.map((it) => `${it.quantity} × ${it.productName}`).join(", "),
    Number(o.subtotal),
    Number(o.discount),
    Number(o.shipping),
    Number(o.paymentFee),
    Number(o.total),
    CURRENCY_SHORT[orderCurrency(o)],
    toXof(o.total, o.xofRate),
    o.deliveryPaid ? "Oui" : "Non",
    o.deliveryAmount ?? "",
    o.lot?.name ?? "",
    isOrderAlert(o.alertType) ? ORDER_ALERT_LABELS[o.alertType] : "",
    o.archivedAt ? "Oui" : "",
    o.source === "admin" ? "Saisie admin" : "Boutique en ligne",
  ]);

  // BOM : Excel lit les accents correctement.
  const csv = "﻿" + [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="commandes-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
