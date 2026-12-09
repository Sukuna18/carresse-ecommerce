import type { PromoCode } from "@prisma/client";
import { formatMoney } from "@/lib/money";

export type PromoCheck =
  | { ok: true; discount: number }
  | { ok: false; status: number; message: string };

/**
 * Vérifie qu'un code promo est utilisable pour un sous-total donné et calcule
 * la remise (en FCFA entiers, jamais supérieure au sous-total).
 * Seule source de vérité : utilisée par la validation ET par la commande.
 */
export function evaluatePromo(promo: PromoCode | null, subtotal: number): PromoCheck {
  if (!promo || !promo.active) return { ok: false, status: 404, message: "Code invalide ou inactif" };
  if (promo.expiresAt && promo.expiresAt < new Date()) return { ok: false, status: 400, message: "Code expiré" };
  if (promo.maxUses && promo.usedCount >= promo.maxUses) return { ok: false, status: 400, message: "Code épuisé" };
  if (promo.minOrder && subtotal < Number(promo.minOrder)) {
    return { ok: false, status: 400, message: `Minimum d'achat : ${formatMoney(Number(promo.minOrder))}` };
  }

  const raw = promo.type === "percent" ? (subtotal * Number(promo.value)) / 100 : Number(promo.value);
  const discount = Math.max(0, Math.min(subtotal, Math.round(raw)));
  return { ok: true, discount };
}
