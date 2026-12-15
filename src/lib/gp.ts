/**
 * Envoi par GP (comme nadirbeauty, sans frais de remise au GP) : le client a déjà son GP et donne
 * son numéro, ou demande à la boutique de lui en trouver un (prix convenu sur WhatsApp, payé à part).
 */
import { GP_MODES, type GpMode } from "@/lib/delivery";
import { formatPhone, normalizePhoneNumber } from "@/lib/phone";

export const INVALID_GP_PHONE = "Numéro du GP invalide : vérifiez l'indicatif du pays et le numéro.";

export type GpInput = { gpMode?: string | null; gpPhone?: string | null; gpName?: string | null };
export type GpFields = { gpMode: GpMode; gpPhone: string | null; gpName: string | null };

/** Champs GP à enregistrer sur la commande, ou le message d'erreur à renvoyer au client. */
export function gpFields(input: GpInput): GpFields | { error: string } {
  const gpMode: GpMode = GP_MODES.includes(input.gpMode as GpMode) ? (input.gpMode as GpMode) : "shop";
  const gpName = input.gpName?.trim().slice(0, 80) || null;
  if (gpMode === "shop") return { gpMode, gpPhone: null, gpName: null };
  if (!input.gpPhone?.trim()) return { error: "Indiquez le numéro de votre GP." };
  const gpPhone = normalizePhoneNumber(input.gpPhone);
  if (!gpPhone) return { error: INVALID_GP_PHONE };
  return { gpMode, gpPhone, gpName };
}

/** Phrase pour le client (suivi, e-mail) : son GP, ou la boutique qui lui en cherche un. */
export function gpSummary(order: { gpMode?: string | null; gpPhone?: string | null; gpName?: string | null }) {
  if (order.gpPhone) return `Votre GP : ${[order.gpName, formatPhone(order.gpPhone)].filter(Boolean).join(" · ")}`;
  if (order.gpMode === "own") return "Votre GP";
  return "Nous vous cherchons un GP : nous vous écrivons sur WhatsApp et par e-mail pour convenir de son prix.";
}
