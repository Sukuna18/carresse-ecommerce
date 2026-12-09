import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { statusMessage } from "../order-events";

const schema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
  status: z.enum(["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]),
});

/** Change le statut de plusieurs commandes d'un coup. */
export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Sélection invalide" }, { status: 400 });
  const { ids, status } = parsed.data;

  const toUpdate = await prisma.order.findMany({
    where: { id: { in: ids }, status: { not: status } },
    select: { id: true },
  });
  const targetIds = toUpdate.map((o) => o.id);

  if (targetIds.length > 0) {
    await prisma.$transaction([
      prisma.order.updateMany({ where: { id: { in: targetIds } }, data: { status } }),
      prisma.auditLog.createMany({
        data: targetIds.map((id) => ({ action: "STATUS", entite: "Order", entiteId: id, details: statusMessage(status) })),
      }),
    ]);
  }

  return NextResponse.json({ updated: targetIds.length });
}
