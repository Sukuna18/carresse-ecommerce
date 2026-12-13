import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { adminSessionResponse } from "@/lib/admin-session";
import { isTrustedDevice, maskEmail, otpAvailable, otpRecipient, startAdminOtp, TRUSTED_DEVICE_COOKIE } from "@/lib/admin-otp";
import { burnPasswordCheck } from "@/lib/dummy-hash";
import { beginLoginAttempt, loginSucceeded, tooManyLogins } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ message: "Email et mot de passe requis" }, { status: 400 });
    }
    // Force brute, comme jamal_nadir : blocage par appareil (e-mail + IP), jamais du compte partout.
    const { lockedFor, delayMs } = beginLoginAttempt(req, "admin", String(email));
    if (lockedFor > 0) return NextResponse.json(tooManyLogins(lockedFor), { status: 429 });
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.actif) {
      await burnPasswordCheck(String(password));
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json({ message: "Identifiants invalides" }, { status: 401 });
    }

    loginSucceeded(req, "admin", String(email));

    // Deuxième étape (comme jamal_nadir) : un code par e-mail, sauf sur un appareil de confiance (30 jours).
    const trusted = isTrustedDevice(req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value, user.id);
    if (!trusted && otpAvailable()) {
      const to = otpRecipient(user.email);
      const { challenge, sent } = await startAdminOtp(user.id, to);
      if (!sent) {
        return NextResponse.json({ message: "Le code n'a pas pu être envoyé par e-mail. Réessayez dans un instant." }, { status: 502 });
      }
      return NextResponse.json({ otp: true, challenge, sentTo: maskEmail(to) });
    }

    return adminSessionResponse(user);
  } catch {
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}