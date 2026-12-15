import { optionalPrice } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id: parseInt(id) },
    include: {
      options: { orderBy: { sortOrder: "asc" }, include: { values: { orderBy: { sortOrder: "asc" } } } },
      collections: { select: { id: true, slug: true, name: true } },
    },
  });

  if (!product) return NextResponse.json({ message: "Produit introuvable" }, { status: 404 });
  return NextResponse.json(product);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { name, slug, subtitle, description, price, compareAt, priceMad, priceEur, compareAtMad, compareAtEur, badge, image, images, category, stock, weight, disabled, isNew, isBestSeller, isPreorder, options, collectionIds } = body;

  const existing = await prisma.product.findUnique({ where: { id: parseInt(id) } });
  if (!existing) return NextResponse.json({ message: "Produit introuvable" }, { status: 404 });

  if (slug && slug !== existing.slug) {
    const conflict = await prisma.product.findUnique({ where: { slug } });
    if (conflict) return NextResponse.json({ message: "Ce slug existe déjà" }, { status: 400 });
  }

  const updated = await prisma.product.update({
    where: { id: parseInt(id) },
    data: {
      ...(name !== undefined && { name: name.trim() }),
      ...(slug !== undefined && { slug: slug.trim() }),
      ...(subtitle !== undefined && { subtitle }),
      ...(description !== undefined && { description }),
      ...(price !== undefined && { price: Number(price) }),
      ...(compareAt !== undefined && { compareAt: compareAt ? Number(compareAt) : null }),
      ...(priceMad !== undefined && { priceMad: optionalPrice(priceMad) }),
      ...(priceEur !== undefined && { priceEur: optionalPrice(priceEur) }),
      ...(compareAtMad !== undefined && { compareAtMad: optionalPrice(compareAtMad) }),
      ...(compareAtEur !== undefined && { compareAtEur: optionalPrice(compareAtEur) }),
      ...(badge !== undefined && { badge: badge?.trim() || null }),
      ...(image !== undefined && { image }),
      ...(images !== undefined && { images }),
      ...(category !== undefined && { category }),
      ...(stock !== undefined && { stock: Number(stock) }),
      ...(weight !== undefined && { weight: Number(weight) > 0 ? Math.min(Number(weight), 1000) : null }),
      ...(disabled !== undefined && { disabled: Boolean(disabled) }),
      ...(isNew !== undefined && { isNew: Boolean(isNew) }),
      ...(isBestSeller !== undefined && { isBestSeller: Boolean(isBestSeller) }),
      ...(isPreorder !== undefined && { isPreorder: Boolean(isPreorder) }),
      ...(Array.isArray(collectionIds) && {
        collections: { set: collectionIds.map((cid: number) => ({ id: Number(cid) })) },
      }),
      ...(options !== undefined && {
        options: {
          deleteMany: {},
          create: options.map((opt: { name: string; sortOrder?: number; values: { value: string; image?: string; sortOrder?: number }[] }) => ({
            name: opt.name,
            sortOrder: opt.sortOrder ?? 0,
            values: {
              create: (opt.values ?? []).map((v) => ({
                value: v.value,
                image: v.image ?? null,
                sortOrder: v.sortOrder ?? 0,
              })),
            },
          })),
        },
      }),
    },
    include: {
      options: { include: { values: true } },
      collections: { select: { id: true, slug: true, name: true } },
    },
  });

  await prisma.auditLog.create({ data: { action: "UPDATE", entite: "Product", entiteId: updated.id, details: `Produit ${updated.name} modifié` } });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { id } = await params;
  const productId = parseInt(id);

  const existing = await prisma.product.findUnique({ where: { id: productId } });
  if (!existing) return NextResponse.json({ message: "Produit introuvable" }, { status: 404 });

  // Suppression définitive. Les lignes de commande conservent le nom/l'image
  // du produit (productId passe à null), l'historique des commandes reste intact.
  await prisma.product.delete({ where: { id: productId } });
  await prisma.auditLog.create({
    data: { action: "DELETE", entite: "Product", entiteId: productId, details: `Produit « ${existing.name} » supprimé` },
  });
  return NextResponse.json({ message: "Produit supprimé" });
}