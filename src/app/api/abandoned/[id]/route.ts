import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

/**
 * POST { kind: "cart" | "order", action: "reminded" | "dismiss" } — note la
 * relance WhatsApp qui vient d'être ouverte, ou retire un panier de la liste.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const id = Number((await params).id) || 0;
  const body = (await req.json().catch(() => ({}))) as { kind?: unknown; action?: unknown };

  if (body.kind === "cart") {
    if (body.action === "reminded") {
      const done = await prisma.abandonedCheckout.updateMany({ where: { id }, data: { remindedAt: new Date(), reminderCount: { increment: 1 } } });
      return done.count ? NextResponse.json({ ok: true }) : NextResponse.json({ message: "Panier introuvable" }, { status: 404 });
    }
    if (body.action === "dismiss") {
      const done = await prisma.abandonedCheckout.updateMany({ where: { id, status: "open" }, data: { status: "dismissed" } });
      return done.count ? NextResponse.json({ ok: true }) : NextResponse.json({ message: "Panier introuvable" }, { status: 404 });
    }
  }

  if (body.kind === "order" && body.action === "reminded") {
    const done = await prisma.order.updateMany({ where: { id }, data: { paymentReminderAt: new Date(), paymentReminderCount: { increment: 1 } } });
    if (!done.count) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
    await prisma.auditLog.create({ data: { action: "RECEIPT", entite: "Order", entiteId: id, details: "Relance de paiement envoyée sur WhatsApp" } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ message: "Action inconnue" }, { status: 400 });
}
