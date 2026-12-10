import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { notifyAdmins } from "@/lib/admin-alerts";

/** POST : alerte de test sur les téléphones des admins. */
export async function POST(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const report = await notifyAdmins({ title: "🔔 Alerte de test", body: "Les alertes de commande fonctionnent sur ce téléphone.", url: "/admin/commandes", tag: "test" });
  // Résultat réel de l'envoi (Apple / Google), pas seulement « demandé ».
  return NextResponse.json({ ok: Boolean(report && report.delivered > 0), ...(report ?? { phones: 0, delivered: 0, failed: 0, reasons: [] }) });
}
