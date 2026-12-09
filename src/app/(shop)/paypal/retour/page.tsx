import type { Metadata } from "next";
import { Suspense } from "react";
import PayPalReturn from "@/common/components/shop/PayPalReturn";

export const metadata: Metadata = { title: "Paiement PayPal", robots: { index: false, follow: false } };

/** Retour de PayPal : le serveur encaisse le paiement validé, puis le client voit sa commande payée. */
export default function PayPalReturnPage() {
  return (
    <Suspense>
      <PayPalReturn />
    </Suspense>
  );
}
