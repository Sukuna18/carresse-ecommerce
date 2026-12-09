import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessOrder } from "@/lib/order-access";
import { orderToken } from "@/lib/invoice-link";
import { createPayPalCheckout, paypalConfigured } from "@/lib/paypal";

/**
 * POST /api/storefront/orders/[référence]/paypal?t=… — démarre le paiement PayPal d'une
 * commande non payée : renvoie la page PayPal où aller. Le montant vient de la commande
 * enregistrée (prix et livraison recalculés par le serveur), jamais du navigateur.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!paypalConfigured()) return NextResponse.json({ message: "PayPal n'est pas disponible pour le moment." }, { status: 503 });
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = () => NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (reference.length < 8 || reference.length > 64) return notFound();
  const order = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, reference: true, customerId: true, total: true, status: true, paiement: true, paymentStatus: true },
  });
  if (!order || !(await canAccessOrder(req, order))) return notFound();
  if (order.paiement !== "paypal") return NextResponse.json({ message: "Cette commande n'est pas payée par PayPal." }, { status: 409 });
  if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
  if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });

  const site = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const ref = encodeURIComponent(order.reference);
  const token = encodeURIComponent(orderToken(order.id));
  try {
    const checkout = await createPayPalCheckout(
      { reference: order.reference, total: Number(order.total) },
      `${site}/paypal/retour?ref=${ref}&t=${token}`,
      `${site}/commande/${ref}?t=${token}&paypal=annule`,
    );
    // Gardé : la page de retour et la notification PayPal retrouvent ce paiement depuis la commande.
    await prisma.order.update({ where: { id: order.id }, data: { paymentRef: checkout.paypalOrderId } });
    return NextResponse.json({ approveUrl: checkout.approveUrl, eur: checkout.eur });
  } catch (err) {
    console.error("[paypal] création", err);
    return NextResponse.json({ message: "PayPal ne répond pas. Réessayez dans un instant." }, { status: 502 });
  }
}
