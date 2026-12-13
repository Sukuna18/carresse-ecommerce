import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { clientIp, memoryLimit, tooManyLogins } from "@/lib/rate-limit";
import { endAllSessions } from "@/lib/sessions";

/** Comme nadirbeauty : 12 caractères minimum (une phrase de plusieurs mots est idéale). */
const MIN_LENGTH = 12;

const schema = z.object({
  currentPassword: z.string().min(1, "Mot de passe actuel requis"),
  newPassword: z.string().min(MIN_LENGTH, `Le nouveau mot de passe doit faire au moins ${MIN_LENGTH} caractères.`).max(200),
});

/**
 * POST /api/auth/password { currentPassword, newPassword } — page Admin → Mot de passe (comme nadirbeauty).
 * L'admin connecté change son propre mot de passe ; ses autres sessions sont fermées.
 */
export async function POST(req: NextRequest) {
  const auth = await verifyAuth(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  // Deviner le mot de passe actuel depuis une session volée : 10 essais / 15 min par compte + IP.
  if (!memoryLimit(`admin-password:${auth.userId}:${clientIp(req)}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json(tooManyLogins(15), { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Données invalides" }, { status: 400 });
  }
  const { currentPassword, newPassword } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: auth.userId } });
  if (!user || !user.actif) return NextResponse.json({ message: "Compte introuvable" }, { status: 404 });
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    // 400 et non 401 : côté admin, un 401 veut dire « session expirée » et déconnecte.
    return NextResponse.json({ message: "Mot de passe actuel incorrect." }, { status: 400 });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json({ message: "Le nouveau mot de passe doit être différent de l'actuel." }, { status: 400 });
  }

  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 12) } });
  // Les autres appareils (dont un éventuel voleur de session) sont déconnectés ; celui-ci reste connecté.
  await endAllSessions("admin", user.id, auth.sid);
  return NextResponse.json({ ok: true });
}
