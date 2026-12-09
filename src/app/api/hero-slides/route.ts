import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { videoField } from "@/lib/banner-video";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const slides = await prisma.heroSlide.findMany({ orderBy: { sortOrder: "asc" } });
  return NextResponse.json({ results: slides, total_elements: slides.length, total_pages: 1, page_number: 1, page_size: slides.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { badge, eyebrow, title, copy, image, imagePosition, primaryCtaLabel, primaryCtaHref, secondaryCtaLabel, secondaryCtaHref, active, sortOrder } = body;

  const video = videoField(body.video);
  if (video === null) return NextResponse.json({ message: "Vidéo invalide : envoyez-la depuis l'admin" }, { status: 400 });
  // Une vidéo peut se passer de titre ; une photo, non.
  if (!video && !title?.trim()) return NextResponse.json({ message: "Le titre est requis" }, { status: 400 });
  if (!image) return NextResponse.json({ message: video ? "L'image de couverture est requise" : "L'image est requise" }, { status: 400 });

  const slide = await prisma.heroSlide.create({
    data: {
      badge: badge?.trim() || null,
      eyebrow: eyebrow?.trim() || null,
      title: title?.trim() ?? "",
      video: video ?? "",
      copy: copy?.trim() || "",
      image,
      imagePosition: imagePosition ?? "center",
      primaryCtaLabel: primaryCtaLabel?.trim() || null,
      primaryCtaHref: primaryCtaHref?.trim() || null,
      secondaryCtaLabel: secondaryCtaLabel?.trim() || null,
      secondaryCtaHref: secondaryCtaHref?.trim() || null,
      active: Boolean(active ?? true),
      sortOrder: Number(sortOrder) || 0,
    },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "HeroSlide", entiteId: slide.id, details: `Hero slide créé` } });
  return NextResponse.json(slide, { status: 201 });
}