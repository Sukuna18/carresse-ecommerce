import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signCustomerToken, CUSTOMER_COOKIE } from "@/lib/customer-auth";
import bcrypt from "bcryptjs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { nom, prenom, telephone, email, adresse, quartier, ville, password } = body;

    if (!prenom?.trim() || !nom?.trim() || !telephone?.trim() || !email?.trim() || !password) {
      return NextResponse.json(
        { message: "Nom, prénom, téléphone, email et mot de passe sont requis" },
        { status: 400 },
      );
    }
    if (String(password).length < 6) {
      return NextResponse.json({ message: "Mot de passe : 6 caractères minimum" }, { status: 400 });
    }

    const existing = await prisma.customer.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      return NextResponse.json({ message: "Un compte existe déjà avec cet email" }, { status: 409 });
    }

    const hashed = await bcrypt.hash(password, 10);
    const customer = await prisma.customer.create({
      data: {
        email: email.toLowerCase(),
        password: hashed,
        nom: nom.trim(),
        prenom: prenom.trim(),
        telephone: telephone.trim(),
        adresse: adresse?.trim() || null,
        quartier: quartier?.trim() || null,
        ville: ville?.trim() || null,
      },
    });

    const token = await signCustomerToken({
      customerId: customer.id,
      email: customer.email,
      nom: customer.nom,
      prenom: customer.prenom,
    });

    const safe = {
      id: customer.id, email: customer.email, nom: customer.nom, prenom: customer.prenom,
      telephone: customer.telephone, adresse: customer.adresse, quartier: customer.quartier, ville: customer.ville,
    };

    const response = NextResponse.json({ customer: safe, token }, { status: 201 });
    response.cookies.set(CUSTOMER_COOKIE, token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
    return response;
  } catch {
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
