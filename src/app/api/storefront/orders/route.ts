import { alertNewOrder } from "@/lib/admin-alerts";
import { INVALID_PHONE, normalizePhoneNumber } from "@/lib/phone";
import { gpFields } from "@/lib/gp";
import { fromXof, roundAmount, xofRateFor } from "@/lib/currency";
import { siteOrigin } from "@/lib/site";
import { stripeConfigured } from "@/lib/stripe";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, HOUR, memoryLimit, phoneKey, TOO_MANY_REQUESTS } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { getShopSettings } from "@/lib/shop-settings";
import { markCheckoutsRecovered, recordCustomer } from "@/lib/customers";
import { orderToken, trackingPath } from "@/lib/invoice-link";
import { sendOrderConfirmationEmail } from "@/lib/order-confirmation-email";
import { makeOrderReference, OrderError, priceOrderItems } from "@/lib/order-pricing";
import { evaluatePromo } from "@/lib/storefront/promo";
import { courierChoice, deliveryChargedOnline, deliveryNeedsAddress, quoteDelivery } from "@/lib/delivery";
import { enabledMethods, methodsForCurrency } from "@/lib/payments";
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
  /** Facultative quand le client envoie son propre livreur (mode « courier »). */
  adresse: text(300).optional().default(""),
  quartier: text(120).nullish(),
  zone: text(120).nullish(),
  ville: text(120).optional().default(""),
  notes: text(1000).nullish(),
  /** Option de livraison choisie (identifiant de zone, ou « express » / « fret »). */
  livraison: text(60).min(1),
  /** Devise choisie par le client : la commande est passée et payée dans cette devise. */
  currency: z.enum(["XOF", "EUR", "MAD"]).optional().default("XOF"),
  /** Envoi par GP : « own » (numéro de son GP) ou « shop » (la boutique lui en trouve un). */
  gpMode: text(10).nullish(),
  gpPhone: text(40).nullish(),
  gpName: text(80).nullish(),
  // Tout se paie en ligne : mobile money (Wave, Orange Money) ou carte bancaire (Stripe).
  paiement: z.enum(["wave", "orange_money", "card", "paypal", "cash"]),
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

export async function POST(req: NextRequest) {
  // Robot qui remplit la base de fausses commandes (et les téléphones d'alertes), comme jamal_nadir :
  // la vraie limite est par numéro ; l'IP n'est qu'un filet large (IP partagée chez Orange).
  if (!memoryLimit(`order:ip:${clientIp(req)}`, 120, HOUR)) {
    return NextResponse.json(TOO_MANY_REQUESTS, { status: 429 });
  }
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
  // Numéro contrôlé pour son pays, enregistré au format international (+221…).
  const telephone = normalizePhoneNumber(body.telephone);
  if (!telephone) return NextResponse.json({ message: INVALID_PHONE }, { status: 400 });
  body.telephone = telephone;
  // Même numéro : 6 commandes par heure.
  if (!memoryLimit(`order:phone:${phoneKey(body.telephone)}`, 6, HOUR)) {
    return NextResponse.json(TOO_MANY_REQUESTS, { status: 429 });
  }
  const settings = await getShopSettings();
  // Seuls les moyens configurés (Admin → Réglages, clés Stripe) sont acceptés.
  const cardEnabled = stripeConfigured && Boolean(process.env.STRIPE_PUBLISHABLE_KEY);
  const currency = body.currency;
  const madRate = Number(settings.madRate) || 0;
  if (!methodsForCurrency(enabledMethods(settings, cardEnabled, paypalConfigured()), currency).includes(body.paiement)) {
    return NextResponse.json({ message: "Ce moyen de paiement n'est pas disponible. Choisissez-en un autre." }, { status: 400 });
  }

  // ── Prix depuis la base ────────────────────────────────────────────────
  let priced;
  try {
    priced = await priceOrderItems(body.items, currency);
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }
  const { lines, subtotal, shippingWeight } = priced;
  // Livraison selon le mode de la boutique (zones à prix fixe, au kilo, ou sur WhatsApp).
  const quote = quoteDelivery(settings, body.livraison, shippingWeight);
  if (!quote) return NextResponse.json({ message: "Choisissez une option de livraison." }, { status: 400 });
  // Frais de zone saisis en FCFA : convertis dans la devise de la commande.
  const shipping = deliveryChargedOnline(settings.deliveryMode) ? fromXof(quote.fee, currency, madRate) : 0;
  const needsAddress = deliveryNeedsAddress(settings.deliveryMode, body.livraison);
  if (needsAddress && (!body.adresse || !body.ville)) {
    return NextResponse.json({ message: "Indiquez votre adresse et votre ville de livraison." }, { status: 400 });
  }
  if (courierChoice(quote.livraison) === "gp" && !body.country?.trim()) {
    return NextResponse.json({ message: "Indiquez le pays où le GP doit livrer." }, { status: 400 });
  }
  const gp = courierChoice(quote.livraison) === "gp" ? gpFields(body) : null;
  if (gp && "error" in gp) return NextResponse.json({ message: gp.error }, { status: 400 });
  const adresse = body.adresse || "Récupérée par le livreur du client";
  const ville = body.ville || "—";
  const shippingRate = settings.deliveryMode === "per_kg" ? quote.rate : null;

  // ── Commande + code promo dans une seule transaction ───────────────────
  try {
    const order = await prisma.$transaction(async (tx) => {
      let discount = 0;
      let promoId: number | null = null;

      if (body.promoCodeId) {
        const promo = await tx.promoCode.findUnique({ where: { id: body.promoCodeId } });
        const check = evaluatePromo(promo, subtotal, currency, madRate);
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
          reference: makeOrderReference(),
          status: "PENDING",
          customerId: customer?.customerId ?? null,
          prenom: body.prenom,
          nom: body.nom,
          email: body.email,
          telephone: body.telephone,
          country: body.country || "Sénégal",
          countryCode: body.countryCode || "SN",
          adresse,
          ...(gp ?? {}),
          quartier: body.quartier || null,
          zone: body.zone || null,
          ville,
          notes: body.notes || null,
          livraison: quote.livraison,
          paiement: body.paiement,
          paymentRef: null,
          shippingWeight,
          shippingRate,
          shipping,
          subtotal,
          discount,
          currency,
          xofRate: xofRateFor(currency, madRate),
          paymentFee: paymentFeeFor(settings, body.paiement, subtotal - discount + shipping, currency, madRate),
          total: roundAmount(subtotal - discount + shipping + paymentFeeFor(settings, body.paiement, subtotal - discount + shipping, currency, madRate), currency),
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
    const origin = siteOrigin(req.nextUrl.origin);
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
