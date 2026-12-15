import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";

export async function GET(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const orders = await prisma.order.findMany({
    where: { customerId: auth.customerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, reference: true, number: true, status: true, total: true, currency: true, createdAt: true,
      livraison: true, paiement: true, paymentStatus: true, paymentDeclaredAt: true,
      lot: { select: { status: true } },
      items: { select: { id: true, productName: true, productImage: true, price: true, quantity: true } },
    },
  });

  return NextResponse.json({ results: orders });
}
