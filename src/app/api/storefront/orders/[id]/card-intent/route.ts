import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { verifyOrderToken } from "@/lib/invoice-link";
import { getShopSettings } from "@/lib/shop-settings";
import { STRIPE_CURRENCY, stripe, stripeAmount } from "@/lib/stripe";

const REUSABLE = new Set(["requires_payment_method", "requires_confirmation", "requires_action"]);

/**
 * POST /api/storefront/orders/[référence]/card-intent?t=…
 * Paiement par carte intégré au site (formulaire Stripe dans une fenêtre) :
 * renvoie le « client secret » d'un PaymentIntent pour cette commande.
 * Le même paiement est réutilisé si le client ferme puis revient.
 * La confirmation vient du webhook Stripe (payment_intent.succeeded), jamais du navigateur.
 * Accès : lien signé ou client connecté propriétaire.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = () => NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (!stripe) return NextResponse.json({ message: "Le paiement par carte n'est pas encore disponible." }, { status: 503 });
  if (reference.length < 8 || reference.length > 64) return notFound();

  const order = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, reference: true, customerId: true, email: true, total: true, status: true, paiement: true, paymentStatus: true, paymentRef: true },
  });
  if (!order) return notFound();
  const customer = await getCustomer(req);
  const allowed = verifyOrderToken(order.id, req.nextUrl.searchParams.get("t")) || (customer != null && order.customerId === customer.customerId);
  if (!allowed) return notFound();
  if (order.paiement !== "card") return NextResponse.json({ message: "Cette commande n'est pas payée par carte." }, { status: 409 });
  if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
  if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });

  const settings = await getShopSettings();
  // Le montant vient de la commande enregistrée (prix et transport recalculés par le serveur).
  const amount = stripeAmount(Number(order.total), settings.usdRate);

  try {
    // Paiement déjà ouvert pour cette commande, même montant : on le reprend.
    if (order.paymentRef?.startsWith("pi_")) {
      const existing = await stripe.paymentIntents.retrieve(order.paymentRef);
      if (existing.status === "succeeded" || existing.status === "processing") {
        return NextResponse.json({ message: "Paiement déjà effectué, confirmation en cours." }, { status: 409 });
      }
      if (REUSABLE.has(existing.status) && existing.amount === amount && existing.currency === STRIPE_CURRENCY && existing.client_secret) {
        return NextResponse.json({ clientSecret: existing.client_secret, amount, currency: STRIPE_CURRENCY });
      }
    }

    const intent = await stripe.paymentIntents.create({
      amount,
      currency: STRIPE_CURRENCY,
      automatic_payment_methods: { enabled: true },
      description: `Commande ${order.reference}`,
      receipt_email: order.email || undefined,
      metadata: { orderId: String(order.id), reference: order.reference },
    });
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: intent.id } });
    return NextResponse.json({ clientSecret: intent.client_secret, amount, currency: STRIPE_CURRENCY });
  } catch (error) {
    console.error("[stripe] payment intent", error);
    return NextResponse.json({ message: "Impossible de préparer le paiement par carte. Réessayez." }, { status: 502 });
  }
}
