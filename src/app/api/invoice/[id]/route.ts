import { NextRequest, NextResponse } from "next/server";
import { invoiceFilename, invoicePdfFor, loadInvoiceOrder } from "@/lib/invoice-email";
import { verifyInvoiceToken } from "@/lib/invoice-link";

/** Facture PDF publique, accessible seulement via le lien signé envoyé au client. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!verifyInvoiceToken(id, req.nextUrl.searchParams.get("t"))) {
    return NextResponse.json({ message: "Lien invalide ou expiré" }, { status: 404 });
  }
  const order = await loadInvoiceOrder(id);
  if (!order || order.paymentStatus !== "paid") {
    return NextResponse.json({ message: "Facture indisponible" }, { status: 404 });
  }
  const pdf = await invoicePdfFor(order);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoiceFilename(order)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
