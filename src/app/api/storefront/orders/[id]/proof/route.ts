import { PAYMENT_LABELS, isManualMethod, manualPaymentInfo, type ManualMethod, MANUAL_METHODS } from "@/lib/payments";
import { getShopSettings } from "@/lib/shop-settings";
import { FOREIGN_CURRENCY_METHODS, methodAllowedFor, switchPaymentMethod } from "@/lib/payment-switch";
import { stripe } from "@/lib/stripe";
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
 * Comme nadirbeauty : `method` (wave | orange_money) permet de payer avec un autre moyen une
 * commande pas encore payée (passée par carte, PayPal ou l'autre mobile money) : elle passe sur
 * ce moyen, les frais PayPal sont retirés, et un paiement par carte commencé est annulé.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const reference = decodeURIComponent((await params).id).trim();
  const notFound = NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  if (reference.length < 8 || reference.length > 64 || /^\d+$/.test(reference)) return notFound;

  try {
    const order = await prisma.order.findUnique({
      where: { reference },
      select: { id: true, reference: true, number: true, total: true, prenom: true, customerId: true, status: true, paiement: true, paymentStatus: true, paymentFee: true, paymentRef: true, currency: true, xofRate: true },
    });
    if (!order) return notFound;
    const customer = await getCustomer(req);
    const allowed =
      verifyOrderToken(order.id, req.nextUrl.searchParams.get("t")) || (customer != null && order.customerId === customer.customerId);
    if (!allowed) return notFound;
    if (order.status === "CANCELLED") return NextResponse.json({ message: "Cette commande a été annulée." }, { status: 409 });
    if (order.paymentStatus === "paid") return NextResponse.json({ message: "Cette commande est déjà payée." }, { status: 409 });
    // Wave et Orange Money encaissent en FCFA : pas pour une commande en euros ou en dirhams.
    if (!methodAllowedFor(order, "wave")) return NextResponse.json({ message: FOREIGN_CURRENCY_METHODS }, { status: 409 });

    const form = await req.formData().catch(() => null);
    const settings = await getShopSettings();
    // Moyen utilisé pour payer : celui choisi sur le suivi, sinon celui de la commande. Une commande
    // passée en PayPal ou carte (PayPal ouvert puis annulé…) payée avec un reçu : c'est du mobile
    // money — le premier proposé par la boutique (Wave d'abord), comme nadirbeauty.
    const rawMethod = form?.get("method");
    const method: ManualMethod | null = isManualMethod(rawMethod)
      ? rawMethod
      : isManualMethod(order.paiement)
        ? order.paiement
        : (MANUAL_METHODS.find((m) => manualPaymentInfo(settings, m, 0) != null) ?? null);
    if (!method) return NextResponse.json({ message: "Choisissez Wave ou Orange Money pour envoyer un reçu." }, { status: 400 });
    if (method !== order.paiement && !manualPaymentInfo(settings, method, 0)) {
      return NextResponse.json({ message: "Ce moyen de paiement n'est pas disponible. Choisissez-en un autre." }, { status: 400 });
    }
    const label = PAYMENT_LABELS[method];
    const file = form?.get("file");
    const rawRef = form?.get("ref");
    const ref = typeof rawRef === "string" ? rawRef.trim().slice(0, 80) : "";
    if (!(file instanceof File)) return NextResponse.json({ message: `Ajoutez la capture du reçu ${label}.` }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ message: "Image trop lourde (8 Mo maximum)." }, { status: 413 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectProofImage(bytes);
    if (!type) return NextResponse.json({ message: "Envoyez une capture au format JPG, PNG ou WebP." }, { status: 400 });

    // Passée par carte : le paiement par carte commencé est annulé (pas de double paiement).
    // S'il est déjà passé ou en cours de validation, on ne change pas de moyen.
    if (order.paiement === "card" && order.paymentRef?.startsWith("pi_") && stripe) {
      const intent = await stripe.paymentIntents.retrieve(order.paymentRef).catch(() => null);
      if (intent && (intent.status === "succeeded" || intent.status === "processing")) {
        return NextResponse.json({ message: "Votre paiement par carte est déjà en cours de validation." }, { status: 409 });
      }
      if (intent && intent.status !== "canceled") await stripe.paymentIntents.cancel(intent.id).catch(() => null);
    }
    // Change le moyen (et retire les frais PayPal) avant d'enregistrer le reçu.
    const switched = await switchPaymentMethod(order, method, settings);
    if (!switched) return NextResponse.json({ message: "Cette commande ne peut plus recevoir de preuve." }, { status: 409 });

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
