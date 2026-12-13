import { NextRequest, NextResponse } from "next/server";
import { checkAdminOtp, setTrustedDevice } from "@/lib/admin-otp";
import { adminSessionResponse } from "@/lib/admin-session";
import { prisma } from "@/lib/prisma";

/** Connexion admin, étape 2 : le code reçu par e-mail ouvre la session (et peut rendre l'appareil de confiance). */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as { challenge?: unknown; code?: unknown; remember?: unknown } | null;
    const challenge = typeof body?.challenge === "string" ? body.challenge : "";
    const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";
    const result = await checkAdminOtp(challenge, code);
    if ("error" in result) return NextResponse.json({ message: result.error }, { status: 400 });

    const user = await prisma.user.findUnique({ where: { id: result.userId } });
    if (!user || !user.actif) return NextResponse.json({ message: "Compte désactivé" }, { status: 401 });

    const response = await adminSessionResponse(user);
    if (body?.remember === true) setTrustedDevice(response, user.id);
    return response;
  } catch (error) {
    console.error("[auth/login/verify]", error);
    return NextResponse.json({ message: "Erreur de vérification" }, { status: 500 });
  }
}
