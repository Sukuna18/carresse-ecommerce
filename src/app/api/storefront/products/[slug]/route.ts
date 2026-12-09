import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      options: {
        orderBy: { sortOrder: "asc" },
        include: { values: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });

  if (!product || product.disabled) {
    return NextResponse.json({ message: "Produit introuvable" }, { status: 404 });
  }

  const reviews = await prisma.review.findMany({
    where: { productSlug: slug, approved: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ product, reviews });
}