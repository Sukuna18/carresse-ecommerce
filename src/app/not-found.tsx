import type { Metadata } from "next";
import ShopHeader from "@/common/components/shop/ShopHeader";
import ShopFooter from "@/common/components/shop/ShopFooter";
import NotFoundView from "@/common/components/shop/NotFoundView";

export const metadata: Metadata = { title: "Page introuvable", robots: { index: false, follow: true } };

/** Adresse inconnue : page 404 dans l'habillage de la boutique. */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-shop-bg font-sans text-shop-ink">
      <ShopHeader />
      <NotFoundView />
      <ShopFooter />
    </div>
  );
}
