import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const codes = await prisma.promoCode.findMany({
    include: { _count: { select: { uses: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ results: codes, total_elements: codes.length, total_pages: 1, page_number: 1, page_size: codes.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { code, type, value, minOrder, maxUses, expiresAt, active } = body;

  if (!code?.trim()) return NextResponse.json({ message: "Le code est requis" }, { status: 400 });
  if (!type || !["percent", "fixed"].includes(type)) return NextResponse.json({ message: "Type invalide" }, { status: 400 });
  if (!value || Number(value) <= 0) return NextResponse.json({ message: "La valeur doit être positive" }, { status: 400 });

  const normalizedCode = code.trim().toUpperCase();
  const existing = await prisma.promoCode.findUnique({ where: { code: normalizedCode } });
  if (existing) return NextResponse.json({ message: "Ce code existe déjà" }, { status: 400 });

  const promo = await prisma.promoCode.create({
    data: {
      code: normalizedCode,
      type,
      value: Number(value),
      minOrder: minOrder ? Number(minOrder) : null,
      maxUses: maxUses ? Number(maxUses) : null,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      active: Boolean(active ?? true),
    },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "PromoCode", entiteId: promo.id, details: `Code promo ${promo.code} créé` } });
  return NextResponse.json(promo, { status: 201 });
}