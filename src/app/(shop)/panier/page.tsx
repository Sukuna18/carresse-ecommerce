import type { Metadata } from "next";
import PanierContent from "@/common/components/shop/PanierContent";

export const metadata: Metadata = { title: "Mon panier", robots: { index: false, follow: false } };

export default function PanierPage() {
  return <PanierContent />;
}
