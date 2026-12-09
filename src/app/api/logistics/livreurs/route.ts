import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const livreurs = await prisma.livreur.findMany({
    include: { _count: { select: { livraisons: true } } },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ results: livreurs, total_elements: livreurs.length, total_pages: 1, page_number: 1, page_size: livreurs.length, has_next: false });
}

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const body = await req.json();
  const { nom, telephone, zones, notes } = body;

  if (!nom?.trim()) return NextResponse.json({ message: "Le nom est requis" }, { status: 400 });
  if (!telephone?.trim()) return NextResponse.json({ message: "Le téléphone est requis" }, { status: 400 });

  const zonesArray = typeof zones === "string"
    ? zones.split(",").map((z: string) => z.trim()).filter(Boolean)
    : Array.isArray(zones) ? zones : [];

  const livreur = await prisma.livreur.create({
    data: {
      nom: nom.trim(),
      telephone: telephone.trim(),
      zones: zonesArray,
      notes: notes?.trim() || null,
    },
  });

  await prisma.auditLog.create({ data: { action: "CREATE", entite: "Livreur", entiteId: livreur.id, details: `Livreur ${livreur.nom} créé` } });
  return NextResponse.json(livreur, { status: 201 });
}