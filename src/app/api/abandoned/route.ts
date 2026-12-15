import { toXof } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import { siteOrigin } from "@/lib/site";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { abandonedCartMessage, unpaidOrderMessage, whatsappLink } from "@/lib/customers";
import { cartToken, trackingPath } from "@/lib/invoice-link";
import { formatMoney } from "@/lib/money";
import { orderLabel } from "@/lib/order-label";

/** Un panier compte comme abandonné après 30 min sans commande. */
const CART_IDLE_MS = 30 * 60 * 1000;
/** Une commande Wave compte comme « non payée » après 1 h sans paiement ni reçu. */
const UNPAID_IDLE_MS = 60 * 60 * 1000;
/** Les paniers abandonnés sont gardés 30 jours, puis supprimés. */
const KEEP_DAYS = 30;

type CartLine = { name?: string; quantity?: number; image?: string };

/**
 * GET — « Paniers abandonnés » : paniers laissés au checkout et commandes Wave
 * jamais payées, chacun avec sa relance WhatsApp prête à envoyer.
 */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const now = Date.now();
  const origin = siteOrigin(req.nextUrl.origin);
  const since30 = new Date(now - KEEP_DAYS * 24 * 3600 * 1000);
  await prisma.abandonedCheckout.deleteMany({ where: { createdAt: { lt: since30 } } }).catch(() => {});

  const [drafts, unpaidOrders, recovered] = await Promise.all([
    prisma.abandonedCheckout.findMany({
      // Une relance touche aussi updatedAt : un panier relancé reste listé.
      where: { status: "open", OR: [{ updatedAt: { lt: new Date(now - CART_IDLE_MS) } }, { reminderCount: { gt: 0 } }] },
      orderBy: { updatedAt: "desc" },
      take: 300,
    }),
    prisma.order.findMany({
      where: {
        status: "PENDING",
        paiement: { in: ["wave", "orange_money"] },
        paymentStatus: { not: "paid" },
        paymentDeclaredAt: null,
        createdAt: { lt: new Date(now - UNPAID_IDLE_MS), gte: since30 },
      },
      include: { items: { select: { productName: true, quantity: true, productImage: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.abandonedCheckout.findMany({
      where: { status: "recovered", updatedAt: { gte: since30 }, reminderCount: { gt: 0 }, orderId: { not: null } },
      select: { orderId: true },
    }),
  ]);

  const recoveredOrders = recovered.length
    ? await prisma.order.findMany({
        where: { id: { in: recovered.map((row) => row.orderId!) }, status: { not: "CANCELLED" } },
        select: { total: true, xofRate: true },
      })
    : [];

  const carts = drafts.map((draft) => {
    const items = (Array.isArray(draft.items) ? (draft.items as CartLine[]) : []).map((item) => ({
      name: String(item.name ?? "Article"),
      quantity: Number(item.quantity) || 1,
      image: typeof item.image === "string" ? item.image : null,
    }));
    const link = `${origin}/panier/recuperer/${draft.id}?t=${encodeURIComponent(cartToken(draft.id))}`;
    return {
      id: draft.id,
      name: `${draft.prenom} ${draft.nom}`.trim(),
      phone: draft.phone,
      email: draft.email,
      ville: draft.ville,
      subtotal: draft.subtotal,
      items,
      registered: Boolean(draft.customerId),
      updatedAt: draft.updatedAt,
      remindedAt: draft.remindedAt,
      reminderCount: draft.reminderCount,
      whatsappUrl: whatsappLink(draft.phone, abandonedCartMessage({ prenom: draft.prenom, items, link })),
    };
  });

  const unpaid = unpaidOrders.map((order) => {
    const link = `${origin}${trackingPath(order)}`;
    return {
      id: order.id,
      reference: order.reference,
      number: order.number,
      name: `${order.prenom} ${order.nom}`.trim(),
      phone: order.telephone,
      email: order.email,
      total: Number(order.total),
      items: order.items.map((item) => ({ name: item.productName, quantity: item.quantity, image: item.productImage })),
      createdAt: order.createdAt,
      remindedAt: order.paymentReminderAt,
      reminderCount: order.paymentReminderCount,
      whatsappUrl: whatsappLink(
        order.telephone,
        unpaidOrderMessage({ prenom: order.prenom, reference: orderLabel(order), total: formatMoney(Number(order.total)), link, paiement: order.paiement }),
      ),
    };
  });

  return NextResponse.json({
    carts,
    unpaid,
    emailEnabled: emailConfigured(),
    stats: {
      carts: carts.length,
      unpaid: unpaid.length,
      recovered: recoveredOrders.length,
      recoveredRevenue: recoveredOrders.reduce((sum, order) => sum + toXof(order.total, order.xofRate), 0),
    },
  });
}
