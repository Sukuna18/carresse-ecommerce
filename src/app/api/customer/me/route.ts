import { NextRequest, NextResponse } from "next/server";
import { INVALID_PHONE, normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";

const SAFE_SELECT = {
  id: true, email: true, nom: true, prenom: true,
  telephone: true, adresse: true, quartier: true, ville: true,
} as const;

export async function GET(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const customer = await prisma.customer.findUnique({
    where: { id: auth.customerId },
    select: SAFE_SELECT,
  });
  if (!customer) return NextResponse.json({ message: "Introuvable" }, { status: 404 });

  return NextResponse.json({ customer });
}

export async function PUT(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const body = await req.json();
  const { nom, prenom, telephone, adresse, quartier, ville } = body;

  if (!prenom?.trim() || !nom?.trim() || !telephone?.trim()) {
    return NextResponse.json({ message: "Nom, prénom et téléphone requis" }, { status: 400 });
  }
  const phone = normalizePhoneNumber(String(telephone));
  if (!phone) return NextResponse.json({ message: INVALID_PHONE }, { status: 400 });

  const customer = await prisma.customer.update({
    where: { id: auth.customerId },
    data: {
      nom: nom.trim(),
      prenom: prenom.trim(),
      telephone: phone,
      adresse: adresse?.trim() || null,
      quartier: quartier?.trim() || null,
      ville: ville?.trim() || null,
    },
    select: SAFE_SELECT,
  });

  return NextResponse.json({ customer });
}
