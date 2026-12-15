import type { PromoCode } from "@prisma/client";
import { formatMoney } from "@/lib/money";
import { fromXof, roundAmount, type Currency } from "@/lib/currency";

export type PromoCheck =
  | { ok: true; discount: number }
  | { ok: false; status: number; message: string };

/**
 * Vérifie qu'un code promo est utilisable pour un sous-total donné et calcule
 * la remise (en FCFA entiers, jamais supérieure au sous-total).
 * Seule source de vérité : utilisée par la validation ET par la commande.
 */
export function evaluatePromo(promo: PromoCode | null, subtotal: number, currency: Currency = "XOF", madRate = 0): PromoCheck {
  if (!promo || !promo.active) return { ok: false, status: 404, message: "Code invalide ou inactif" };
  if (promo.expiresAt && promo.expiresAt < new Date()) return { ok: false, status: 400, message: "Code expiré" };
  if (promo.maxUses && promo.usedCount >= promo.maxUses) return { ok: false, status: 400, message: "Code épuisé" };
  // Montants du code (minimum, remise fixe) saisis en FCFA : convertis dans la devise de la commande.
  const minOrder = promo.minOrder ? fromXof(Number(promo.minOrder), currency, madRate) : 0;
  if (minOrder && subtotal < minOrder) {
    return { ok: false, status: 400, message: `Minimum d'achat : ${formatMoney(minOrder, currency)}` };
  }

  const raw = promo.type === "percent" ? (subtotal * Number(promo.value)) / 100 : fromXof(Number(promo.value), currency, madRate);
  const discount = Math.max(0, Math.min(subtotal, roundAmount(raw, currency)));
  return { ok: true, discount };
}
