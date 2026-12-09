import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { productCardSelect, toCard } from "@/lib/storefront/productSelect";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  const collection = await prisma.collection.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, description: true, image: true },
  });

  if (!collection) {
    return NextResponse.json({ error: "Collection introuvable" }, { status: 404 });
  }

  // Produits liés explicitement à la collection (relation directe)
  const products = await prisma.product.findMany({
    where: { disabled: false, collections: { some: { id: collection.id } } },
    select: productCardSelect,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ collection, results: products.map(toCard) });
}
