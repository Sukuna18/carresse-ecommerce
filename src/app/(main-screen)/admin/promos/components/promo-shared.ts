import type { Tone } from "@/common/components/admin/kit";
import { money } from "@/common/components/admin/kit";

export type PromoCode = {
  id: number;
  code: string;
  type: "percent" | "fixed" | string;
  value: number | string;
  minOrder: number | string | null;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
  _count?: { uses: number };
};

export type PromoStatus = "active" | "expired" | "exhausted" | "disabled";

export const PROMOS_KEY = "promo-codes";
export const PROMOS_URL = "/promo-codes";

export const STATUS: Record<PromoStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "green" },
  expired: { label: "Expirée", tone: "gray" },
  exhausted: { label: "Épuisée", tone: "amber" },
  disabled: { label: "Désactivée", tone: "gray" },
};

export function promoStatus(promo: Pick<PromoCode, "active" | "expiresAt" | "maxUses" | "usedCount">): PromoStatus {
  if (!promo.active) return "disabled";
  if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) return "expired";
  if (promo.maxUses && promo.usedCount >= promo.maxUses) return "exhausted";
  return "active";
}

/** « -10 % sur la commande · dès 20 000 FCFA » */
export function describePromo(promo: { type: string; value: number | string; minOrder: number | string | null }) {
  const value = Number(promo.value) || 0;
  const amount = promo.type === "percent" ? `-${value} %` : `-${money(value)}`;
  const min = promo.minOrder && Number(promo.minOrder) > 0 ? ` · dès ${money(promo.minOrder)} d'achat` : "";
  return `${amount} sur la commande${min}`;
}
