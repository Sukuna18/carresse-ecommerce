import { optionalPrice } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = parseInt(searchParams.get("limit") ?? "20");
  const search = searchParams.get("search");
  const category = searchParams.get("category");
  const disabled = searchParams.get("disabled");

  const skip = (page - 1) * limit;
  const where: Record<string, unknown> = {};
  if (disabled === "true") where.disabled = true;
  else if (disabled === "false") where.disabled = false;
  if (category) where.category = category;
  if (search) where.name = { contains: search, mode: "insensitive" };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: {
        options: { orderBy: { sortOrder: "asc" }, include: { values: { orderBy: { sortOrder: "asc" } } } },
        collections: { select: { id: true, slug: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  return NextResponse.json({
    results: products,
    total_elements: total,
    total_pages: Math.ceil(total / limit),
    page_number: page,
    page_size: limit,
    has_next: page * limit < total,
  });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { name, slug, subtitle, description, price, compareAt, priceMad, priceEur, compareAtMad, compareAtEur, badge, image, images, category, stock, weight, isNew, isBestSeller, isPreorder, options, collectionIds } = body;

  if (!name?.trim() || !slug?.trim()) {
    return NextResponse.json({ message: "Nom et slug requis" }, { status: 400 });
  }

  const existing = await prisma.product.findUnique({ where: { slug } });
  if (existing) {
    return NextResponse.json({ message: "Ce slug existe déjà" }, { status: 400 });
  }

  const product = await prisma.product.create({
    data: {
      name: name.trim(),
      slug: slug.trim(),
      subtitle: subtitle?.trim() ?? "",
      description: description?.trim() ?? "",
      price: Number(price),
      compareAt: compareAt ? Number(compareAt) : null,
      priceMad: optionalPrice(priceMad),
      priceEur: optionalPrice(priceEur),
      compareAtMad: optionalPrice(compareAtMad),
      compareAtEur: optionalPrice(compareAtEur),
      badge: badge?.trim() || null,
      image: image ?? "",
      images: images ?? [],
      category: category ?? "Autre",
      stock: Number(stock) ?? 0,
      weight: Number(weight) > 0 ? Math.min(Number(weight), 1000) : null,
      isNew: Boolean(isNew),
      isBestSeller: Boolean(isBestSeller),
      isPreorder: Boolean(isPreorder),
      ...(Array.isArray(collectionIds) && collectionIds.length
        ? { collections: { connect: collectionIds.map((id: number) => ({ id: Number(id) })) } }
        : {}),
      options: options?.length
        ? {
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
        }
        : undefined,
    },
    include: { options: { include: { values: true } } },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "Product", entiteId: product.id, details: `Produit ${product.name} créé` } });

  return NextResponse.json(product, { status: 201 });
}