import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { verifyOrderToken } from "@/lib/invoice-link";

/**
 * POST { orders: [{ reference, token }] } — les commandes passées sans compte
 * sur cet appareil rejoignent le compte connecté. Le lien de suivi signé gardé
 * sur l'appareil est la preuve qu'elles sont les siennes : un e-mail ou un
 * numéro seul ne suffit jamais (n'importe qui peut les saisir).
 * Seules les commandes rattachées à aucun compte sont liées.
 */
export async function POST(req: NextRequest) {
  const customer = await getCustomer(req);
  if (!customer) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { orders?: unknown };
  const entries = (Array.isArray(body.orders) ? body.orders.slice(0, 20) : []).filter(
    (e): e is { reference: string; token: string } =>
      Boolean(e) && typeof e === "object" && typeof (e as { reference?: unknown }).reference === "string" && typeof (e as { token?: unknown }).token === "string",
  );
  if (entries.length === 0) return NextResponse.json({ claimed: 0, references: [] });

  const orders = await prisma.order.findMany({
    where: { reference: { in: entries.map((e) => e.reference.slice(0, 64)) } },
    select: { id: true, reference: true, customerId: true },
  });
  const proven = orders.filter((o) => verifyOrderToken(o.id, entries.find((e) => e.reference === o.reference)?.token));
  const ids = proven.filter((o) => o.customerId === null).map((o) => o.id);

  const result = ids.length
    ? await prisma.order.updateMany({ where: { id: { in: ids }, customerId: null }, data: { customerId: customer.customerId } })
    : { count: 0 };
  if (result.count > 0) {
    await prisma.auditLog.createMany({
      data: ids.map((entiteId) => ({ action: "UPDATE", entite: "Order", entiteId, details: "Commande rattachée au compte client" })),
    });
  }
  // Déjà sur ce compte ou tout juste rattachées : plus besoin de les garder sur l'appareil.
  const linked = proven.filter((o) => o.customerId === null || o.customerId === customer.customerId).map((o) => o.reference);
  return NextResponse.json({ claimed: result.count, references: linked });
}
