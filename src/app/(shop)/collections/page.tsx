import type { Metadata } from "next";
import CollectionsContent from "@/common/components/shop/CollectionsContent";

export const metadata: Metadata = {
  title: "Toutes les catégories",
  description: "Parcourez toutes les catégories de la boutique.",
  alternates: { canonical: "/collections" },
};

export default function CollectionsPage() {
  return <CollectionsContent />;
}