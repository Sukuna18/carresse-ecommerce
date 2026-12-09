import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { videoField } from "@/lib/banner-video";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { badge, eyebrow, title, copy, image, imagePosition, primaryCtaLabel, primaryCtaHref, secondaryCtaLabel, secondaryCtaHref, active, sortOrder } = body;

  const existing = await prisma.heroSlide.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Hero slide introuvable" }, { status: 404 });
  const video = videoField(body.video);
  if (video === null) return NextResponse.json({ message: "Vidéo invalide : envoyez-la depuis l'admin" }, { status: 400 });
  const finalVideo = video ?? existing.video;
  if (!finalVideo && title !== undefined && !title?.trim()) return NextResponse.json({ message: "Le titre est requis" }, { status: 400 });

  const updated = await prisma.heroSlide.update({
    where: { id: parseInt(id) },
    data: {
      ...(badge !== undefined && { badge: badge?.trim() || null }),
      ...(eyebrow !== undefined && { eyebrow: eyebrow?.trim() || null }),
      ...(title !== undefined && { title: title?.trim() ?? "" }),
      ...(video !== undefined && { video }),
      ...(copy !== undefined && { copy }),
      ...(image !== undefined && { image }),
      ...(imagePosition !== undefined && { imagePosition }),
      ...(primaryCtaLabel !== undefined && { primaryCtaLabel: primaryCtaLabel?.trim() || null }),
      ...(primaryCtaHref !== undefined && { primaryCtaHref: primaryCtaHref?.trim() || null }),
      ...(secondaryCtaLabel !== undefined && { secondaryCtaLabel: secondaryCtaLabel?.trim() || null }),
      ...(secondaryCtaHref !== undefined && { secondaryCtaHref: secondaryCtaHref?.trim() || null }),
      ...(active !== undefined && { active: Boolean(active) }),
      ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.heroSlide.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ message: "Hero slide supprimé" });
}