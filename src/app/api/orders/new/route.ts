import { after, NextRequest, NextResponse } from "next/server";
import { INVALID_PHONE, normalizePhoneNumber } from "@/lib/phone";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { recordCustomer } from "@/lib/customers";
import { trackingPath } from "@/lib/invoice-link";
import { sendOrderConfirmationEmail } from "@/lib/order-confirmation-email";
import { makeOrderReference, OrderError, priceOrderItems } from "@/lib/order-pricing";
import { applyOrderAction } from "@/lib/order-admin";
import { absoluteUrl } from "@/lib/site";
import { stripeConfigured } from "@/lib/stripe";
import { getShopSettings } from "@/lib/shop-settings";
import { courierChoice, deliveryChargedOnline, deliveryNeedsAddress, quoteDelivery } from "@/lib/delivery";
import { gpFields } from "@/lib/gp";
import { enabledMethods } from "@/lib/payments";
import { paypalConfigured } from "@/lib/paypal";
import { paymentFeeFor } from "@/lib/payment-fees";

const text = (max: number) => z.string().trim().max(max);

const schema = z.object({
  prenom: text(100).min(1),
  nom: text(100).optional().default(""),
  // Commande par téléphone / en boutique : l'e-mail est facultatif.
  email: z.string().trim().email().max(254).or(z.literal("")).optional().default(""),
  telephone: text(40).min(1),
  /** Facultative quand le client envoie son propre livreur (mode « courier »). */
  adresse: text(300).optional().default(""),
  quartier: text(120).nullish(),
  ville: text(120).optional().default(""),
  /** Pays de livraison (envoi par GP à l'étranger) ; Sénégal sinon. */
  country: text(80).optional().default(""),
  /** Envoi par GP : numéro du GP du client, ou « shop » (la boutique lui en trouve un). */
  gpMode: text(10).nullish(),
  gpPhone: text(40).nullish(),
  gpName: text(80).nullish(),
  notes: text(1000).nullish(),
  /** Option de livraison de la boutique (zone, ou mode au kilo), comme au checkout. */
  livraison: text(60).min(1),
  paiement: z.enum(["wave", "orange_money", "card", "paypal", "cash"]),
  /** Déjà payée (argent reçu) : marquée payée tout de suite, facture envoyée. */
  paid: z.boolean().optional().default(false),
  /** Remise accordée par l'admin (FCFA), au plus le sous-total. */
  discount: z.coerce.number().int().min(0).max(100_000_000).optional().default(0),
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

/** « Nouvelle commande » saisie par l'admin pour un client au téléphone ou en boutique. */
export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const missingCart = parsed.error.issues.some((i) => i.path[0] === "items");
    return NextResponse.json({ message: missingCart ? "Ajoutez au moins un article" : "Champs obligatoires manquants ou invalides" }, { status: 400 });
  }
  const body = parsed.data;
  const telephone = normalizePhoneNumber(body.telephone);
  if (!telephone) return NextResponse.json({ message: INVALID_PHONE }, { status: 400 });
  body.telephone = telephone;
  const settings = await getShopSettings();
  // À payer en ligne : seulement un moyen configuré. Déjà payée (argent reçu) : n'importe lequel.
  const cardEnabled = stripeConfigured && Boolean(process.env.STRIPE_PUBLISHABLE_KEY);
  if (!body.paid && !enabledMethods(settings, cardEnabled, paypalConfigured()).includes(body.paiement)) {
    return NextResponse.json({ message: "Ce moyen de paiement n'est pas disponible. Choisissez-en un autre." }, { status: 400 });
  }

  try {
    const { lines, subtotal, shippingWeight } = await priceOrderItems(body.items);
    const discount = Math.min(body.discount, subtotal);
    // Livraison selon le mode de la boutique (zones à prix fixe, au kilo, ou sur WhatsApp), comme au checkout.
    const quote = quoteDelivery(settings, body.livraison, shippingWeight);
    if (!quote) return NextResponse.json({ message: "Choisissez une option de livraison." }, { status: 400 });
    const shipping = deliveryChargedOnline(settings.deliveryMode) ? quote.fee : 0;
    const gp = courierChoice(quote.livraison) === "gp" ? gpFields(body) : null;
    if (gp && "error" in gp) return NextResponse.json({ message: gp.error }, { status: 400 });
    if (deliveryNeedsAddress(settings.deliveryMode, body.livraison) && (!body.adresse || !body.ville)) {
      return NextResponse.json({ message: "Indiquez l'adresse et la ville de livraison." }, { status: 400 });
    }
    // Frais PayPal seulement si le client paiera en ligne par PayPal (pas pour une commande déjà payée).
    const paymentFee = body.paid ? 0 : paymentFeeFor(settings, body.paiement, subtotal - discount + shipping);
    const order = await prisma.order.create({
      data: {
        reference: makeOrderReference(),
        status: "PENDING",
        source: "admin",
        prenom: body.prenom,
        nom: body.nom,
        email: body.email,
        telephone: body.telephone,
        country: body.country || "Sénégal",
        countryCode: !body.country || body.country === "Sénégal" ? "SN" : "",
        adresse: body.adresse || "Récupérée par le livreur du client",
        ...(gp ?? {}),
        quartier: body.quartier || null,
        ville: body.ville || "—",
        notes: body.notes || null,
        livraison: quote.livraison,
        paiement: body.paiement,
        shippingWeight,
        shippingRate: settings.deliveryMode === "per_kg" ? quote.rate : null,
        shipping,
        subtotal,
        discount,
        paymentFee,
        total: subtotal - discount + shipping + paymentFee,
        items: { create: lines },
      },
      include: { items: true },
    });

    await prisma.auditLog.create({
      data: { action: "CREATE", entite: "Order", entiteId: order.id, details: `Commande saisie par ${user.prenom || "l'admin"}${discount ? ` (remise de ${new Intl.NumberFormat("fr-FR").format(discount)} FCFA)` : ""}` },
    });
    await recordCustomer({ name: `${body.prenom} ${body.nom}`.trim(), email: body.email || null, phone: body.telephone });
    if (body.paid) await applyOrderAction(order.id, "paid", { author: user.prenom || null });
    else if (body.email) after(() => sendOrderConfirmationEmail(order, absoluteUrl(trackingPath(order))));

    return NextResponse.json({ order: { id: order.id, reference: order.reference, number: order.number } }, { status: 201 });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ message: e.message }, { status: e.status });
    throw e;
  }
}
