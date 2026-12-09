import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { name, slug, description, image, productCategory, featured, sortOrder } = body;

  const existing = await prisma.collection.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Collection introuvable" }, { status: 404 });

  if (slug && slug !== existing.slug) {
    const conflict = await prisma.collection.findUnique({ where: { slug } });
    if (conflict) return NextResponse.json({ message: "Ce slug existe déjà" }, { status: 400 });
  }

  const updated = await prisma.collection.update({
    where: { id: parseInt(id) },
    data: {
      ...(name !== undefined && { name: name.trim() }),
      ...(slug !== undefined && { slug: slug.trim() }),
      ...(description !== undefined && { description: description?.trim() || null }),
      ...(image !== undefined && { image }),
      ...(productCategory !== undefined && { productCategory: productCategory?.trim() || null }),
      ...(featured !== undefined && { featured: Boolean(featured) }),
      ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  await prisma.collection.delete({ where: { id: parseInt(id) } });
  await prisma.auditLog.create({ data: { action: "DELETE", entite: "Collection", entiteId: parseInt(id) } });
  return NextResponse.json({ message: "Collection supprimée" });
}