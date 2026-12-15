import { NextRequest, NextResponse } from "next/server";
import { siteOrigin } from "@/lib/site";
import { prisma } from "@/lib/prisma";
import { canAccessOrder } from "@/lib/order-access";
import { orderToken } from "@/lib/invoice-link";
import { createPayPalCheckout, paypalConfigured } from "@/lib/paypal";
import { getShopSettings } from "@/lib/shop-settings";
import { stripe } from "@/lib/stripe";
import { switchPaymentMethod, totalsFor } from "@/lib/payment-switch";

/**
 * POST /api/storefront/orders/[référence]/paypal?t=… — démarre le paiement PayPal d'une
 * commande non payée : renvoie la page PayPal où aller. Le montant vient de la commande
 * enregistrée (prix et livraison recalculés par le serveur), jamais du navigateur.
 * Comme nadirbeauty : une commande passée avec un autre moyen et pas encore payée peut être
 * payée par PayPal — elle passe en « PayPal » et ses frais PayPal sont ajoutés (une fois).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!paypalConfigured()) return NextResponse.json({ message: "PayPal n'est pas disponible pour le moment." }, { status: 503 });
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = () => NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (reference.length < 8 || reference.length > 64) return notFound();
  const order = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, reference: true, number: true, customerId: true, total: true, status: true, paiement: true, paymentStatus: true, paymentFee: true, paymentDeclaredAt: true, paymentRef: true, currency: true, xofRate: true },
  });
  if (!order || !(await canAccessOrder(req, order))) return notFound();
  if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
  if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });
  if (order.paymentDeclaredAt) {
    return NextResponse.json({ message: "Un reçu de paiement est déjà en cours de vérification pour cette commande." }, { status: 409 });
  }
  // Passée par carte : le paiement par carte commencé est annulé (pas de double paiement).
  if (order.paiement === "card" && order.paymentRef?.startsWith("pi_") && stripe) {
    const intent = await stripe.paymentIntents.retrieve(order.paymentRef).catch(() => null);
    if (intent && (intent.status === "succeeded" || intent.status === "processing")) {
      return NextResponse.json({ message: "Votre paiement par carte est déjà en cours de validation." }, { status: 409 });
    }
    if (intent && intent.status !== "canceled") await stripe.paymentIntents.cancel(intent.id).catch(() => null);
  }
  // Passée avec un autre moyen : montant avec les frais PayPal. La commande ne passe en
  // « PayPal » qu'une fois le paiement PayPal créé : si PayPal ne répond pas, rien ne change.
  const settings = await getShopSettings();
  const totals = totalsFor(order, "paypal", settings);

  const site = siteOrigin(req.nextUrl.origin);
  const ref = encodeURIComponent(order.reference);
  const token = encodeURIComponent(orderToken(order.id));
  try {
    const checkout = await createPayPalCheckout(
      { reference: order.reference, number: order.number, total: totals.total, currency: order.currency, xofRate: Number(order.xofRate) },
      `${site}/paypal/retour?ref=${ref}&t=${token}`,
      `${site}/commande/${ref}?t=${token}&paypal=annule`,
    );
    // La commande a changé entre-temps (payée, reçu envoyé…) : ce paiement PayPal, jamais
    // approuvé, expire de lui-même.
    if (!(await switchPaymentMethod(order, "paypal", settings))) {
      return NextResponse.json({ message: "Cette commande vient de changer. Rechargez la page." }, { status: 409 });
    }
    // Gardé : la page de retour et la notification PayPal retrouvent ce paiement depuis la commande.
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: checkout.paypalOrderId } });
    return NextResponse.json({ approveUrl: checkout.approveUrl, eur: checkout.eur });
  } catch (err) {
    console.error("[paypal] création", err);
    return NextResponse.json({ message: "PayPal ne répond pas. Réessayez dans un instant." }, { status: 502 });
  }
}
