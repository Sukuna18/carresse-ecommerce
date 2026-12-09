import type { NextRequest } from "next/server";
import { getCustomer } from "@/lib/customer-auth";
import { verifyOrderToken } from "@/lib/invoice-link";

/** Accès à une commande depuis la boutique : lien signé (?t=…) ou client connecté propriétaire. */
export async function canAccessOrder(req: NextRequest, order: { id: number; customerId: number | null }) {
  if (verifyOrderToken(order.id, req.nextUrl.searchParams.get("t"))) return true;
  const customer = await getCustomer(req);
  return customer != null && order.customerId === customer.customerId;
}
