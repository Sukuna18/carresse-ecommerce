import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signCustomerToken, CUSTOMER_COOKIE } from "@/lib/customer-auth";
import bcrypt from "bcryptjs";
import { burnPasswordCheck } from "@/lib/dummy-hash";
import { beginLoginAttempt, loginSucceeded, tooManyLogins } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ message: "Email et mot de passe requis" }, { status: 400 });
    }
    // Force brute, comme jamal_nadir : blocage par appareil (e-mail + IP), jamais du compte partout.
    const { lockedFor, delayMs } = beginLoginAttempt(req, "client", String(email));
    if (lockedFor > 0) return NextResponse.json(tooManyLogins(lockedFor), { status: 429 });
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));

    const customer = await prisma.customer.findUnique({ where: { email: String(email).toLowerCase() } });
    if (!customer || !customer.actif) {
      await burnPasswordCheck(String(password));
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, customer.password);
    if (!valid) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    loginSucceeded(req, "client", String(email));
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

    const response = NextResponse.json({ customer: safe });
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
