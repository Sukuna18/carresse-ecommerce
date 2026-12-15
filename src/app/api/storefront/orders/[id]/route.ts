import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { verifyOrderToken } from "@/lib/invoice-link";

/**
 * Détail d'une commande côté boutique.
 *
 *  - Par sa référence (`/commande/CMD-…`) : état, articles et montants.
 *  - Coordonnées du client (adresse, téléphone, e-mail) et envoi du reçu Wave :
 *    seulement avec le lien signé (?t=…) ou pour le client connecté propriétaire.
 *  - Par id numérique : seulement pour le client connecté propriétaire.
 * Sinon 404 (on ne révèle pas l'existence).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const key = decodeURIComponent((await params).id).trim();
  const include = {
    items: true,
    // Étapes d'import : pas de note interne ni de transitaire côté client.
    lot: { select: { status: true, mode: true, departedAt: true, eta: true, arrivedAt: true, trackingNumber: true } },
  } as const;
  const notFound = () => NextResponse.json({ message: "Commande introuvable" }, { status: 404 });
  const customer = await getCustomer(req);

  const order = /^\d+$/.test(key)
    ? customer
      ? await prisma.order.findFirst({ where: { id: Number(key), customerId: customer.customerId }, include })
      : null
    : key.length >= 8 && key.length <= 64
      ? await prisma.order.findUnique({ where: { reference: key }, include })
      : null;
  if (!order) return notFound();

  const full =
    verifyOrderToken(order.id, req.nextUrl.searchParams.get("t")) ||
    (customer != null && order.customerId === customer.customerId);

  // L'URL du reçu (même chiffré) et les champs internes (relances, archivage, identifiants de
  // paiement, compte client) ne sortent jamais côté boutique.
  const { paymentProofUrl, ...all } = order;
  const rest = { ...all };
  for (const key of ["paymentRef", "paymentReminderAt", "paymentReminderCount", "archivedAt", "source", "customerId"] as const) delete rest[key];
  // Sans le lien signé (référence seule, ex. vue sur une capture d'écran) : rien qui identifie le
  // client ni sa transaction, seulement l'état, les articles et les montants.
  const view = full
    ? rest
    : {
        ...rest,
        nom: rest.nom ? `${rest.nom[0]}.` : "",
        email: "",
        telephone: "",
        adresse: "",
        quartier: null,
        zone: null,
        notes: null,
        cityLatitude: null,
        cityLongitude: null,
        paymentProofRef: null,
        alertMessage: null,
        gpPhone: null,
        gpName: null,
        gpAgreedPrice: null,
      };
  return NextResponse.json({ order: { ...view, hasPaymentProof: !!paymentProofUrl, access: full ? "full" : "limited" } });
}
