import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { value, minOrder, maxUses, expiresAt, active } = body;

  const existing = await prisma.promoCode.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Code promo introuvable" }, { status: 404 });

  const updated = await prisma.promoCode.update({
    where: { id: parseInt(id) },
    data: {
      ...(value !== undefined && { value: Number(value) }),
      ...(minOrder !== undefined && { minOrder: minOrder ? Number(minOrder) : null }),
      ...(maxUses !== undefined && { maxUses: maxUses ? Number(maxUses) : null }),
      ...(expiresAt !== undefined && { expiresAt: expiresAt ? new Date(expiresAt) : null }),
      ...(active !== undefined && { active: Boolean(active) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.promoCode.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Code promo supprimé" });
}