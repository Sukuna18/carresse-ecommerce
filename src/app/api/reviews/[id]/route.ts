import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { approved } = body;

  const existing = await prisma.review.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Avis introuvable" }, { status: 404 });

  const updated = await prisma.review.update({
    where: { id: parseInt(id) },
    data: { approved: Boolean(approved) },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.review.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Avis supprimé" });
}