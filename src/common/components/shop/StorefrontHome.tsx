"use client";
import { useFetch } from "@/hooks/useApi";
import { Skeleton } from "@/common/components/ui/skeleton";
import HeroCarousel, { type HeroSlide } from "./HeroCarousel";
import CategoryGrid, { type Collection } from "./CategoryGrid";
import ProductsGrid, { type Product } from "./ProductsGrid";
import ProductRail from "./ProductRail";
import DealsSection from "./DealsSection";
import SpotlightCarousel, { type Spotlight } from "./SpotlightCarousel";

interface StorefrontHomeData {
  heroSlides: HeroSlide[];
  collections: Collection[];
  newArrivals: Product[];
  deals: Product[];
  products: Product[];
  totalProducts: number;
  spotlights: Spotlight[];
}

function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      {/* Bannière */}
      <Skeleton className="min-h-[460px] w-full rounded-[22px] [aspect-ratio:4/5] lg:min-h-[520px] lg:[aspect-ratio:16/9]" />
      <Skeleton className="h-7 w-48 rounded-lg" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function StorefrontHome() {
  const { data, isLoading } = useFetch<StorefrontHomeData>("storefront-home", "/storefront/home");
  const payload = data?.results[0];

  if (isLoading || !payload) return <HomeSkeleton />;

  return (
    // La bannière ouvre la page, puis tous les produits ; les nouveautés ferment la page.
    <main className="space-y-12 pt-6 sm:space-y-16 sm:pt-8">
      <HeroCarousel slides={payload.heroSlides} />
      <ProductsGrid products={payload.products} total={payload.totalProducts} />
      <DealsSection products={payload.deals} />
      <CategoryGrid collections={payload.collections} />
      <SpotlightCarousel spotlights={payload.spotlights} />
      <ProductRail title="Nouveautés" subtitle="Les derniers arrivages" href="/produits?sort=new" products={payload.newArrivals} />
    </main>
  );
}
