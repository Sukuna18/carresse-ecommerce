import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { notifyAdmins } from "@/lib/admin-alerts";

/** POST : alerte de test sur les téléphones des admins. */
export async function POST(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  await notifyAdmins({ title: "🔔 Alerte de test", body: "Les alertes de commande fonctionnent sur ce téléphone.", url: "/admin/commandes", tag: "test" });
  return NextResponse.json({ ok: true });
}
