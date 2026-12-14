import { NextRequest, NextResponse } from "next/server";
import { INVALID_PHONE, normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { signCustomerToken, CUSTOMER_COOKIE } from "@/lib/customer-auth";
import bcrypt from "bcryptjs";
import { clientIp, memoryLimit, TOO_MANY_REQUESTS } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    // Création de comptes en rafale (robot) : filet par IP large (IP partagée chez Orange),
    // comme la connexion client de jamal_nadir.
    if (!memoryLimit(`register:ip:${clientIp(req)}`, 150, 15 * 60 * 1000)) {
      return NextResponse.json(TOO_MANY_REQUESTS, { status: 429 });
    }
    const body = await req.json();
    const { nom, prenom, telephone, email, adresse, quartier, ville, password } = body;

    if (!prenom?.trim() || !nom?.trim() || !telephone?.trim() || !email?.trim() || !password) {
      return NextResponse.json(
        { message: "Nom, prénom, téléphone, email et mot de passe sont requis" },
        { status: 400 },
      );
    }
    const phone = normalizePhoneNumber(String(telephone));
    if (!phone) return NextResponse.json({ message: INVALID_PHONE }, { status: 400 });
    if (String(password).length < 8) {
      return NextResponse.json({ message: "Mot de passe : 8 caractères minimum" }, { status: 400 });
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
        telephone: phone,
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

    const response = NextResponse.json({ customer: safe }, { status: 201 });
    response.cookies.set(CUSTOMER_COOKIE, token, {
      // Illisible par JavaScript : une faille XSS ne peut pas voler la session.
      httpOnly: true,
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
