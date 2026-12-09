import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signCustomerToken, CUSTOMER_COOKIE } from "@/lib/customer-auth";
import bcrypt from "bcryptjs";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ message: "Email et mot de passe requis" }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { email: String(email).toLowerCase() } });
    if (!customer || !customer.actif) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, customer.password);
    if (!valid) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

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

    const response = NextResponse.json({ customer: safe, token });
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
