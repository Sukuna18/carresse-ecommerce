import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { sendInvoiceEmail } from "@/lib/invoice-email";

/** POST : envoie (ou renvoie) la facture PDF au client par e-mail. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  if (!emailConfigured()) {
    return NextResponse.json({ message: "Envoi d'e-mails pas encore configuré", fallback: true }, { status: 503 });
  }
  const result = await sendInvoiceEmail(Number((await params).id));
  if (!result.ok) return NextResponse.json({ message: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** GET : indique à l'admin si l'envoi automatique d'e-mails est disponible. */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  return NextResponse.json({ configured: emailConfigured() });
}
