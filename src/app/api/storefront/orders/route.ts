import { randomBytes } from "crypto";
import { alertNewOrder } from "@/lib/admin-alerts";
import { stripeConfigured } from "@/lib/stripe";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { getShopSettings } from "@/lib/shop-settings";
import { markCheckoutsRecovered, recordCustomer } from "@/lib/customers";
import { orderToken, trackingPath } from "@/lib/invoice-link";
import { sendOrderConfirmationEmail } from "@/lib/order-confirmation-email";
import { totalWeightKg } from "@/lib/shipping";
import { evaluatePromo } from "@/lib/storefront/promo";
import { BRAND } from "@/config/brand";
import { deliveryChargedOnline, quoteDelivery } from "@/lib/delivery";
import { enabledMethods } from "@/lib/payments";
import { paypalConfigured } from "@/lib/paypal";
import { paymentFeeFor } from "@/lib/payment-fees";

const text = (max: number) => z.string().trim().max(max);

const orderSchema = z.object({
  prenom: text(100).min(1),
  nom: text(100).optional().default(""),
  email: z.string().trim().email().max(254),
  telephone: text(40).min(1),
  country: text(80).optional(),
  countryCode: text(8).optional(),
  adresse: text(300).min(1),
  quartier: text(120).nullish(),
  zone: text(120).nullish(),
  ville: text(120).min(1),
  notes: text(1000).nullish(),
  /** Option de livraison choisie (identifiant de zone, ou « express » / « fret »). */
  livraison: text(60).min(1),
  // Tout se paie en ligne : mobile money (Wave, Orange Money) ou carte bancaire (Stripe).
  paiement: z.enum(["wave", "orange_money", "card", "paypal"]),
  promoCodeId: z.coerce.number().int().positive().nullish(),
  /** Clé de la tentative de checkout (panier abandonné → récupéré). */
  draftKey: z.string().regex(/^[A-Za-z0-9_-]{16,80}$/).nullish(),
  // Seuls l'identifiant, la quantité et les options sont lus : prix, nom et
  // image viennent de la base. Tout prix envoyé par le navigateur est ignoré.
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(99),
        selectedOptions: z.record(z.string().max(100), z.string().max(200)).optional().default({}),
      }),
    )
    .min(1)
    .max(50),
});

class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function makeReference() {
  // Référence non devinable : elle sert aussi de clé d'accès au suivi (/commande/<ref>).
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join("");
  return `CMD-${date}-${random}`;
}

