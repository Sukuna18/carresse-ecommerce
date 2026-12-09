import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { cleanTags } from "@/lib/customers";

/** PATCH { key, tags?, note?, name? } : étiquettes et note interne d'une fiche client (créée si besoin). */
export async function PATCH(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { key?: unknown; tags?: unknown; note?: unknown; name?: unknown };
  const key = typeof body.key === "string" ? body.key.trim() : "";
  if (!/^(tel:\d{7,9}|mail:\S+@\S+)$/.test(key) || key.length > 220) {
    return NextResponse.json({ message: "Client inconnu" }, { status: 400 });
  }
  const data = {
    ...(body.tags !== undefined ? { tags: cleanTags(body.tags) } : {}),
    ...(typeof body.note === "string" ? { note: body.note.slice(0, 2000) } : {}),
  };
  const contact = key.startsWith("tel:") ? { phone: key.slice(4) } : { email: key.slice(5) };
  const profile = await prisma.customerProfile.upsert({
    where: { key },
    create: { key, name: typeof body.name === "string" ? body.name.slice(0, 120) : "", ...contact, ...data },
    update: data,
  });
  return NextResponse.json(profile);
}
