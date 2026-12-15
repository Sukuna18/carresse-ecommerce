"use client";
import { formatAmount, orderCurrency } from "@/lib/currency";

import { BRAND } from "@/config/brand";
import OrderAlerts from "@/common/components/admin/OrderAlerts";
import Link from "next/link";
import { PackagePlus, TicketPercent } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { useFetchOne } from "@/hooks/useApi";
import { AdminPage, Badge, BtnLink, Card, List, ListRow, Loading, money, dateTime, type Tone } from "@/common/components/admin/kit";
import { orderLabel } from "@/lib/order-label";

type Dashboard = {
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    pendingOrders: number;
    confirmedOrders: number;
    productsCount: number;
    weekRevenue: number;
    weekOrders: number;
    pendingTotal: number;
    outOfStock: number;
    pendingReviews: number;
  };
  dailyData: { date: string; revenue: number; orders: number }[];
  topProducts: { name: string; revenue: number; qty: number }[];
  recentOrders: { id: number; reference: string; number?: number | null; prenom: string; nom: string; status: string; total: number; currency?: string | null; createdAt: string }[];
};

const STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "En attente", tone: "amber" },
  CONFIRMED: { label: "Confirmée", tone: "blue" },
  SHIPPED: { label: "Expédiée", tone: "brand" },
  DELIVERED: { label: "Livrée", tone: "green" },
  CANCELLED: { label: "Annulée", tone: "gray" },
};

function StatCard({ href, label, value, hint, color }: { href: string; label: string; value: string; hint: string; color: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-1.5 rounded-[18px] border border-[#ECE7E3] bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(28,25,23,0.06)] md:p-5"
    >
      <span className="text-[0.82rem] font-bold" style={{ color }}>
        {label}
      </span>
      <span className="break-words font-[family-name:var(--font-display)] text-[1.45rem] font-semibold leading-tight text-[#1C1917] md:text-[1.9rem] md:leading-none">
        {value}
      </span>
      <span className="text-[0.8rem] text-[#78716C]">{hint}</span>
    </Link>
  );
}

export default function AdminHome() {
  const { data, isLoading } = useFetchOne<Dashboard>("admin-dashboard", "/dashboard", true, { refetchInterval: 30_000 });

  const now = new Date();
  const greeting = now.getHours() < 18 ? "Bonjour" : "Bonsoir";
  const today = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <AdminPage title="Accueil" subtitle={today.charAt(0).toUpperCase() + today.slice(1)}>
      <div className="flex flex-col gap-5">
        <p className="text-[0.95rem] text-[#57534E]">{greeting}, voici ce qui demande votre attention aujourd&apos;hui.</p>

        <OrderAlerts />

        {isLoading || !data ? (
          <Loading />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                href="/admin/commandes"
                label="À traiter"
                value={String(data.kpis.pendingOrders)}
                hint={`${money(data.kpis.pendingTotal)} en attente`}
                color="#92400E"
              />
              <StatCard
                href="/admin/logistique"
                label="À expédier"
                value={String(data.kpis.confirmedOrders)}
                hint="confirmées, pas encore expédiées"
                color="#065F46"
              />
              <StatCard
                href="/admin/commandes"
                label="Ventes (7 jours)"
                value={money(data.kpis.weekRevenue)}
                hint={`${data.kpis.weekOrders} commande${data.kpis.weekOrders > 1 ? "s" : ""}`}
                color={BRAND.colors.accent}
              />
              <StatCard
                href="/admin/produits"
                label="En rupture"
                value={String(data.kpis.outOfStock)}
                hint="produits visibles à 0 en stock"
                color="#B91C1C"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <BtnLink href="/admin/produits/new" variant="primary">
                <PackagePlus />
                Ajouter un produit
              </BtnLink>
              <BtnLink href="/admin/promos">
                <TicketPercent />
                Créer une réduction
              </BtnLink>
              {data.kpis.pendingReviews > 0 ? (
                <BtnLink href="/admin/avis">
                  {data.kpis.pendingReviews} avis à valider
                </BtnLink>
              ) : null}
            </div>

            <Card className="p-4 md:p-5">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Ventes · 30 derniers jours</h2>
                <span className="font-[family-name:var(--font-display)] text-[1.1rem] font-semibold">{money(data.kpis.totalRevenue)}</span>
              </div>
              <div className="h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyData} margin={{ top: 4, right: 16, bottom: 0, left: 16 }}>
                    <defs>
                      <linearGradient id="sales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={BRAND.colors.accent} stopOpacity={0.25} />
                        <stop offset="100%" stopColor={BRAND.colors.accent} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#A8A29E" }} interval={6} tickFormatter={(d: string) => d.split("-").reverse().join("/")} />
                    <Tooltip
                      formatter={(value) => [money(Number(value)), "Ventes"]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #ECE7E3", fontSize: 13 }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke={BRAND.colors.accent} strokeWidth={2} fill="url(#sales)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-[family-name:var(--font-display)] text-[1.1rem] font-semibold">Dernières commandes</h2>
                  <Link href="/admin/commandes" className="flex min-h-11 items-center text-[0.88rem] font-bold text-shop-accent">
                    Tout voir
                  </Link>
                </div>
                {data.recentOrders.length === 0 ? (
                  <Card className="px-5 py-10 text-center text-[0.9rem] text-[#78716C]">Aucune commande pour le moment.</Card>
                ) : (
                  <List>
                    {data.recentOrders.map((order) => {
                      const status = STATUS[order.status] ?? STATUS.PENDING;
                      return (
                        <ListRow
                          key={order.id}
                          href={`/admin/commandes/${order.id}`}
                          title={`${order.prenom} ${order.nom}`}
                          badge={<Badge tone={status.tone}>{status.label}</Badge>}
                          meta={`${orderLabel(order)} · ${dateTime(order.createdAt)}`}
                          trailing={formatAmount(order.total, orderCurrency(order))}
                        />
                      );
                    })}
                  </List>
                )}
              </div>

              <div>
                <h2 className="mb-2 flex min-h-11 items-center font-[family-name:var(--font-display)] text-[1.1rem] font-semibold">Meilleures ventes</h2>
                {data.topProducts.length === 0 ? (
                  <Card className="px-5 py-10 text-center text-[0.9rem] text-[#78716C]">Pas encore de ventes sur 30 jours.</Card>
                ) : (
                  <List>
                    {data.topProducts.map((product) => (
                      <ListRow key={product.name} title={product.name} meta={`${product.qty} vendu${product.qty > 1 ? "s" : ""}`} trailing={money(product.revenue)} />
                    ))}
                  </List>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminPage>
  );
}
