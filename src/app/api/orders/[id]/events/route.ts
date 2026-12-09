import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

const schema = z.object({
  message: z.string().trim().min(1).max(2000),
  /** « receipt » : trace d'un envoi de reçu/facture (WhatsApp, e-mail). */
  kind: z.enum(["comment", "receipt"]).optional(),
});

/** Commentaire interne sur une commande (visible seulement par l'équipe). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Commentaire vide" }, { status: 400 });

  const order = await prisma.order.findUnique({ where: { id: parseInt(id) }, select: { id: true } });
  if (!order) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });

  const log = await prisma.auditLog.create({
    data: { action: parsed.data.kind === "receipt" ? "RECEIPT" : "COMMENT", entite: "Order", entiteId: order.id, details: parsed.data.message },
  });
  return NextResponse.json(log, { status: 201 });
}