export async function POST(req: NextRequest) {
  const customer = await getCustomer(req);
  const parsed = orderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const missingCart = parsed.error.issues.some((i) => i.path[0] === "items");
    return NextResponse.json(
      { message: missingCart ? "Panier vide ou invalide" : "Champs obligatoires manquants ou invalides" },
      { status: 400 },
    );
  }
  const body = parsed.data;
  const settings = await getShopSettings();
  // Seuls les moyens configurés (Admin → Réglages, clés Stripe) sont acceptés.
  const cardEnabled = stripeConfigured && Boolean(process.env.STRIPE_PUBLISHABLE_KEY);
  if (!enabledMethods(settings, cardEnabled, paypalConfigured()).includes(body.paiement)) {
    return NextResponse.json({ message: "Ce moyen de paiement n'est pas disponible. Choisissez-en un autre." }, { status: 400 });
  }

  // ── Prix depuis la base ────────────────────────────────────────────────
  const ids = [...new Set(body.items.map((it) => it.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: ids }, disabled: false },
    include: { options: { include: { values: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  let lines;
  try {
    lines = body.items.map((it) => {
      const product = byId.get(it.productId);
      if (!product) throw new OrderError("Un produit du panier n'est plus disponible. Mettez à jour votre panier.", 409);

      // Chaque choix du produit (couleur, taille…) doit être renseigné.
      const missing = product.options.find((o) => o.values.length > 0 && !it.selectedOptions[o.name]);
      if (missing) throw new OrderError(`Choisissez « ${missing.name} » pour ${product.name}.`);
      // Les options choisies doivent exister sur ce produit.
      let image = product.image;
      for (const [name, value] of Object.entries(it.selectedOptions)) {
        const option = product.options.find((o) => o.name === name);
        const match = option?.values.find((v) => v.value === value);
        if (!match) throw new OrderError(`Option « ${name} » invalide pour ${product.name}.`);
        if (match.image) image = match.image;
      }

      return {
        productId: product.id,
        productName: product.name,
        productImage: image,
        price: Number(product.price),
        quantity: it.quantity,
        selectedOptions: it.selectedOptions,
      };
    });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }

  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.price * l.quantity, 0));
  // Poids du colis : transport au kilo et préparation des lots (module import).
  const shippingWeight = BRAND.modules.importLogistics
    ? totalWeightKg(
        body.items.map((it) => ({ weight: byId.get(it.productId)?.weight?.toString() ?? null, quantity: it.quantity })),
        settings.defaultWeightKg,
      )
    : 0;
  // Livraison selon le mode de la boutique (zones à prix fixe, au kilo, ou sur WhatsApp).
  const quote = quoteDelivery(settings, body.livraison, shippingWeight);
  if (!quote) return NextResponse.json({ message: "Choisissez une option de livraison." }, { status: 400 });
  const shipping = deliveryChargedOnline(settings.deliveryMode) ? quote.fee : 0;
  const shippingRate = settings.deliveryMode === "per_kg" ? quote.rate : null;

  // ── Commande + code promo dans une seule transaction ───────────────────
  try {
    const order = await prisma.$transaction(async (tx) => {
      let discount = 0;
      let promoId: number | null = null;

      if (body.promoCodeId) {
        const promo = await tx.promoCode.findUnique({ where: { id: body.promoCodeId } });
        const check = evaluatePromo(promo, subtotal);
        if (!check.ok) throw new OrderError(`Code promo : ${check.message}`);
        // Incrément conditionnel : deux commandes simultanées ne dépassent pas maxUses.
        const claimed = await tx.promoCode.updateMany({
          where: {
            id: promo!.id,
            active: true,
            ...(promo!.maxUses ? { usedCount: { lt: promo!.maxUses } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count === 0) throw new OrderError("Code promo : Code épuisé");
        discount = check.discount;
        promoId = promo!.id;
      }

      const created = await tx.order.create({
        data: {
          reference: makeReference(),
          status: "PENDING",
          customerId: customer?.customerId ?? null,
          prenom: body.prenom,
          nom: body.nom,
          email: body.email,
          telephone: body.telephone,
          country: body.country || "Sénégal",
          countryCode: body.countryCode || "SN",
          adresse: body.adresse,
          quartier: body.quartier || null,
          zone: body.zone || null,
          ville: body.ville,
          notes: body.notes || null,
          livraison: quote.livraison,
          paiement: body.paiement,
          paymentRef: null,
          shippingWeight,
          shippingRate,
          shipping,
          subtotal,
          discount,
          paymentFee: paymentFeeFor(settings, body.paiement, subtotal - discount + shipping),
          total: subtotal - discount + shipping + paymentFeeFor(settings, body.paiement, subtotal - discount + shipping),
          items: { create: lines },
        },
        include: { items: true },
      });

      if (promoId) {
        await tx.promoUse.create({ data: { promoId, orderId: created.id, discountAmt: discount } });
      }
      return created;
    });

    // Fiche client (base « Clients »), avec ou sans compte.
    await recordCustomer({ name: `${body.prenom} ${body.nom ?? ""}`, email: body.email, phone: body.telephone });
    // Son panier abandonné (et les autres ouverts avec ce numéro) est récupéré.
    await markCheckoutsRecovered({ draftKey: body.draftKey, phone: body.telephone, orderId: order.id });
    // E-mail de confirmation avec le lien de suivi signé (si Resend est configuré), après la réponse.
    const origin = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    after(() => sendOrderConfirmationEmail(order, `${origin}${trackingPath(order)}`));
    // 🛍️ Alerte sur les téléphones de la boutique (+ e-mail admin).
    after(() => alertNewOrder(order));
    // Lien de suivi signé : gardé sur l'appareil, il prouve que la commande est la sienne.
    return NextResponse.json({ order, accessToken: orderToken(order.id) }, { status: 201 });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }
}
