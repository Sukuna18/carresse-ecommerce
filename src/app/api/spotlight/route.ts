import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const spotlights = await prisma.spotlight.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json({ results: spotlights, total_elements: spotlights.length, total_pages: 1, page_number: 1, page_size: spotlights.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { badge, title, copy, image, primaryCtaLabel, primaryCtaHref, secondaryCtaLabel, secondaryCtaHref, active } = body;

  if (!title?.trim()) return NextResponse.json({ message: "Le titre est requis" }, { status: 400 });
  if (!image) return NextResponse.json({ message: "L'image est requise" }, { status: 400 });

  const spotlight = await prisma.spotlight.create({
    data: {
      badge: badge?.trim() || null,
      title: title.trim(),
      copy: copy?.trim() || "",
      image,
      primaryCtaLabel: primaryCtaLabel?.trim() || null,
      primaryCtaHref: primaryCtaHref?.trim() || null,
      secondaryCtaLabel: secondaryCtaLabel?.trim() || null,
      secondaryCtaHref: secondaryCtaHref?.trim() || null,
      active: Boolean(active ?? true),
    },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "Spotlight", entiteId: spotlight.id, details: `Spotlight créé` } });
  return NextResponse.json(spotlight, { status: 201 });
}