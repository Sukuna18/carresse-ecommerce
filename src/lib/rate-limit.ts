/**
 * Limites d'essais en mémoire (un seul serveur : le VPS). Contre la force brute sur les mots de
 * passe et le remplissage de la base par un robot. L'IP vient de X-Forwarded-For, posé par Caddy
 * (qui remplace celui envoyé par le visiteur : il ne peut pas le falsifier).
 */
import type { NextRequest } from "next/server";

/** IP du visiteur (premier relais de X-Forwarded-For, posé par le proxy). */
export function clientIp(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

const hits = new Map<string, number[]>();

/** true si l'action est permise (max fois par fenêtre), et la compte. */
export function memoryLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, list] of hits) if (list.every((at) => now - at >= windowMs)) hits.delete(k);
  }
  return true;
}

/** Oublie les essais d'une clé (ex. connexion réussie). */
export function clearLimit(key: string) {
  hits.delete(key);
}

/** Pour les tests. */
export function resetLimits() {
  hits.clear();
}

const MINUTE = 60 * 1000;

/**
 * Connexion (admin ou client) : 5 essais / 15 min par compte, 30 par IP. Limite par IP large :
 * au Sénégal, beaucoup de téléphones sortent par la même IP de l'opérateur.
 */
export function loginAllowed(req: NextRequest, scope: "admin" | "client", email: string) {
  const byIp = memoryLimit(`login:${scope}:ip:${clientIp(req)}`, 30, 15 * MINUTE);
  const byAccount = memoryLimit(`login:${scope}:email:${email.trim().toLowerCase()}`, 5, 15 * MINUTE);
  return byIp && byAccount;
}

/** Connexion réussie : le compteur du compte repart à zéro. */
export function loginSucceeded(scope: "admin" | "client", email: string) {
  clearLimit(`login:${scope}:email:${email.trim().toLowerCase()}`);
}

export const TOO_MANY_LOGINS = { message: "Trop d'essais. Réessayez dans 15 minutes." };
export const TOO_MANY_REQUESTS = { message: "Trop de demandes en peu de temps. Réessayez dans un moment." };
