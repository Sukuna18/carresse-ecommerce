import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { getShopSettings } from "@/lib/shop-settings";
import { addDays, delayMaxDays, LOT_STATUSES, type LotStatus } from "@/lib/import-lots";
import { lotInclude, logLotEvent, lotStatusMessage, withTrackPaths } from "@/lib/lots-server";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  carrier: z.string().trim().max(80).nullish(),
  trackingNumber: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(2000).nullish(),
  eta: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullish(),
  status: z.enum(LOT_STATUSES as [LotStatus, ...LotStatus[]]).optional(),
  /** Commandes à ajouter au lot / à en retirer. */
  addOrderIds: z.array(z.number().int().positive()).max(500).optional(),
  removeOrderIds: z.array(z.number().int().positive()).max(500).optional(),
});

async function auth(req: NextRequest) {
  return verifyAuth(req);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const lot = await prisma.importLot.findUnique({ where: { id: Number((await params).id) || 0 }, include: lotInclude });
  return lot ? NextResponse.json(withTrackPaths(lot)) : NextResponse.json({ message: "Lot introuvable" }, { status: 404 });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const id = Number((await params).id) || 0;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Modification invalide" }, { status: 400 });
  const body = parsed.data;

  const lot = await prisma.importLot.findUnique({ where: { id }, include: { orders: { select: { id: true } } } });
  if (!lot) return NextResponse.json({ message: "Lot introuvable" }, { status: 404 });

  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.carrier !== undefined) data.carrier = body.carrier || null;
  if (body.trackingNumber !== undefined) data.trackingNumber = body.trackingNumber || null;
  if (body.notes !== undefined) data.notes = body.notes || null;
  if (body.eta !== undefined) data.eta = body.eta ? new Date(body.eta) : null;

  const statusChanged = body.status && body.status !== lot.status;
  if (statusChanged) {
    data.status = body.status;
    const now = new Date();
    if (body.status === "in_transit") {
      data.departedAt = lot.departedAt ?? now;
      data.arrivedAt = null;
      // Arrivée estimée d'après le délai du mode (modifiable ensuite).
      if (!lot.eta && body.eta === undefined) {
        const settings = await getShopSettings();
        const days = delayMaxDays(lot.mode === "fret" ? settings.fretDelay : settings.expressDelay);
        if (days) data.eta = addDays(now, days);
      }
    }
    if (body.status === "arrived") data.arrivedAt = now;
    if (body.status === "ordered") {
      data.departedAt = null;
      data.arrivedAt = null;
    }
  }

  // Seules les commandes éligibles (payées/confirmées, sans lot) peuvent être ajoutées.
  const add = body.addOrderIds?.length
    ? (
        await prisma.order.findMany({
          where: {
            id: { in: body.addOrderIds },
            lotId: null,
            status: { in: ["PENDING", "CONFIRMED"] },
            OR: [{ status: "CONFIRMED" }, { paymentStatus: "paid" }],
          },
          select: { id: true },
        })
      ).map((o) => o.id)
    : [];
  const remove = body.removeOrderIds?.length
    ? lot.orders.filter((o) => body.removeOrderIds!.includes(o.id)).map((o) => o.id)
    : [];

  await prisma.$transaction([
    prisma.importLot.update({ where: { id }, data }),
    ...(add.length ? [prisma.order.updateMany({ where: { id: { in: add } }, data: { lotId: id } })] : []),
    // Une commande payée qui part dans un lot est de fait confirmée.
    ...(add.length ? [prisma.order.updateMany({ where: { id: { in: add }, status: "PENDING" }, data: { status: "CONFIRMED" } })] : []),
    ...(remove.length ? [prisma.order.updateMany({ where: { id: { in: remove }, lotId: id }, data: { lotId: null } })] : []),
  ]);

  const name = body.name ?? lot.name;
  const current = (body.status ?? lot.status) as LotStatus;
  if (add.length) await logLotEvent(add, `Ajoutée au lot ${name} — ${lotStatusMessage(name, current)}`);
  if (remove.length) await logLotEvent(remove, `Retirée du lot ${name}`);
  if (statusChanged) {
    const stillIn = lot.orders.map((o) => o.id).filter((o) => !remove.includes(o)).concat(add);
    await logLotEvent([...new Set(stillIn)], lotStatusMessage(name, current));
  }

  const updated = await prisma.importLot.findUnique({ where: { id }, include: lotInclude });
  return NextResponse.json(updated ? withTrackPaths(updated) : null);
}

/** DELETE : supprime le lot ; ses commandes redeviennent « sans lot ». */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const id = Number((await params).id) || 0;
  const lot = await prisma.importLot.findUnique({ where: { id }, include: { orders: { select: { id: true } } } });
  if (!lot) return NextResponse.json({ message: "Lot introuvable" }, { status: 404 });
  await prisma.importLot.delete({ where: { id } });
  await logLotEvent(lot.orders.map((o) => o.id), `Lot ${lot.name} supprimé — commande remise sans lot`);
  return NextResponse.json({ ok: true });
}
