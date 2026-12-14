import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { getShopSettings } from "@/lib/shop-settings";
import { normalizeZones } from "@/lib/delivery";
import { stripeConfigured } from "@/lib/stripe";
import { paypalConfigured } from "@/lib/paypal";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Lien https:// attendu")
  .transform((v) => v || null);

const schema = z.object({
  expressPerKg: z.number().int().min(0).max(10_000_000),
  fretPerKg: z.number().int().min(0).max(10_000_000),
  expressDelay: z.string().trim().min(1).max(60),
  fretDelay: z.string().trim().min(1).max(60),
  defaultWeightKg: z.number().min(0.001).max(1000),
  usdRate: z.number().min(1).max(100_000),
  madRate: z.number().min(1, "Taux du dirham invalide").max(100_000),
  heroMode: z.enum(["carousel", "video"]),
  deliveryMode: z.enum(["zones", "whatsapp", "per_kg", "courier"]),
  deliveryZones: z
    .array(z.object({ id: z.string().max(60).optional(), name: z.string().trim().min(1).max(60), price: z.number().int().min(0).max(10_000_000), delay: z.string().max(60).optional() }))
    .min(1)
    .max(30),
  waveUrl: optionalUrl,
  orangeMoneyUrl: optionalUrl,
  orangeMoneyNumber: z.string().trim().max(40).transform((v) => v || null),
  orangeMoneyAlias: z.string().trim().max(80).transform((v) => v || null),
  orangeMoneyQr: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^(\/files\/|https:\/\/)\S+$/.test(v), "Image du QR code invalide")
    .transform((v) => v || null),
  paypalFeePercent: z.number().min(0, "Frais PayPal : 0 % minimum").max(20, "Frais PayPal : 20 % maximum"),
  paypalFeeFixed: z.number().int().min(0).max(100_000),
  cashOnDelivery: z.boolean(),
});

/** Réglages + état de Stripe (configuré dans .env, lecture seule ici). */
async function view() {
  return { ...(await getShopSettings()), paypalEnabled: paypalConfigured(), paypalLive: process.env.PAYPAL_ENV === "live", stripeEnabled: stripeConfigured && Boolean(process.env.STRIPE_PUBLISHABLE_KEY), stripeLive: process.env.STRIPE_SECRET_KEY?.includes("_live_") ?? false };
}

export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  return NextResponse.json(await view());
}

export async function PATCH(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const parsed = schema.partial().safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Valeurs invalides" }, { status: 400 });
  }
  const { deliveryZones, ...rest } = parsed.data;
  const data = { ...rest, ...(deliveryZones && { deliveryZones: normalizeZones(deliveryZones) }) };

  const before = await getShopSettings();
  await prisma.shopSettings.update({ where: { id: 1 }, data });
  const changed = Object.entries(data)
    .map(([k, v]) => [k, JSON.stringify(v), JSON.stringify(before[k as keyof typeof before] ?? null)] as const)
    .filter(([, now, was]) => now !== was)
    .map(([k]) => k);
  if (changed.length) {
    await prisma.auditLog.create({ data: { action: "UPDATE", entite: "ShopSettings", entiteId: 1, details: `Réglages modifiés : ${changed.join(", ")}` } });
  }
  return NextResponse.json(await view());
}
