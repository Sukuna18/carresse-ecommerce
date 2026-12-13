/**
 * Connexion admin, deuxième étape (repris de jamal_nadir) : un code à 6 chiffres envoyé par e-mail
 * après le mot de passe.
 * - Code : 10 minutes, 5 essais, gardé haché en base (jamais en clair).
 * - « Se souvenir de cet appareil » : un cookie signé, 30 jours, qui évite le code sur cet appareil.
 * - Sans envoi d'e-mails configuré (RESEND_API_KEY + MAIL_FROM), la connexion reste au mot de passe seul.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { BRAND } from "@/config/brand";
import { emailConfigured, sendEmail } from "@/lib/email";
import { jwtSecret } from "@/lib/jwt-secret";
import { prisma } from "@/lib/prisma";

const SHOP_NAME = BRAND.name;
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_TRIES = 5;
export const TRUSTED_DEVICE_COOKIE = "admin_device";
export const TRUSTED_DAYS = 30;

function hashCode(challenge: string, code: string) {
  return createHash("sha256").update(`${jwtSecret()}|admin-otp|${challenge}|${code}`).digest("hex");
}

/**
 * Où part le code (jamais affiché sur le site) : l'admin principal (ADMIN_EMAIL) le reçoit sur
 * ADMIN_OTP_EMAIL (sinon l'adresse des alertes) ; tout autre admin dans sa propre boîte.
 */
export function otpRecipient(email: string) {
  const main = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (main && email.trim().toLowerCase() !== main) return email;
  return process.env.ADMIN_OTP_EMAIL || process.env.ADMIN_ALERT_EMAIL || email;
}

/** « a•••@gmail.com » pour l'écran. */
export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : "votre boîte mail";
}

/** L'étape du code peut avoir lieu (e-mails configurés). Sinon, mot de passe seul. */
export function otpAvailable() {
  return emailConfigured();
}

/** Nouveau code pour cet admin, envoyé par e-mail. Rend le « challenge » que le navigateur renverra avec le code. */
export async function startAdminOtp(userId: number, to: string) {
  const challenge = randomBytes(24).toString("hex");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  await prisma.adminOtp.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => {});
  await prisma.adminOtp.create({
    data: { id: challenge, userId, hash: hashCode(challenge, code), expiresAt: new Date(now.getTime() + CODE_TTL_MS) },
  });
  const sent = await sendEmail({
    to,
    subject: `${code} — votre code de connexion ${SHOP_NAME}`,
    text: `Votre code de connexion à l'espace boutique ${SHOP_NAME} : ${code}\n\nIl est valable 10 minutes. Si ce n'est pas vous qui essayez de vous connecter, changez votre mot de passe.`,
    html: `<div style="font-family:Arial,sans-serif;color:#1C1917"><p>Votre code de connexion à l'espace boutique ${SHOP_NAME} :</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0">${code}</p><p style="color:#78716C">Il est valable 10 minutes. Si ce n'est pas vous qui essayez de vous connecter, changez votre mot de passe.</p></div>`,
  });
  return { challenge, sent: sent.ok };
}

/** Vérifie le code : l'identifiant de l'admin, ou pourquoi non. 5 mauvais codes = il en faut un nouveau. */
export async function checkAdminOtp(challenge: string, code: string): Promise<{ userId: number } | { error: string }> {
  if (!/^[a-f0-9]{48}$/.test(challenge) || !/^\d{6}$/.test(code)) return { error: "Code invalide" };
  const row = await prisma.adminOtp.findUnique({ where: { id: challenge } });
  if (!row || row.expiresAt <= new Date()) return { error: "Code expiré : reconnectez-vous pour en recevoir un nouveau." };
  const expected = Buffer.from(row.hash, "hex");
  const given = Buffer.from(hashCode(challenge, code), "hex");
  if (expected.length === given.length && timingSafeEqual(expected, given)) {
    await prisma.adminOtp.delete({ where: { id: row.id } }).catch(() => {});
    return { userId: row.userId };
  }
  const tries = row.tries + 1;
  if (tries >= MAX_TRIES) {
    await prisma.adminOtp.delete({ where: { id: row.id } }).catch(() => {});
    return { error: "Trop d'essais : reconnectez-vous pour recevoir un nouveau code." };
  }
  await prisma.adminOtp.update({ where: { id: row.id }, data: { tries } });
  const left = MAX_TRIES - tries;
  return { error: `Code incorrect (${left} essai${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}).` };
}

/* ─── Appareil de confiance ─────────────────────────────────────────────── */

function sign(payload: string) {
  return createHmac("sha256", jwtSecret()).update(`admin-device|${payload}`).digest("base64url");
}

export function setTrustedDevice(res: NextResponse, userId: number) {
  const expires = new Date(Date.now() + TRUSTED_DAYS * 86400_000);
  const payload = `${userId}.${expires.getTime()}`;
  res.cookies.set(TRUSTED_DEVICE_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

/** Cet appareil a été déclaré de confiance par cet admin il y a moins de 30 jours. */
export function isTrustedDevice(cookie: string | undefined, userId: number) {
  if (!cookie) return false;
  const parts = cookie.split(".");
  if (parts.length !== 3) return false;
  const [id, expires, signature] = parts;
  if (id !== String(userId) || Number(expires) < Date.now()) return false;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
