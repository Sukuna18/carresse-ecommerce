/**
 * Sessions annulables (comme jamal_nadir). Le jeton JWT reste dans un cookie httpOnly, mais il ne
 * suffit plus : il porte un identifiant de session (`sid`) qui doit exister en base. Se déconnecter
 * ou changer son mot de passe supprime la ligne, et le jeton ne vaut plus rien, même s'il a été volé.
 */
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

export type SessionKind = "admin" | "client";

const DAY = 24 * 60 * 60 * 1000;

export async function createSession(kind: SessionKind, subjectId: number, days: number) {
  const id = randomBytes(32).toString("hex");
  const now = Date.now();
  await prisma.authSession.create({ data: { id, kind, subjectId, expiresAt: new Date(now + days * DAY) } });
  // Ménage de temps en temps : les sessions expirées ne servent plus à rien.
  if (Math.random() < 0.05) {
    await prisma.authSession.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }).catch(() => {});
  }
  return id;
}

export async function sessionActive(kind: SessionKind, sid: unknown, subjectId: unknown) {
  if (typeof sid !== "string" || typeof subjectId !== "number") return false;
  const session = await prisma.authSession.findUnique({ where: { id: sid }, select: { kind: true, subjectId: true, expiresAt: true } });
  return Boolean(session && session.kind === kind && session.subjectId === subjectId && session.expiresAt > new Date());
}

export async function endSession(sid: unknown) {
  if (typeof sid !== "string") return;
  await prisma.authSession.deleteMany({ where: { id: sid } }).catch(() => {});
}

/** Ferme toutes les sessions d'un compte, sauf éventuellement celle en cours. */
export async function endAllSessions(kind: SessionKind, subjectId: number, exceptSid?: string) {
  await prisma.authSession.deleteMany({ where: { kind, subjectId, ...(exceptSid ? { id: { not: exceptSid } } : {}) } });
}
