import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { nom, telephone, zones, notes, disponible, actif } = body;

  const existing = await prisma.livreur.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Livreur introuvable" }, { status: 404 });

  const zonesArray = typeof zones === "string"
    ? zones.split(",").map((z: string) => z.trim()).filter(Boolean)
    : Array.isArray(zones) ? zones : undefined;

  const updated = await prisma.livreur.update({
    where: { id: parseInt(id) },
    data: {
      ...(nom !== undefined && { nom: nom.trim() }),
      ...(telephone !== undefined && { telephone: telephone.trim() }),
      ...(zonesArray !== undefined && { zones: zonesArray }),
      ...(notes !== undefined && { notes: notes?.trim() || null }),
      ...(disponible !== undefined && { disponible: Boolean(disponible) }),
      ...(actif !== undefined && { actif: Boolean(actif) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.livreur.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Livreur supprimé" });
}