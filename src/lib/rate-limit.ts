/**
 * Limites d'essais en mémoire (un seul serveur : le VPS). Contre la force brute sur les mots de
 * passe et le remplissage de la base par un robot. L'IP vient de X-Forwarded-For, posé par Caddy
 * (qui remplace celui envoyé par le visiteur : il ne peut pas le falsifier).
 *
 * ATTENTION — Sénégal : chez Orange (et les autres opérateurs mobiles), presque tous les clients
 * sortent par la MÊME adresse IP (CGNAT). Une limite par IP bloquerait toute la clientèle d'un
 * coup. Comme jamal_nadir : la vraie limite porte sur l'appareil (e-mail + IP) ou le numéro de
 * téléphone ; l'IP seule n'est qu'un filet large.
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
export const HOUR = 60 * MINUTE;

/** Numéro de téléphone réduit à ses chiffres (« 77 123 45 67 » = « +221771234567 » sans indicatif). */
export function phoneKey(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 9 ? digits.slice(-9) : digits;
}

/* ─── Connexion : même règle que jamal_nadir ─────────────────────────────────
 * Jamais de blocage d'un compte « partout » : n'importe qui pourrait empêcher la propriétaire de se
 * connecter en tapant de faux mots de passe. On bloque l'APPAREIL (e-mail + IP) ; l'IP seule n'est
 * qu'un filet (large côté client : IP partagée chez Orange) ; l'e-mail seul ne bloque jamais l'admin,
 * il ralentit seulement les réponses (jusqu'à 3 s). */

const LOGIN_WINDOW = 15 * MINUTE;

/** Enregistre un essai puis rend le nombre d'essais de la fenêtre (celui-ci compris). */
function record(key: string, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent;
}

function minutesLeft(list: number[], windowMs: number) {
  return Math.max(1, Math.ceil((list[0] + windowMs - Date.now()) / MINUTE));
}

function loginKeys(scope: "admin" | "client", email: string, req: NextRequest) {
  const normalized = email.trim().toLowerCase();
  const ip = clientIp(req);
  return {
    device: `login:${scope}:device:${normalized}|${ip}`,
    email: `login:${scope}:email:${normalized}`,
    ip: `login:${scope}:ip:${ip}`,
  };
}

/**
 * Admin : 5 essais par appareil (e-mail + IP) et 20 par IP en 15 min, puis refus jusqu'à la fin de la
 * fenêtre. Par e-mail depuis partout : pas de blocage, réponses ralenties. Une connexion réussie efface
 * tout (loginSucceeded) : plusieurs admins sur le même Wi-Fi ne s'additionnent jamais.
 *
 * Client : 150 essais par IP (IP partagée), 10 par appareil, 60 par e-mail depuis partout (plafond haut :
 * un inconnu ne peut pas bloquer une cliente).
 *
 * Rend { lockedFor } en minutes (0 = permis) et un délai à appliquer avant de répondre.
 */
export function beginLoginAttempt(req: NextRequest, scope: "admin" | "client", email: string) {
  const keys = loginKeys(scope, email, req);
  const device = record(keys.device, LOGIN_WINDOW);
  const ip = record(keys.ip, LOGIN_WINDOW);
  const byEmail = record(keys.email, LOGIN_WINDOW);
  const limits = scope === "admin" ? { device: 5, ip: 20, email: Infinity } : { device: 10, ip: 150, email: 60 };
  const delayMs = scope === "admin" ? Math.min(3000, Math.max(0, byEmail.length - 10) * 250) : 0;
  if (device.length > limits.device) return { lockedFor: minutesLeft(device, LOGIN_WINDOW), delayMs };
  if (ip.length > limits.ip) return { lockedFor: minutesLeft(ip, LOGIN_WINDOW), delayMs };
  if (byEmail.length > limits.email) return { lockedFor: minutesLeft(byEmail, LOGIN_WINDOW), delayMs };
  return { lockedFor: 0, delayMs };
}

/** Connexion réussie : l'appareil, l'e-mail et l'IP repartent à zéro. */
export function loginSucceeded(req: NextRequest, scope: "admin" | "client", email: string) {
  const keys = loginKeys(scope, email, req);
  for (const key of Object.values(keys)) clearLimit(key);
}

export function tooManyLogins(minutes: number) {
  return { message: `Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}.` };
}

export const TOO_MANY_REQUESTS = { message: "Trop de demandes en peu de temps. Réessayez dans un moment." };
