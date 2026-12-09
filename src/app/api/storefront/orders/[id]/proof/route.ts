import { PAYMENT_LABELS, isManualMethod } from "@/lib/payments";
import { after, NextRequest, NextResponse } from "next/server";
import { alertPaymentProof } from "@/lib/admin-alerts";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { storeFile } from "@/lib/storage";
import { detectProofImage, encryptProof } from "@/lib/proof-crypto";
import { verifyOrderToken } from "@/lib/invoice-link";
import { getCustomer } from "@/lib/customer-auth";

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * POST /api/storefront/orders/[reference]/proof
 * (multipart : file = capture du reçu, ref = référence de la transaction, optionnelle)
 * Le client déclare son paiement mobile money (Wave, Orange Money) avec la preuve.
 * La commande passe « à vérifier » côté admin, qui contrôle dans l'app puis la marque payée.
 * Accès : lien signé (?t=…) ou client connecté propriétaire de la commande.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (reference.length < 8 || reference.length > 64 || /^\d+$/.test(reference)) return notFound;

  try {
    const order = await prisma.order.findUnique({
      where: { reference },
      select: { id: true, reference: true, total: true, prenom: true, customerId: true, status: true, paiement: true, paymentStatus: true },
    });
    if (!order) return notFound;
    const customer = await getCustomer(req);
    const allowed =
      verifyOrderToken(order.id, req.nextUrl.searchParams.get("t")) || (customer != null && order.customerId === customer.customerId);
    if (!allowed) return notFound;
    if (!isManualMethod(order.paiement)) return NextResponse.json({ message: "Cette commande ne se paie pas par mobile money." }, { status: 409 });
    const label = PAYMENT_LABELS[order.paiement];
    if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
    if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const rawRef = form?.get("ref");
    const ref = typeof rawRef === "string" ? rawRef.trim().slice(0, 80) : "";
    if (!(file instanceof File)) return NextResponse.json({ message: `Ajoutez la capture du reçu ${label}.` }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ message: "Image trop lourde (8 Mo maximum)." }, { status: 413 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectProofImage(bytes);
    if (!type) return NextResponse.json({ message: "Envoyez une capture au format JPG, PNG ou WebP." }, { status: 400 });

    const proofRef = await storeFile(`proofs/${randomBytes(18).toString("hex")}.bin`, encryptProof(bytes, type), "application/octet-stream", "private");

    const updated = await prisma.order.updateMany({
      where: { id: order.id, status: { not: "CANCELLED" }, paymentStatus: { not: "paid" } },
      data: { paymentProofUrl: proofRef, paymentProofRef: ref || null, paymentDeclaredAt: new Date() },
    });
    if (updated.count !== 1) return NextResponse.json({ message: "Cette commande ne peut plus recevoir de preuve." }, { status: 409 });

    await prisma.auditLog.create({
      data: {
        action: "PAYMENT",
        entite: "Order",
        entiteId: order.id,
        details: `Preuve de paiement ${label} envoyée par le client${ref ? ` (réf. ${ref})` : ""} — à vérifier`,
      },
    });
    // 🧾 Alerte à la boutique : un paiement attend d'être vérifié.
    after(() => alertPaymentProof(order));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[storefront/orders/proof]", err);
    return NextResponse.json({ message: "Envoi de la preuve impossible. Réessayez." }, { status: 500 });
  }
}
