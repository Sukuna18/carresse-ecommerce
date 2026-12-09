import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { parseSubscription } from "@/lib/web-push";

/** GET : nombre de téléphones qui reçoivent les alertes de commande. */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const devices = await prisma.pushSubscription.count({ where: { userId: { not: null } } });
  return NextResponse.json({ devices });
}

/** POST { endpoint, keys } : ce téléphone reçoit les alertes « nouvelle commande » et « preuve de paiement ». */
export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const sub = parseSubscription(await req.json().catch(() => null));
  if (!sub) return NextResponse.json({ message: "Abonnement invalide" }, { status: 400 });
  const userAgent = req.headers.get("user-agent")?.slice(0, 300);
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { ...sub, userId: user.userId, userAgent },
    update: { p256dh: sub.p256dh, auth: sub.auth, userId: user.userId, customerId: null, userAgent },
  });
  return NextResponse.json({ ok: true });
}

/** DELETE { endpoint } : ce téléphone ne reçoit plus les alertes. */
export async function DELETE(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint === "string") {
    await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: user.userId } });
  }
  return NextResponse.json({ ok: true });
}
