import { toXof } from "@/lib/currency";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const since = new Date();
  since.setDate(since.getDate() - 30);

  // Ventes = argent reçu : commandes payées (non annulées), comptées le jour du paiement.
  // Une commande passée mais pas encore payée n'entre ni dans les ventes ni dans le graphique.
  const paidWhere: Prisma.OrderWhereInput = {
    paymentStatus: "paid",
    status: { not: "CANCELLED" },
    OR: [{ paidAt: { gte: since } }, { paidAt: null, createdAt: { gte: since } }],
  };
  const [paidOrders, orders, productsCount, collectionsCount, reviewsCount, pendingOrders, confirmedOrders, recentOrders, outOfStock, pendingReviews, pendingSum] = await Promise.all([
    prisma.order.findMany({ where: paidWhere, select: { total: true, xofRate: true, paidAt: true, createdAt: true } }),
    prisma.order.findMany({
      where: { createdAt: { gte: since } },
      select: { total: true, status: true, paiement: true, createdAt: true },
    }),
    prisma.product.count({ where: { disabled: false } }),
    prisma.collection.count(),
    prisma.review.count(),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.order.count({ where: { status: "CONFIRMED" } }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, reference: true, number: true, prenom: true, nom: true, status: true, total: true, currency: true, createdAt: true },
    }),
    prisma.product.count({ where: { disabled: false, isPreorder: false, stock: { lte: 0 } } }),
    prisma.review.count({ where: { approved: false } }),
    prisma.order.findMany({ where: { status: "PENDING" }, select: { total: true, xofRate: true } }),
  ]);

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const paidOn = (o: { paidAt: Date | null; createdAt: Date }) => o.paidAt ?? o.createdAt;
  const weekOrders = paidOrders.filter((o) => paidOn(o) >= weekAgo);
  // Tout est ramené en FCFA : une commande en DH ou en € compte au taux du jour de la commande.
  const pendingTotal = pendingSum.reduce((sum, o) => sum + toXof(o.total, o.xofRate), 0);

  const totalRevenue = paidOrders.reduce((sum, o) => sum + toXof(o.total, o.xofRate), 0);

  // CA par jour (30 derniers jours)
  const dayMap = new Map<string, { revenue: number; orders: number }>();
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dayMap.set(key, { revenue: 0, orders: 0 });
  }
  for (const o of paidOrders) {
    const key = paidOn(o).toISOString().slice(0, 10);
    const entry = dayMap.get(key);
    if (entry) {
      entry.revenue += toXof(o.total, o.xofRate);
      entry.orders += 1;
    }
  }
  const dailyData = Array.from(dayMap.entries()).map(([date, v]) => ({ date: date.slice(5), ...v }));

  // Statuts commandes
  const statusMap: Record<string, number> = { PENDING: 0, CONFIRMED: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0 };
  for (const o of orders) statusMap[o.status] = (statusMap[o.status] ?? 0) + 1;
  const statusData = [
    { name: "En attente", value: statusMap.PENDING ?? 0 },
    { name: "Confirmée", value: statusMap.CONFIRMED ?? 0 },
    { name: "Expédiée", value: statusMap.SHIPPED ?? 0 },
    { name: "Livrée", value: statusMap.DELIVERED ?? 0 },
    { name: "Annulée", value: statusMap.CANCELLED ?? 0 },
  ];

  // Méthodes de paiement
  const payMap: Record<string, number> = {};
  for (const o of orders) payMap[o.paiement] = (payMap[o.paiement] ?? 0) + 1;
  const paymentData = Object.entries(payMap).map(([name, value]) => ({ name, value }));

  // Top produits (commandes payées sur 30 jours)
  const orderItems = await prisma.orderItem.findMany({
    where: { order: paidWhere },
    select: { productName: true, quantity: true, price: true, order: { select: { xofRate: true } } },
  });
  const prodMap = new Map<string, { qty: number; revenue: number }>();
  for (const it of orderItems) {
    const cur = prodMap.get(it.productName) ?? { qty: 0, revenue: 0 };
    cur.qty += it.quantity;
    cur.revenue += toXof(Number(it.price) * it.quantity, it.order.xofRate);
    prodMap.set(it.productName, cur);
  }
  const topProducts = Array.from(prodMap.entries())
    .map(([name, v]) => ({ name, revenue: v.revenue, qty: v.qty }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return NextResponse.json({
    kpis: {
      totalRevenue,
      totalOrders: orders.length,
      confirmedOrders,
      pendingOrders,
      productsCount,
      collectionsCount,
      weekRevenue: weekOrders.reduce((sum, o) => sum + toXof(o.total, o.xofRate), 0),
      weekOrders: weekOrders.length,
      pendingTotal,
      outOfStock,
      pendingReviews,
    },
    recentOrders: recentOrders.map((o) => ({ ...o, total: Number(o.total) })),
    dailyData,
    statusData,
    paymentData,
    topProducts,
    reviewsCount,
  });
}