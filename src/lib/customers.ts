import { PAYMENT_LABELS } from "@/lib/payments";
/**
 * Base clients façon Shopify : une fiche pour toute personne ayant laissé un
 * contact (commande ou étape 1 du checkout), avec ou sans compte.
 */
import { prisma } from "@/lib/prisma";

/** Même personne d'une commande à l'autre : 9 derniers chiffres du téléphone, sinon l'e-mail. */
export function phoneKey(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? `tel:${digits.slice(-9)}` : null;
}

export function emailKey(email: string | null | undefined) {
  const value = (email ?? "").trim().toLowerCase();
  return value ? `mail:${value}` : null;
}

export function customerKey(phone: string | null | undefined, email: string | null | undefined) {
  return phoneKey(phone) ?? emailKey(email);
}

/** Crée la fiche, ou complète ce qui manque (n'écrase jamais étiquettes ni note). Ne lève jamais. */
export async function recordCustomer(input: { name?: string | null; email?: string | null; phone?: string | null }) {
  try {
    const key = customerKey(input.phone, input.email);
    if (!key) return null;
    const name = input.name?.trim().slice(0, 120) || "";
    const email = input.email?.trim().toLowerCase().slice(0, 200) || null;
    const phone = input.phone?.trim().slice(0, 30) || null;
    const existing = await prisma.customerProfile.findUnique({ where: { key } });
    if (!existing) {
      return await prisma.customerProfile
        .create({ data: { key, name, email, phone } })
        // Deux requêtes simultanées pour un nouveau client : l'autre l'a créée.
        .catch(() => prisma.customerProfile.findUnique({ where: { key } }));
    }
    return await prisma.customerProfile.update({
      where: { key },
      data: {
        ...(name && !existing.name ? { name } : {}),
        ...(email && !existing.email ? { email } : {}),
        ...(phone && !existing.phone ? { phone } : {}),
      },
    });
  } catch (error) {
    console.error("[customers]", error);
    return null;
  }
}

/** Étiquettes normalisées : 1 à 30 caractères, sans doublon, 20 au maximum. */
export function cleanTags(value: unknown) {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, 30);
    const id = tag.toLowerCase();
    if (!tag || seen.has(id)) continue;
    seen.add(id);
    tags.push(tag);
    if (tags.length === 20) break;
  }
  return tags;
}

/**
 * Une commande vient d'être passée : sa tentative de checkout, et celles encore
 * ouvertes avec le même numéro, comptent comme récupérées (plus de relance).
 */
export async function markCheckoutsRecovered(input: { draftKey?: string | null; phone: string; orderId: number }) {
  try {
    const tail = input.phone.replace(/\D/g, "").slice(-9);
    const or = [
      ...(input.draftKey ? [{ attemptKey: input.draftKey }] : []),
      ...(tail.length >= 7 ? [{ phone: { endsWith: tail } }] : []),
    ];
    if (or.length === 0) return 0;
    const result = await prisma.abandonedCheckout.updateMany({
      where: { status: "open", OR: or },
      data: { status: "recovered", orderId: input.orderId },
    });
    return result.count;
  } catch (error) {
    console.error("[customers] recovered", error);
    return 0;
  }
}

/* ─── Relances WhatsApp (envoyées par la boutique depuis « Paniers abandonnés ») ─── */

type ReminderLine = { name: string; quantity: number };

function itemsText(items: ReminderLine[]) {
  const names = items.slice(0, 3).map((item) => (item.quantity > 1 ? `${item.name} ×${item.quantity}` : item.name));
  const more = items.length > 3 ? ` et ${items.length - 3} autre${items.length - 3 > 1 ? "s" : ""}` : "";
  return `${names.join(", ")}${more}`;
}

/** Lien wa.me ouvrant la conversation avec le client, message déjà écrit (Sénégal par défaut). */
export function whatsappLink(phone: string, message: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9) digits = `221${digits}`;
  return digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}

export function abandonedCartMessage(input: { prenom: string; items: ReminderLine[]; link: string }) {
  const hello = input.prenom.trim() ? `Bonjour ${input.prenom.trim()} 👋` : "Bonjour 👋";
  return [
    hello,
    `Vous avez laissé ${itemsText(input.items)} dans votre panier.`,
    `Votre panier vous attend ici : ${input.link}`,
    "Une question sur un produit ou la livraison ? Répondez simplement à ce message 😊",
  ].join("\n\n");
}

export function unpaidOrderMessage(input: { prenom: string; reference: string; total: string; link: string; paiement?: string }) {
  const label = PAYMENT_LABELS[input.paiement ?? "wave"] ?? "Wave";
  const hello = input.prenom.trim() ? `Bonjour ${input.prenom.trim()} 👋` : "Bonjour 👋";
  return [
    hello,
    `Votre commande ${input.reference} (${input.total}) est bien enregistrée, mais nous n'avons pas encore reçu le paiement ${label}.`,
    `Pour la confirmer : payez avec ${label} puis envoyez la capture du reçu ici 👉 ${input.link}`,
    "Un souci pour payer ? Répondez à ce message, on vous aide 😊",
  ].join("\n\n");
}
