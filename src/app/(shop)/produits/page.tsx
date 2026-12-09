import { BRAND } from "@/config/brand";
import { Suspense } from "react";
import type { Metadata } from "next";
import ProduitsContent from "@/common/components/shop/ProduitsContent";

export const metadata: Metadata = {
  title: "Tous les produits",
  alternates: { canonical: "/produits" },
  description: `Parcourez tout le catalogue ${BRAND.name} : nouveautés, promos et catégories.`,
};

export default function ProduitsPage() {
  return (
    <Suspense>
      <ProduitsContent />
    </Suspense>
  );
}
