import type { Metadata } from "next";
import NotFoundView from "@/common/components/shop/NotFoundView";

export const metadata: Metadata = { title: "Page introuvable", robots: { index: false, follow: true } };

/** Produit ou catégorie introuvable (notFound()) : 404 dans le layout de la boutique. */
export default function ShopNotFound() {
  return <NotFoundView />;
}
