import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { verifyOrderToken } from "@/lib/invoice-link";
import { getShopSettings } from "@/lib/shop-settings";
import { STRIPE_CURRENCY, stripe, stripeAmount } from "@/lib/stripe";
import { FOREIGN_CURRENCY_METHODS, methodAllowedFor, switchPaymentMethod, totalsFor } from "@/lib/payment-switch";
import { orderLabel } from "@/lib/order-label";

const REUSABLE = new Set(["requires_payment_method", "requires_confirmation", "requires_action"]);

/**
 * POST /api/storefront/orders/[référence]/card-intent?t=…
 * Paiement par carte intégré au site (formulaire Stripe dans une fenêtre) :
 * renvoie le « client secret » d'un PaymentIntent pour cette commande.
 * Le même paiement est réutilisé si le client ferme puis revient.
 * La confirmation vient du webhook Stripe (payment_intent.succeeded), jamais du navigateur.
 * Comme nadirbeauty : une commande passée avec un autre moyen (Wave, Orange Money, PayPal) et
 * pas encore payée peut être payée par carte — elle passe en « carte », sans les frais PayPal
 * (sauf si un reçu attend déjà d'être vérifié).
 * Accès : lien signé ou client connecté propriétaire.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = () => NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (!stripe) return NextResponse.json({ message: "Le paiement par carte n'est pas encore disponible." }, { status: 503 });
  if (reference.length < 8 || reference.length > 64) return notFound();

  const order = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, reference: true, number: true, customerId: true, email: true, total: true, status: true, paiement: true, paymentStatus: true, paymentRef: true, paymentFee: true, paymentDeclaredAt: true, currency: true, xofRate: true },
  });
  if (!order) return notFound();
  const customer = await getCustomer(req);
  const allowed = verifyOrderToken(order.id, req.nextUrl.searchParams.get("t")) || (customer != null && order.customerId === customer.customerId);
  if (!allowed) return notFound();
  if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
  if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });
  if (order.paymentDeclaredAt) {
    return NextResponse.json({ message: "Un reçu de paiement est déjà en cours de vérification pour cette commande." }, { status: 409 });
  }

  // La carte encaisse en FCFA : pas pour une commande en euros ou en dirhams.
  if (!methodAllowedFor(order, "card")) return NextResponse.json({ message: FOREIGN_CURRENCY_METHODS }, { status: 409 });

  const settings = await getShopSettings();
  // Le montant vient de la commande enregistrée (prix et transport recalculés par le serveur) ;
  // passée avec PayPal, sans ses frais. La commande ne passe en « carte » qu'une fois le
  // paiement Stripe prêt : si Stripe ne répond pas, elle reste comme elle était.
  const amount = stripeAmount(totalsFor(order, "card", settings).total, settings.usdRate);
  const changed = () => NextResponse.json({ message: "Cette commande vient de changer. Rechargez la page." }, { status: 409 });

  try {
    // Paiement déjà ouvert pour cette commande, même montant : on le reprend.
    if (order.paymentRef?.startsWith("pi_")) {
      const existing = await stripe.paymentIntents.retrieve(order.paymentRef);
      if (existing.status === "succeeded" || existing.status === "processing") {
        return NextResponse.json({ message: "Paiement déjà effectué, confirmation en cours." }, { status: 409 });
      }
      if (REUSABLE.has(existing.status) && existing.amount === amount && existing.currency === STRIPE_CURRENCY && existing.client_secret) {
        if (!(await switchPaymentMethod(order, "card", settings))) return changed();
        return NextResponse.json({ clientSecret: existing.client_secret, amount, currency: STRIPE_CURRENCY });
      }
    }

    const intent = await stripe.paymentIntents.create({
      amount,
      currency: STRIPE_CURRENCY,
      automatic_payment_methods: { enabled: true },
      description: `Commande ${orderLabel(order)}`,
      receipt_email: order.email || undefined,
      metadata: { orderId: String(order.id), reference: order.reference },
    });
    if (!(await switchPaymentMethod(order, "card", settings))) {
      // La commande a changé entre-temps (payée, reçu envoyé…) : ce paiement ne sert plus.
      await stripe.paymentIntents.cancel(intent.id).catch(() => null);
      return changed();
    }
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: intent.id } });
    return NextResponse.json({ clientSecret: intent.client_secret, amount, currency: STRIPE_CURRENCY });
  } catch (error) {
    console.error("[stripe] payment intent", error);
    return NextResponse.json({ message: "Impossible de préparer le paiement par carte. Réessayez." }, { status: 502 });
  }
}
