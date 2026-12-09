import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { loadClientRows } from "@/lib/admin-clients";

/** Base clients (comptes + acheteurs sans compte + prospects), fusionnée par téléphone / e-mail. */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const rows = await loadClientRows();
  return NextResponse.json({
    results: rows,
    total_elements: rows.length,
    total_pages: 1,
    page_number: 1,
    page_size: rows.length,
    has_next: false,
  });
}
