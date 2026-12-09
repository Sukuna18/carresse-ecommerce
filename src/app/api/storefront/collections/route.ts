import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const collections = await prisma.collection.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      image: true,
      featured: true,
      productCategory: true,
      _count: { select: { products: { where: { disabled: false } } } },
    },
  });

  return NextResponse.json({
    results: collections.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })),
  });
}
