import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { lotInclude, withTrackPaths } from "@/lib/lots-server";

/** GET : tous les lots (les plus récents d'abord) avec leurs commandes. */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const lots = await prisma.importLot.findMany({ include: lotInclude, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ results: lots.map(withTrackPaths), total_elements: lots.length, total_pages: 1, page_number: 1, page_size: lots.length, has_next: false });
}

const createSchema = z.object({
  name: z.string().trim().max(80).optional(),
  mode: z.enum(["express", "fret"]),
  carrier: z.string().trim().max(80).nullish(),
  trackingNumber: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(2000).nullish(),
});

/** POST : nouveau lot (nommé « Fret #3 » par défaut). */
export async function POST(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Informations du lot invalides" }, { status: 400 });
  const { mode, carrier, trackingNumber, notes } = parsed.data;
  const count = await prisma.importLot.count({ where: { mode } });
  const name = parsed.data.name || `${mode === "fret" ? "Fret" : "Express"} #${count + 1}`;
  const lot = await prisma.importLot.create({
    data: { name, mode, carrier: carrier || null, trackingNumber: trackingNumber || null, notes: notes || null },
    include: lotInclude,
  });
  return NextResponse.json(withTrackPaths(lot), { status: 201 });
}
