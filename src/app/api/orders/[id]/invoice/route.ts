import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { invoiceFilename, invoicePdfFor, loadInvoiceOrder } from "@/lib/invoice-email";

/** Facture PDF d'une commande payée (admin) — s'ouvre dans le navigateur. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const order = await loadInvoiceOrder(Number((await params).id));
  if (!order) return NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (order.paymentStatus !== "paid") {
    return NextResponse.json({ message: "La facture est disponible une fois la commande payée" }, { status: 400 });
  }
  const pdf = await invoicePdfFor(order);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoiceFilename(order)}"`,
      "Cache-Control": "no-store",
    },
  });
}
