/**
 * Avis clients déposés depuis la fiche produit (repris de nadirbeauty) : sans compte,
 * donc limités et validés ; publiés seulement après validation dans Admin → Avis.
 */
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export const REVIEW_MAX_PHOTOS = 4;
export const REVIEW_MAX_BODY = 600;
export const REVIEW_MAX_PRENOM = 40;
/** Avis en attente acceptés par heure, tous visiteurs confondus (garde-fou anti-spam). */
const PENDING_PER_HOUR = 30;

/** IP du visiteur (premier relais de X-Forwarded-For, posé par le proxy). */
export function clientIp(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/* Fenêtre en mémoire, par instance du serveur. */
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

/** Pour les tests. */
export function resetReviewLimits() {
  hits.clear();
}

/** Trop d'avis en attente déposés cette dernière heure (tous visiteurs) ? */
export async function tooManyPendingReviews() {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const count = await prisma.review.count({ where: { approved: false, createdAt: { gte: since } } });
  return count >= PENDING_PER_HOUR;
}

/**
 * Une photo d'avis envoyée chez nous (uploads/review-…), sur le disque (/files/…)
 * ou sur notre Vercel Blob — jamais un lien extérieur.
 */
export function isReviewPhoto(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(\/files|https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com)\/uploads\/review-[a-z0-9._-]+$/.test(value) &&
    !value.includes("..")
  );
}

export type ReviewInput = { productSlug: string; prenom: string; rating: number; body: string; photos: string[] };

/** Lit et valide l'avis envoyé ; un message d'erreur sinon. */
export function parseReview(raw: unknown): ReviewInput | string {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const productSlug = typeof data.productSlug === "string" ? data.productSlug.trim().slice(0, 160) : "";
  const prenom = typeof data.prenom === "string" ? data.prenom.trim().slice(0, REVIEW_MAX_PRENOM) : "";
  const body = typeof data.body === "string" ? data.body.trim().slice(0, REVIEW_MAX_BODY) : "";
  const rating = data.rating;
  if (!productSlug || !prenom || !body) return "Indiquez votre prénom, une note et votre avis.";
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return "Choisissez une note de 1 à 5 étoiles.";
  const photos = Array.isArray(data.photos) ? [...new Set(data.photos.filter(isReviewPhoto))].slice(0, REVIEW_MAX_PHOTOS) : [];
  return { productSlug, prenom, rating, body, photos };
}

/** Note moyenne (arrondie à 0,1) et nombre d'avis publiés, par produit. */
export async function reviewSummary() {
  const rows = await prisma.review.groupBy({
    by: ["productSlug"],
    where: { approved: true },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const summary: Record<string, { avg: number; total: number }> = {};
  for (const row of rows) {
    summary[row.productSlug] = { avg: Math.round((row._avg.rating ?? 0) * 10) / 10, total: row._count._all };
  }
  return summary;
}
