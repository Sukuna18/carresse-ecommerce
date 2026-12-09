import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { capturePayPalOrder, paypalConfigured, verifyPayPalWebhook } from "@/lib/paypal";
import { markPaidByPayPal } from "@/lib/paypal-orders";

/**
 * Notification de PayPal, au cas où le client ferme la page avant de revenir sur le site :
 * un paiement validé est encaissé, un paiement encaissé passe la commande payée.
 * Seuls les événements signés par PayPal sont pris en compte (PAYPAL_WEBHOOK_ID).
 */
export async function POST(req: NextRequest) {
  if (!paypalConfigured()) return NextResponse.json({ ok: true });
  const event = (await req.json().catch(() => null)) as {
    event_type?: string;
    resource?: { id?: string; supplementary_data?: { related_ids?: { order_id?: string } } };
  } | null;
  if (!event || !(await verifyPayPalWebhook(req.headers, event))) return NextResponse.json({ message: "Signature invalide" }, { status: 400 });

  try {
    const paypalOrderId =
      event.event_type === "CHECKOUT.ORDER.APPROVED" ? event.resource?.id : event.resource?.supplementary_data?.related_ids?.order_id;
    if (!paypalOrderId || !["CHECKOUT.ORDER.APPROVED", "PAYMENT.CAPTURE.COMPLETED"].includes(event.event_type ?? "")) {
      return NextResponse.json({ ok: true });
    }
    const order = await prisma.order.findFirst({ where: { paymentRef: paypalOrderId, paiement: "paypal" }, select: { id: true, paymentStatus: true } });
    if (!order || order.paymentStatus === "paid") return NextResponse.json({ ok: true });
    const result = await capturePayPalOrder(paypalOrderId);
    if ("capture" in result) await markPaidByPayPal(order.id, result.capture);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[paypal] notification", err);
    // PayPal la renverra plus tard.
    return NextResponse.json({ message: "Erreur" }, { status: 500 });
  }
}
