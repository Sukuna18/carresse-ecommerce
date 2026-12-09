import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { orderIdsByPhone } from "@/lib/order-phone";

const INCLUDE = {
  items: true,
  lot: { select: { id: true, name: true, mode: true, status: true, eta: true, departedAt: true, arrivedAt: true } },
} satisfies Prisma.OrderInclude;

/** Réponse au format attendu par useFetch (clé « admin-orders », partagée avec le menu). */
function page<T>(results: T[], extra: Record<string, unknown> = {}) {
  return NextResponse.json({ results, total_elements: results.length, total_pages: 1, page_number: 1, page_size: results.length, has_next: false, ...extra });
}

/** Recherche : n° de commande, téléphone, e-mail, ville, prénom / nom (archives comprises). */
async function searchWhere(q: string): Promise<Prisma.OrderWhereInput> {
  const or: Prisma.OrderWhereInput[] = [
    { reference: { contains: q, mode: "insensitive" } },
    { email: { contains: q, mode: "insensitive" } },
    { ville: { contains: q, mode: "insensitive" } },
    { paymentRef: { contains: q, mode: "insensitive" } },
    { paymentProofRef: { contains: q, mode: "insensitive" } },
  ];
  // Numéro de commande : « 27 » ou « #27 ».
  const asNumber = q.replace(/^#/, "");
  if (/^\d+$/.test(asNumber) && asNumber.length <= 9) or.push({ number: Number(asNumber) });
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4) {
    // Chiffres seuls (9 derniers) : « 77 123 45 67 » trouve « +221771234567 » et l'inverse.
    const ids = await orderIdsByPhone(digits.slice(-9));
    if (ids.length) or.push({ id: { in: ids } });
  }
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length) {
    or.push({
      AND: words.map((word) => ({
        OR: [{ prenom: { contains: word, mode: "insensitive" as const } }, { nom: { contains: word, mode: "insensitive" as const } }],
      })),
    });
  }
  return { OR: or };
}

/**
 * Liste admin des commandes.
 *  - `?q=` : recherche (≥ 2 caractères), archives comprises, 200 résultats max ;
 *  - `?archived=1&limit=` : les archivées, par pages de 100 (total renvoyé) ;
 *  - sinon : les 300 plus récentes + toutes celles encore en cours (non archivées).
 */
export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const q = (params.get("q") ?? params.get("search") ?? "").trim().slice(0, 100);

  if (q.length >= 2) {
    const orders = await prisma.order.findMany({ where: await searchWhere(q), include: INCLUDE, orderBy: { createdAt: "desc" }, take: 200 });
    return page(orders, { search: true });
  }

  if (params.get("archived") === "1") {
    const limit = Math.min(Math.max(Number(params.get("limit")) || 100, 1), 3000);
    const where: Prisma.OrderWhereInput = { archivedAt: { not: null } };
    const [orders, total] = await Promise.all([
      prisma.order.findMany({ where, include: INCLUDE, orderBy: { createdAt: "desc" }, take: limit }),
      prisma.order.count({ where }),
    ]);
    return page(orders, { total_elements: total, has_next: orders.length < total });
  }

  const [recent, open] = await Promise.all([
    prisma.order.findMany({ where: { archivedAt: null }, include: INCLUDE, orderBy: { createdAt: "desc" }, take: 300 }),
    // Une vieille commande pas encore livrée ne doit jamais disparaître de la liste.
    prisma.order.findMany({
      where: { archivedAt: null, status: { notIn: ["CANCELLED", "DELIVERED"] } },
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
  ]);
  const byId = new Map([...recent, ...open].map((order) => [order.id, order]));
  const orders = [...byId.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return page(orders);
}
