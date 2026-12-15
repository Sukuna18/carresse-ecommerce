import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";

const PRODUCT_SELECT = {
  id: true, slug: true, name: true, subtitle: true,
  price: true, compareAt: true, priceMad: true, priceEur: true, compareAtMad: true, compareAtEur: true, badge: true, image: true,
} as const;

export async function GET(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const favorites = await prisma.favorite.findMany({
    where: { customerId: auth.customerId },
    orderBy: { createdAt: "desc" },
    select: { product: { select: PRODUCT_SELECT } },
  });

  const products = favorites
    .map((f) => f.product)
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return NextResponse.json({ results: products });
}

export async function POST(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const { productId } = await req.json();
  if (!productId) return NextResponse.json({ message: "productId requis" }, { status: 400 });

  await prisma.favorite.upsert({
    where: { customerId_productId: { customerId: auth.customerId, productId: Number(productId) } },
    update: {},
    create: { customerId: auth.customerId, productId: Number(productId) },
  });

  return NextResponse.json({ message: "Ajouté aux favoris" }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const productId = Number(new URL(req.url).searchParams.get("productId"));
  if (!productId) return NextResponse.json({ message: "productId requis" }, { status: 400 });

  await prisma.favorite.deleteMany({
    where: { customerId: auth.customerId, productId },
  });

  return NextResponse.json({ message: "Retiré des favoris" });
}
