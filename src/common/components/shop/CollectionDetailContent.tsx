"use client";
import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import myAxios from "@/lib/axios/myAxios";
import { Skeleton } from "@/common/components/ui/skeleton";
import { type Product, discountOf } from "./ProductCard";
import { ProductGridList } from "./ProductsGrid";

interface CollectionInfo {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  image: string;
}

const SORTS = [
  { id: "new", label: "Nouveautés" },
  { id: "price-asc", label: "Prix croissant" },
  { id: "price-desc", label: "Prix décroissant" },
  { id: "discount", label: "Meilleures promos" },
];

export default function CollectionDetailContent({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["storefront-collection", slug],
    queryFn: async () =>
      (await myAxios.get<{ collection: CollectionInfo; results: Product[] }>(`/storefront/collections/${slug}`)).data,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  const [sort, setSort] = useState("new");

  const info = data?.collection ?? null;
  const products = useMemo(() => {
    const list = [...(data?.results ?? [])];
    if (sort === "price-asc") list.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === "price-desc") list.sort((a, b) => Number(b.price) - Number(a.price));
    else if (sort === "discount") list.sort((a, b) => discountOf(b) - discountOf(a));
    return list;
  }, [data, sort]);

  if (isError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-24 text-center">
        <p className="font-display text-lg font-bold text-shop-ink">Cette catégorie est introuvable.</p>
        <Link href="/collections" className="mt-4 inline-block text-sm font-semibold text-shop-accent hover:underline">
          ← Retour aux catégories
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="relative mb-8 h-[180px] overflow-hidden rounded-2xl bg-shop-nude sm:h-[240px]">
        {info?.image && <Image src={info.image} alt="" fill priority className="object-cover" sizes="(max-width: 1280px) 100vw, 1280px" />}
        <div className="absolute inset-0 bg-gradient-to-r from-shop-bg/95 via-shop-bg/60 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end p-6 sm:justify-center sm:p-10">
          <nav className="mb-2 text-xs text-shop-muted">
            <Link href="/" className="hover:text-shop-ink">Accueil</Link>
            <span className="mx-1.5">/</span>
            <Link href="/collections" className="hover:text-shop-ink">Catégories</Link>
          </nav>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-shop-ink sm:text-4xl">{info?.name ?? "…"}</h1>
          {info?.description && <p className="mt-2 max-w-lg text-sm text-shop-ink-soft">{info.description}</p>}
        </div>
      </div>

      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="text-sm text-shop-muted">
          {isLoading ? "Chargement…" : `${products.length} article${products.length > 1 ? "s" : ""}`}
        </p>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Trier par"
          className="h-10 rounded-full bg-white px-4 text-sm font-semibold text-shop-ink outline-none ring-1 ring-shop-line"
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <p className="py-16 text-center text-sm text-shop-muted">Aucun produit dans cette catégorie pour le moment.</p>
      ) : (
        <ProductGridList products={products} />
      )}
    </div>
  );
}
