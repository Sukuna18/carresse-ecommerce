import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signToken } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { loginAllowed, loginSucceeded, TOO_MANY_LOGINS } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ message: "Email et mot de passe requis" }, { status: 400 });
    }
    // Force brute : quelques essais par compte et par IP, puis 15 minutes d'attente.
    if (!loginAllowed(req, "admin", String(email))) {
      return NextResponse.json(TOO_MANY_LOGINS, { status: 429 });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.actif) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    loginSucceeded("admin", String(email));
    const token = await signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      nom: user.nom,
      prenom: user.prenom,
    });

    const response = NextResponse.json({
      user: {
        userId: user.id,
        email: user.email,
        role: user.role,
        nom: user.nom,
        prenom: user.prenom,
      },
    });

    response.cookies.set("auth_token", token, {
      // Illisible par JavaScript : une faille XSS ne peut pas voler la session.
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    // Journal de connexion
    await prisma.auditLog.create({
      data: {
        action: "LOGIN",
        entite: "User",
        entiteId: user.id,
        details: `Connexion de ${user.email}`,
      },
    });

    return response;
  } catch {
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}