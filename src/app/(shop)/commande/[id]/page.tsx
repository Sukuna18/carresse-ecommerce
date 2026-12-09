import type { Metadata } from "next";
import OrderTrackingContent from "@/common/components/shop/OrderTrackingContent";

// Suivi de commande (liens signés personnels) : jamais indexé.
export const metadata: Metadata = { title: "Suivi de commande", robots: { index: false, follow: false } };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[]; paiement?: string | string[]; paypal?: string | string[] }>;
}) {
  const { id } = await params;
  const { t, paiement, paypal } = await searchParams;
  // Lien de suivi signé (?t=…) : débloque les coordonnées et l'envoi du reçu Wave.
  return (
    <OrderTrackingContent
      orderId={id}
      token={typeof t === "string" ? t : null}
      paymentReturn={typeof paiement === "string" ? paiement : null}
      paypalCancelled={paypal === "annule"}
    />
  );
}
