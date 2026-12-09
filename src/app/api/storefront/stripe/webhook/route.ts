import { after, NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { notifyAdmins } from "@/lib/admin-alerts";
import { sendInvoiceAfterPayment } from "@/lib/invoice-email";
import { orderLabel } from "@/lib/order-label";

/**
 * Webhook Stripe : seule source de vérité du paiement par carte.
 * La signature (STRIPE_WEBHOOK_SECRET) prouve que l'appel vient bien de Stripe.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!stripe || !secret) return NextResponse.json({ message: "Stripe non configuré" }, { status: 503 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return NextResponse.json({ message: "Signature invalide" }, { status: 400 });
  }

  // Paiement intégré (PaymentIntent) ou ancienne page Stripe (Checkout Session).
  let orderId = 0;
  let paymentIntent: string | null = null;
  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object as Stripe.PaymentIntent;
    orderId = Number(intent.metadata?.orderId);
    paymentIntent = intent.id;
  } else if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === "paid") {
      orderId = Number(session.metadata?.orderId);
      paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    }
  }

  if (orderId > 0) {
    // Idempotent : Stripe peut renvoyer le même événement.
    const updated = await prisma.order.updateMany({
      where: { id: orderId, paymentStatus: { not: "paid" } },
      // Payée par carte, même si elle avait été passée avec un autre moyen.
      data: { paymentStatus: "paid", paidAt: new Date(), paymentRef: paymentIntent, paiement: "card" },
    });
    if (updated.count === 1) {
      await prisma.auditLog.create({
        data: { action: "PAYMENT", entite: "Order", entiteId: orderId, details: `Paiement par carte reçu (Stripe${paymentIntent ? ` ${paymentIntent}` : ""})` },
      });
      // Facture par e-mail (ou rappel dans l'historique tant que l'e-mail n'est pas configuré).
      after(() => sendInvoiceAfterPayment(orderId));
      const order = await prisma.order.findUnique({ where: { id: orderId }, select: { reference: true, number: true, total: true, prenom: true, ville: true } });
      if (order) {
        after(() =>
          notifyAdmins({
            title: `💳 Paiement par carte reçu · ${orderLabel(order)}`,
            body: `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(order.total)))} FCFA · ${order.prenom} · ${order.ville}`,
            url: `/admin/commandes/${orderId}`,
            tag: `order-${orderId}`,
          }),
        );
      }
    }
  }
  return NextResponse.json({ received: true });
}
