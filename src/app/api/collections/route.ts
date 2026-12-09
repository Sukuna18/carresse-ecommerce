import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const featured = searchParams.get("featured");

  const where: Record<string, unknown> = {};
  if (featured === "true") where.featured = true;

  const collections = await prisma.collection.findMany({
    where,
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ results: collections, total_elements: collections.length, total_pages: 1, page_number: 1, page_size: collections.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { name, slug, description, image, productCategory, featured, sortOrder } = body;

  if (!name?.trim() || !slug?.trim()) {
    return NextResponse.json({ message: "Nom et slug requis" }, { status: 400 });
  }

  const existing = await prisma.collection.findUnique({ where: { slug } });
  if (existing) return NextResponse.json({ message: "Ce slug existe déjà" }, { status: 400 });

  const collection = await prisma.collection.create({
    data: {
      name: name.trim(),
      slug: slug.trim(),
      description: description?.trim() || null,
      image: image ?? "",
      productCategory: productCategory?.trim() || null,
      featured: Boolean(featured),
      sortOrder: Number(sortOrder) ?? 0,
    },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "Collection", entiteId: collection.id, details: `Collection ${collection.name} créée` } });
  return NextResponse.json(collection, { status: 201 });
}