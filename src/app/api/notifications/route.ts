import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { broadcastPush, pushConfigured } from "@/lib/web-push";

/** GET : nombre d'abonnés (clients et visiteurs) et dernières notifications envoyées. */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const [subscriberCount, recentNotifications] = await Promise.all([
    prisma.pushSubscription.count({ where: { userId: null } }),
    prisma.notification.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  return NextResponse.json({ subscriberCount, recentNotifications, configured: pushConfigured });
}

/** POST { title, message, type, targetUrl } : envoie une notification à tous les abonnés. */
export async function POST(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  if (!pushConfigured) return NextResponse.json({ message: "Notifications pas encore configurées (clés VAPID)" }, { status: 503 });

  const body = (await req.json().catch(() => null)) as { title?: unknown; message?: unknown; type?: unknown; targetUrl?: unknown } | null;
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 500) : "";
  const type = ["promo", "launch", "order", "loyalty"].includes(String(body?.type)) ? String(body?.type) : "promo";
  // Une page de ce site uniquement (« //autre.site » en sortirait).
  const url = typeof body?.targetUrl === "string" && body.targetUrl.startsWith("/") && !/^\/[/\\]/.test(body.targetUrl) ? body.targetUrl : "/";
  if (!title || !message) return NextResponse.json({ message: "Titre et message requis" }, { status: 400 });

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: null },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  const { delivered, failed, goneIds } = await broadcastPush(subscriptions, { title, body: message, url, tag: `broadcast-${Date.now()}` });
  if (goneIds.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: goneIds } } });

  const notification = await prisma.notification.create({
    data: { title, body: message, type, url, sentAt: new Date(), deliveredCount: delivered, failedCount: failed },
  });
  return NextResponse.json({ ok: true, notification, delivered });
}
