import { NextResponse } from "next/server";
import { signToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type AdminUser = { id: number; email: string; role: string; nom: string; prenom: string };

/** Ouvre la session admin (cookie httpOnly) et la note au journal. Après le mot de passe, ou après le code. */
export async function adminSessionResponse(user: AdminUser) {
  const token = await signToken({ userId: user.id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom });
  const response = NextResponse.json({
    user: { userId: user.id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom },
  });
  response.cookies.set("auth_token", token, {
    // Illisible par JavaScript : une faille XSS ne peut pas voler la session.
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
  await prisma.auditLog.create({
    data: { action: "LOGIN", entite: "User", entiteId: user.id, details: `Connexion de ${user.email}` },
  });
  return response;
}
