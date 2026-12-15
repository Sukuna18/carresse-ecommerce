/**
 * Données de test dans la base jetable (via le `@/lib/prisma` simulé).
 *   const p = await createProduct({ price: 8000, weight: 0.35, colors: ["Noir", "Rouge"] });
 */
import { prisma } from "@/lib/prisma";

let n = 0;

export async function createProduct(input: { price?: number; weight?: number | null; colors?: string[]; disabled?: boolean; stock?: number; name?: string } = {}) {
  n += 1;
  return prisma.product.create({
    data: {
      name: input.name ?? `Produit ${n}`,
      slug: `produit-${n}-${Date.now()}`,
      subtitle: "Sous-titre",
      description: "Description",
      price: input.price ?? 10000,
      image: `https://img.test/${n}.jpg`,
      images: [],
      category: "Accessoire",
      stock: input.stock ?? 10,
      weight: input.weight ?? null,
      disabled: input.disabled ?? false,
      ...(input.colors?.length
        ? { options: { create: [{ name: "Couleur", values: { create: input.colors.map((value, sortOrder) => ({ value, sortOrder })) } }] } }
        : {}),
    },
    include: { options: { include: { values: true } } },
  });
}

/**
 * Réglages de la boutique : livraison par zones (Dakar 2 000, Banlieue 3 000, Régions 5 000)
 * et Wave configuré. Orange Money et la carte restent à brancher.
 */
type SettingsInput = Partial<{
  expressPerKg: number;
  fretPerKg: number;
  expressDelay: string;
  fretDelay: string;
  defaultWeightKg: number;
  usdRate: number;
  heroMode: string;
  deliveryMode: string;
  deliveryZones: { id: string; name: string; price: number; delay: string }[];
  waveUrl: string | null;
  orangeMoneyUrl: string | null;
  orangeMoneyNumber: string | null;
  paypalFeePercent: number;
  paypalFeeFixed: number;
  cashOnDelivery: boolean;
  madRate: number;
}>;
export async function setShopSettings(data: SettingsInput = {}) {
  const defaults = {
    expressPerKg: 10000,
    fretPerKg: 8000,
    expressDelay: "4 jours après le départ",
    fretDelay: "7 à 15 jours",
    deliveryMode: "zones",
    deliveryZones: [
      { id: "dakar", name: "Dakar", price: 2000, delay: "24 à 48 h" },
      { id: "banlieue", name: "Banlieue", price: 3000, delay: "24 à 72 h" },
      { id: "regions", name: "Régions", price: 5000, delay: "2 à 5 jours" },
    ],
    waveUrl: "https://pay.wave.com/m/TEST",
    paypalFeePercent: 0,
    paypalFeeFixed: 0,
  };
  return prisma.shopSettings.upsert({ where: { id: 1 }, create: { id: 1, ...defaults, ...data }, update: data });
}

/** Corps de commande valide (checkout invité). */
export function orderBody(items: { productId: number; quantity?: number; selectedOptions?: Record<string, string> }[], extra: Record<string, unknown> = {}) {
  return {
    prenom: "Awa",
    nom: "Diop",
    email: "awa@test.local",
    telephone: "+221 77 123 45 67",
    adresse: "Rue 10",
    ville: "Dakar",
    livraison: "dakar",
    paiement: "wave",
    items: items.map((it) => ({ productId: it.productId, quantity: it.quantity ?? 1, selectedOptions: it.selectedOptions ?? {} })),
    ...extra,
  };
}
