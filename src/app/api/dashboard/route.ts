import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const since = new Date();
  since.setDate(since.getDate() - 30);

  const [orders, productsCount, collectionsCount, reviewsCount, pendingOrders, confirmedOrders, recentOrders, outOfStock, pendingReviews, pendingSum] = await Promise.all([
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
      select: { id: true, reference: true, number: true, prenom: true, nom: true, status: true, total: true, createdAt: true },
    }),
    prisma.product.count({ where: { disabled: false, isPreorder: false, stock: { lte: 0 } } }),
    prisma.review.count({ where: { approved: false } }),
    prisma.order.aggregate({ where: { status: "PENDING" }, _sum: { total: true } }),
  ]);

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekOrders = orders.filter((o) => o.status !== "CANCELLED" && o.createdAt >= weekAgo);
  const pendingTotal = Number(pendingSum._sum.total ?? 0);

  const totalRevenue = orders
    .filter((o) => o.status !== "CANCELLED")
    .reduce((sum, o) => sum + Number(o.total), 0);

  // CA par jour (30 derniers jours)
  const dayMap = new Map<string, { revenue: number; orders: number }>();
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dayMap.set(key, { revenue: 0, orders: 0 });
  }
  for (const o of orders) {
    if (o.status === "CANCELLED") continue;
    const key = o.createdAt.toISOString().slice(0, 10);
    const entry = dayMap.get(key);
    if (entry) {
      entry.revenue += Number(o.total);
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

  // Top produits (par quantité vendue sur 30 jours)
  const orderItems = await prisma.orderItem.findMany({
    where: { order: { createdAt: { gte: since }, status: { not: "CANCELLED" } } },
    select: { productName: true, quantity: true, price: true },
  });
  const prodMap = new Map<string, { qty: number; revenue: number }>();
  for (const it of orderItems) {
    const cur = prodMap.get(it.productName) ?? { qty: 0, revenue: 0 };
    cur.qty += it.quantity;
    cur.revenue += Number(it.price) * it.quantity;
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
      weekRevenue: weekOrders.reduce((sum, o) => sum + Number(o.total), 0),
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