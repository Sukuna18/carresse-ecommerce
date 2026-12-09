import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { orderIdsByPhone, phoneTail } from "@/lib/order-phone";

/**
 * « Nouvelle commande » : retrouve un client déjà venu (nom, téléphone ou e-mail) pour
 * reprendre ses coordonnées de sa dernière commande.
 */
export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ results: [] });

  const or: Prisma.OrderWhereInput[] = [{ email: { contains: q, mode: "insensitive" } }];
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4) {
    const ids = await orderIdsByPhone(digits.slice(-9), 60);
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

  const orders = await prisma.order.findMany({
    where: { OR: or },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { prenom: true, nom: true, telephone: true, email: true, adresse: true, quartier: true, ville: true },
  });
  // Un résultat par client (9 derniers chiffres du téléphone), sa commande la plus récente.
  const seen = new Set<string>();
  const results = orders.filter((order) => {
    const key = phoneTail(order.telephone) || order.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return NextResponse.json({ results: results.slice(0, 8) });
}
