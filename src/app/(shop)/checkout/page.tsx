import type { Metadata } from "next";
import CheckoutContent from "@/common/components/shop/CheckoutContent";

export const metadata: Metadata = { title: "Paiement", robots: { index: false, follow: false } };

export default function CheckoutPage() {
  return <CheckoutContent />;
}
