import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessOrder } from "@/lib/order-access";
import { capturePayPalOrder, paypalConfigured } from "@/lib/paypal";
import { markPaidByPayPal } from "@/lib/paypal-orders";

/** POST /api/storefront/orders/[référence]/paypal/capture?t=… — retour de PayPal : encaisse, la commande passe payée. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!paypalConfigured()) return NextResponse.json({ message: "PayPal n'est pas disponible pour le moment." }, { status: 503 });
  const reference = decodeURIComponent((await params).id).trim();
  const order = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, customerId: true, paiement: true, paymentRef: true, paymentStatus: true },
  });
  if (!order || !(await canAccessOrder(req, order))) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (order.paymentStatus === "paid") return NextResponse.json({ ok: true });
  if (order.paiement !== "paypal" || !order.paymentRef) {
    return NextResponse.json({ message: "Aucun paiement PayPal en cours pour cette commande." }, { status: 409 });
  }
  try {
    const result = await capturePayPalOrder(order.paymentRef);
    if ("error" in result) return NextResponse.json({ message: result.error }, { status: 402 });
    const paid = await markPaidByPayPal(order.id, result.capture);
    if ("error" in paid) return NextResponse.json({ message: paid.error }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[paypal] encaissement", err);
    return NextResponse.json({ message: "PayPal ne répond pas. Réessayez dans un instant : vous ne serez pas débité deux fois." }, { status: 502 });
  }
}
