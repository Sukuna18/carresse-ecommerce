import { prisma } from "@/lib/prisma";
import { emailKey, phoneKey } from "@/lib/customers";
import { toXof } from "@/lib/currency";

type ClientOrder = {
  id: number;
  reference: string;
  number: number;
  customerId: number | null;
  total: unknown;
  currency: string;
  xofRate: unknown;
  status: string;
  paymentStatus: string;
  createdAt: Date;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  ville: string;
  country: string;
};

type Row = {
  id: string;
  name: string;
  email: string | null;
  telephone: string | null;
  location: string | null;
  registered: boolean;
  orders: ClientOrder[];
  /** Clés (tel:/mail:) sous lesquelles la personne est connue. */
  keys: Set<string>;
};

/** Segments affichés en filtres sur la page « Clients » (comme Shopify). */
export const CLIENT_SEGMENTS = ["vip", "new", "lapsed", "prospect", "abandoned"] as const;
export type ClientSegment = (typeof CLIENT_SEGMENTS)[number];

const DAY = 24 * 3600 * 1000;
/** VIP : au moins 3 commandes payées, ou 150 000 FCFA payés (non payées et annulées exclues). */
const VIP_ORDERS = 3;
const VIP_SPENT = 150_000;

/**
 * Base clients = comptes inscrits + acheteurs sans compte + contacts laissés au
 * checkout sans commande (prospects), fusionnés par téléphone / e-mail.
 */
export async function loadClientRows(now = new Date()) {
  const [accounts, orders, profiles, openCarts] = await Promise.all([
    prisma.customer.findMany({ select: { id: true, prenom: true, nom: true, email: true, telephone: true, ville: true } }),
    prisma.order.findMany({
      select: {
        id: true,
        reference: true,
        number: true,
        customerId: true,
        total: true,
        currency: true,
        xofRate: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
        prenom: true,
        nom: true,
        email: true,
        telephone: true,
        ville: true,
        country: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customerProfile.findMany(),
    prisma.abandonedCheckout.findMany({ where: { status: "open" }, select: { phone: true, email: true } }),
  ]);

  const rows = new Map<string, Row>();
  const rowByKey = new Map<string, Row>();
  const link = (row: Row, keys: (string | null)[]) => {
    for (const key of keys) {
      if (!key) continue;
      row.keys.add(key);
      if (!rowByKey.has(key)) rowByKey.set(key, row);
    }
  };

  // Compte → fiche (plusieurs comptes avec le même numéro/e-mail = une seule personne).
  const rowByAccount = new Map<number, Row>();
  for (const account of accounts) {
    const accountKeys = [phoneKey(account.telephone), emailKey(account.email)];
    const same = accountKeys.map((key) => (key ? rowByKey.get(key) : undefined)).find(Boolean);
    if (same) {
      rowByAccount.set(account.id, same);
      link(same, accountKeys);
      continue;
    }
    const row: Row = {
      id: `c-${account.id}`,
      name: `${account.prenom} ${account.nom}`.trim() || account.email,
      email: account.email,
      telephone: account.telephone || null,
      location: account.ville || null,
      registered: true,
      orders: [],
      keys: new Set(),
    };
    rows.set(row.id, row);
    rowByAccount.set(account.id, row);
    link(row, accountKeys);
  }

  for (const order of orders) {
    const keys = [phoneKey(order.telephone), emailKey(order.email)].filter(Boolean) as string[];
    let row = (order.customerId ? rowByAccount.get(order.customerId) : undefined) ?? keys.map((key) => rowByKey.get(key)).find(Boolean);
    if (!row) {
      row = {
        id: `g-${keys[0] ?? order.id}`,
        name: `${order.prenom} ${order.nom}`.trim(),
        email: order.email || null,
        telephone: order.telephone || null,
        location: null,
        registered: false,
        orders: [],
        keys: new Set(),
      };
      rows.set(row.id, row);
    }
    link(row, keys);
    row.orders.push(order);
    // Commandes de la plus récente à la plus ancienne : la première donne la ville actuelle.
    row.location ??= [order.ville, order.country].filter(Boolean).join(", ") || null;
    row.telephone ??= order.telephone || null;
  }

  // Contact laissé au checkout sans commande : prospect.
  for (const profile of profiles) {
    const keys = [phoneKey(profile.phone), emailKey(profile.email), profile.key];
    const existing = keys.map((key) => (key ? rowByKey.get(key) : undefined)).find(Boolean);
    if (existing) {
      link(existing, keys);
      continue;
    }
    const row: Row = {
      id: `g-${profile.key}`,
      name: profile.name || profile.phone || profile.email || "",
      email: profile.email,
      telephone: profile.phone,
      location: null,
      registered: false,
      orders: [],
      keys: new Set(),
    };
    rows.set(row.id, row);
    link(row, keys);
  }

  const profileByKey = new Map(profiles.map((profile) => [profile.key, profile]));
  const openCartsByRow = new Map<Row, number>();
  for (const cart of openCarts) {
    const row = rowByKey.get(phoneKey(cart.phone) ?? "") ?? rowByKey.get(emailKey(cart.email) ?? "");
    if (row) openCartsByRow.set(row, (openCartsByRow.get(row) ?? 0) + 1);
  }

  const result = [...rows.values()].map((row) => {
    const counted = row.orders.filter((order) => order.status !== "CANCELLED");
    // Dépensé = argent reçu : une commande compte une fois payée, jamais avant.
    const paid = counted.filter((order) => order.paymentStatus === "paid");
    // En FCFA : une commande en DH ou en € compte au taux du jour où elle a été passée.
    const totalSpent = paid.reduce((sum, order) => sum + toXof(order.total, order.xofRate), 0);
    const profile = [...row.keys].map((key) => profileByKey.get(key)).find(Boolean) ?? null;
    const lastOrderAt = row.orders[0]?.createdAt ?? null;
    const firstOrderAt = row.orders.at(-1)?.createdAt ?? null;

    const segments: ClientSegment[] = [];
    if (paid.length >= VIP_ORDERS || totalSpent >= VIP_SPENT) segments.push("vip");
    if (counted.length === 1 && firstOrderAt && now.getTime() - firstOrderAt.getTime() < 30 * DAY) segments.push("new");
    if (lastOrderAt && now.getTime() - lastOrderAt.getTime() > 90 * DAY) segments.push("lapsed");
    if (row.orders.length === 0) segments.push("prospect");
    const abandonedCarts = openCartsByRow.get(row) ?? 0;
    if (abandonedCarts > 0) segments.push("abandoned");

    return {
      id: row.id,
      /** Clé de la fiche client, pour les étiquettes et la note. */
      key: profile?.key ?? [...row.keys][0] ?? null,
      name: row.name,
      email: row.email,
      telephone: row.telephone,
      location: row.location,
      registered: row.registered,
      ordersCount: row.orders.length,
      totalSpent,
      lastOrderAt,
      createdAt: profile?.createdAt ?? firstOrderAt,
      tags: profile?.tags ?? [],
      note: profile?.note ?? "",
      segments,
      abandonedCarts,
      recentOrders: row.orders.slice(0, 10).map((order) => ({
        id: order.id,
        reference: order.reference,
        number: order.number,
        total: Number(order.total),
        currency: order.currency,
        status: order.status,
        paymentStatus: order.paymentStatus,
        createdAt: order.createdAt,
      })),
    };
  });

  result.sort((a, b) => b.totalSpent - a.totalSpent || b.ordersCount - a.ordersCount);
  return result;
}
