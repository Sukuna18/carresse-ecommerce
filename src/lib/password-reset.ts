/**
 * « Mot de passe oublié » côté client, comme nadirbeauty :
 * - la cliente donne son e-mail → un lien valable 1 heure part dans sa boîte ;
 * - même réponse que le compte existe ou non (on ne peut pas tester quels e-mails sont inscrits) ;
 * - le lien ne sert qu'une fois ; après le changement, toutes les sessions du compte sont fermées.
 */
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { BRAND } from "@/config/brand";
import { emailConfigured, sendEmail } from "@/lib/email";
import { endAllSessions } from "@/lib/sessions";
import { siteOrigin } from "@/lib/site";

export const RESET_PATH = "/compte/nouveau-mot-de-passe";
export const RESET_TTL_MS = 60 * 60 * 1000;
export const MIN_PASSWORD = 8;
export const EXPIRED_LINK = "Ce lien a expiré ou a déjà servi. Demandez un nouveau lien depuis « Mot de passe oublié ».";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function resetEmailHtml(name: string, url: string) {
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1917;max-width:480px">
  <p style="font-size:20px;font-weight:700;margin:0 0 12px">Bonjour ${escapeHtml(name)},</p>
  <p style="margin:0 0 20px">Vous avez demandé à changer votre mot de passe. Touchez le bouton ci-dessous (lien valable 1 heure).</p>
  <a href="${escapeHtml(url)}" style="display:inline-block;background:${BRAND.colors.accent};color:#ffffff;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:700">🔑 Choisir un nouveau mot de passe</a>
  <p style="margin:24px 0 0;font-size:13px;color:#78716c">Si vous n'avez rien demandé, ignorez cet e-mail : votre mot de passe ne change pas.</p>
</div>`;
}

/** Crée le lien et envoie l'e-mail si le compte existe. Ne dit jamais si le compte existe. */
export async function requestPasswordReset(email: string, origin = siteOrigin()) {
  if (!emailConfigured()) {
    console.warn("[password-reset] e-mail non envoyé : envoi d'e-mails non configuré");
    return;
  }
  const customer = await prisma.customer.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!customer || !customer.actif) return;

  const token = randomBytes(32).toString("base64url");
  // Un seul lien valable à la fois : les anciens tombent.
  await prisma.passwordReset.deleteMany({ where: { customerId: customer.id, usedAt: null } });
  await prisma.passwordReset.create({
    data: { customerId: customer.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
  });
  const url = `${origin}${RESET_PATH}?token=${token}`;
  const result = await sendEmail({
    to: customer.email,
    subject: `Réinitialisez votre mot de passe — ${BRAND.name}`,
    text: `Bonjour ${customer.prenom},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${url}\n\nSi vous n'avez rien demandé, ignorez cet e-mail : votre mot de passe ne change pas.`,
    html: resetEmailHtml(customer.prenom, url),
  });
  if (!result.ok) console.error("[password-reset] envoi impossible", result.error);
}

/** Change le mot de passe avec un lien valide. Rend un message d'erreur, ou null si c'est fait. */
export async function resetPassword(token: string, newPassword: string): Promise<string | null> {
  if (newPassword.length < MIN_PASSWORD) return `Au moins ${MIN_PASSWORD} caractères.`;
  if (newPassword.length > 200) return "Mot de passe trop long.";
  const reset = token ? await prisma.passwordReset.findUnique({ where: { tokenHash: hashToken(token) } }) : null;
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) return EXPIRED_LINK;

  // Marqué utilisé d'abord, sous condition : deux envois simultanés du même lien → un seul passe.
  const claimed = await prisma.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return EXPIRED_LINK;

  await prisma.customer.update({ where: { id: reset.customerId }, data: { password: await bcrypt.hash(newPassword, 10) } });
  await prisma.passwordReset.deleteMany({ where: { customerId: reset.customerId, usedAt: null } });
  // Quelqu'un était peut-être connecté avec l'ancien mot de passe : toutes les sessions sont fermées.
  await endAllSessions("client", reset.customerId);
  return null;
}
