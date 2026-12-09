import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { generateReference } from "@/utils/helper";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const search = searchParams.get("search");

  const where: Record<string, unknown> = {};
  if (status && status !== "all") where.status = status;
  if (search) {
    where.OR = [
      { prenom: { contains: search, mode: "insensitive" } },
      { nom: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { telephone: { contains: search, mode: "insensitive" } },
      { paymentRef: { contains: search, mode: "insensitive" } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    include: { items: true, lot: { select: { id: true, name: true, mode: true, status: true, eta: true, departedAt: true, arrivedAt: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ results: orders, total_elements: orders.length, total_pages: 1, page_number: 1, page_size: orders.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { prenom, nom, email, telephone, country, countryCode, adresse, ville, livraison, paiement, items, subtotal, total } = body;

  if (!prenom?.trim() || !nom?.trim() || !email?.trim()) {
    return NextResponse.json({ message: "Coordonnées client incomplètes" }, { status: 400 });
  }

  const reference = generateReference("CMD");
  const order = await prisma.order.create({
    data: {
      reference,
      prenom: prenom.trim(),
      nom: nom.trim(),
      email: email.trim(),
      telephone: telephone ?? "",
      country: country ?? "Sénégal",
      countryCode: countryCode ?? "+221",
      adresse: adresse ?? "",
      ville: ville ?? "",
      livraison: livraison ?? "standard",
      paiement: paiement ?? "livraison",
      subtotal: Number(subtotal) ?? Number(total) ?? 0,
      total: Number(total) ?? 0,
      items: {
        create: (items ?? []).map((it: { productName: string; productImage?: string; price: number; quantity: number; selectedOptions?: unknown }) => ({
          productName: it.productName,
          productImage: it.productImage ?? "",
          price: Number(it.price),
          quantity: Number(it.quantity),
          selectedOptions: it.selectedOptions ?? [],
        })),
      },
    },
    include: { items: true },
  });

  return NextResponse.json(order, { status: 201 });
}