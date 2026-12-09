import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { parseSubscription } from "@/lib/web-push";

/**
 * POST { endpoint, keys } : ce navigateur reçoit les notifications de la boutique
 * (offres, nouveautés). DELETE { endpoint } : il ne les reçoit plus.
 * Un téléphone d'admin (alertes de commande) n'est jamais repris par un client.
 */
export async function POST(req: NextRequest) {
  const sub = parseSubscription(await req.json().catch(() => null));
  if (!sub) return NextResponse.json({ message: "Abonnement invalide" }, { status: 400 });
  const customer = await getCustomer(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 300);
  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint: sub.endpoint }, select: { userId: true } });
  if (existing?.userId) return NextResponse.json({ ok: true });
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { ...sub, customerId: customer?.customerId ?? null, userAgent },
    update: { p256dh: sub.p256dh, auth: sub.auth, customerId: customer?.customerId ?? null, userAgent },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return NextResponse.json({ message: "Endpoint requis" }, { status: 400 });
  await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: null } });
  return NextResponse.json({ ok: true });
}
