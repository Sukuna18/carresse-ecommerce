import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { badge, title, copy, image, primaryCtaLabel, primaryCtaHref, secondaryCtaLabel, secondaryCtaHref, active } = body;

  const existing = await prisma.spotlight.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Spotlight introuvable" }, { status: 404 });

  const updated = await prisma.spotlight.update({
    where: { id: parseInt(id) },
    data: {
      ...(badge !== undefined && { badge: badge?.trim() || null }),
      ...(title !== undefined && { title: title.trim() }),
      ...(copy !== undefined && { copy }),
      ...(image !== undefined && { image }),
      ...(primaryCtaLabel !== undefined && { primaryCtaLabel: primaryCtaLabel?.trim() || null }),
      ...(primaryCtaHref !== undefined && { primaryCtaHref: primaryCtaHref?.trim() || null }),
      ...(secondaryCtaLabel !== undefined && { secondaryCtaLabel: secondaryCtaLabel?.trim() || null }),
      ...(secondaryCtaHref !== undefined && { secondaryCtaHref: secondaryCtaHref?.trim() || null }),
      ...(active !== undefined && { active: Boolean(active) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.spotlight.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Spotlight supprimé" });
}