"use client";
import Link from "next/link";
import { useFetch } from "@/hooks/useApi";
import { Skeleton } from "@/common/components/ui/skeleton";
import { CategoryTile, type Collection } from "./CategoryGrid";

export default function CollectionsContent() {
  const { data, isLoading } = useFetch<Collection>("storefront-collections", "/storefront/collections");
  const collections = data?.results ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <nav className="mb-3 text-xs text-shop-muted">
        <Link href="/" className="hover:text-shop-ink">Accueil</Link>
        <span className="mx-1.5">/</span>
        <span className="text-shop-ink">Catégories</span>
      </nav>
      <h1 className="mb-6 font-display text-2xl font-extrabold tracking-tight text-shop-ink sm:text-3xl">Toutes les catégories</h1>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      ) : collections.length === 0 ? (
        <p className="py-16 text-center text-sm text-shop-muted">Aucune catégorie pour le moment.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {collections.map((c) => (
            <CategoryTile key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}
