import { prisma } from "@/lib/prisma";
import { BRAND } from "@/config/brand";
import { DEFAULT_RATES } from "@/lib/shipping";
import { DEFAULT_ZONES, normalizeZones, type DeliveryMode, type DeliverySettings, type DeliveryZone } from "@/lib/delivery";
import type { PaymentSettings } from "@/lib/payments";
import type { PaymentFeeSettings } from "@/lib/payment-fees";

/** Haut de l'accueil : photos qui défilent, ou une vidéo. */
export type HeroMode = "carousel" | "video";

export type ShopSettingsView = DeliverySettings & PaymentSettings & PaymentFeeSettings & { usdRate: number; madRate: number; heroMode: HeroMode };

function readMode(value: string): DeliveryMode {
  if (value === "per_kg") return BRAND.modules.importLogistics ? "per_kg" : "zones";
  if (value === "courier") return "courier";
  return value === "whatsapp" ? "whatsapp" : "zones";
}

function readZones(value: unknown): DeliveryZone[] {
  if (!Array.isArray(value) || value.length === 0) return DEFAULT_ZONES;
  const zones = normalizeZones(
    value
      .filter((z): z is Record<string, unknown> => typeof z === "object" && z !== null)
      .map((z) => ({ id: String(z.id ?? ""), name: String(z.name ?? ""), price: Number(z.price) || 0, delay: String(z.delay ?? "") })),
  );
  return zones.length ? zones : DEFAULT_ZONES;
}

/** Réglages de la boutique (créés avec les valeurs par défaut au premier appel). */
export async function getShopSettings(): Promise<ShopSettingsView> {
  const row = await prisma.shopSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  return {
    expressPerKg: row.expressPerKg ?? DEFAULT_RATES.expressPerKg,
    fretPerKg: row.fretPerKg ?? DEFAULT_RATES.fretPerKg,
    expressDelay: row.expressDelay,
    fretDelay: row.fretDelay,
    defaultWeightKg: Number(row.defaultWeightKg),
    usdRate: Number(row.usdRate),
    madRate: Number(row.madRate),
    heroMode: row.heroMode === "video" ? "video" : "carousel",
    deliveryMode: readMode(row.deliveryMode),
    deliveryZones: readZones(row.deliveryZones),
    waveUrl: row.waveUrl?.trim() || null,
    orangeMoneyUrl: row.orangeMoneyUrl?.trim() || null,
    orangeMoneyNumber: row.orangeMoneyNumber?.trim() || null,
    orangeMoneyAlias: row.orangeMoneyAlias?.trim() || null,
    orangeMoneyQr: row.orangeMoneyQr?.trim() || null,
    paypalFeePercent: Number(row.paypalFeePercent) || 0,
    paypalFeeFixed: row.paypalFeeFixed || 0,
    cashOnDelivery: row.cashOnDelivery,
  };
}
