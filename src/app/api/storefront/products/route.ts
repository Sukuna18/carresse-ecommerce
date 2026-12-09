import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { productCardSelect, toCard } from "@/lib/storefront/productSelect";

export async function GET() {
  const products = await prisma.product.findMany({
    where: { disabled: false },
    select: productCardSelect,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    results: products.map(toCard),
    categories: [...new Set(products.map((p) => p.category))].sort(),
  });
}
