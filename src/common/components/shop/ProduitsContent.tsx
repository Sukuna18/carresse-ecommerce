"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
// Variante de useRouter qui affiche la barre de chargement pendant router.push/replace.
import { useRouter } from "nextjs-toploader/app";
import { SlidersHorizontal, X } from "lucide-react";
import { useFetch } from "@/hooks/useApi";
import { Skeleton } from "@/common/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/common/components/ui/sheet";
import { type Product, discountOf } from "./ProductCard";
import { ProductGridList } from "./ProductsGrid";

interface NavCollection {
  id: number;
  slug: string;
  name: string;
  productCount: number;
}

const SORTS = [
  { id: "new", label: "Nouveautés" },
  { id: "price-asc", label: "Prix croissant" },
  { id: "price-desc", label: "Prix décroissant" },
  { id: "discount", label: "Meilleures promos" },
] as const;

const PAGE_SIZE = 24;

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function ProduitsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = params.get("q") ?? "";
  const collection = params.get("collection");
  const promo = params.get("promo") === "1";
  const sort = params.get("sort") ?? "new";
  const min = params.get("min") ? Number(params.get("min")) : null;
  const max = params.get("max") ? Number(params.get("max")) : null;

  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { data, isLoading } = useFetch<Product>("storefront-products", "/storefront/products");
  const { data: colData } = useFetch<NavCollection>("storefront-collections", "/storefront/collections");
  const collections = (colData?.results ?? []).filter((c) => c.productCount > 0);
  const products = useMemo(() => data?.results ?? [], [data]);

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setVisible(PAGE_SIZE);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const filtered = useMemo(() => {
    const term = normalize(q.trim());
    const list = products.filter((p) => {
      if (term && !normalize(`${p.name} ${p.subtitle} ${p.category ?? ""}`).includes(term)) return false;
      if (collection && !p.collections?.includes(collection)) return false;
      if (promo && discountOf(p) === 0) return false;
      const price = Number(p.price);
      if (min !== null && price < min) return false;
      if (max !== null && price > max) return false;
      return true;
    });
    const sorted = [...list];
    if (sort === "price-asc") sorted.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === "price-desc") sorted.sort((a, b) => Number(b.price) - Number(a.price));
    else if (sort === "discount") sorted.sort((a, b) => discountOf(b) - discountOf(a));
    else sorted.sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return sorted;
  }, [products, q, collection, promo, min, max, sort]);

  const activeCollection = collections.find((c) => c.slug === collection);
  const title = q ? `Résultats pour « ${q} »` : activeCollection?.name ?? (promo ? "Promos" : "Tous les produits");
  const hasFilters = !!(q || collection || promo || min !== null || max !== null);

  const filters = (
    <div className="space-y-7">
      <div>
        <p className="mb-3 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-shop-muted">Catégories</p>
        <ul className="space-y-0.5">
          <li>
            <button
              onClick={() => setParam({ collection: null })}
              className={"flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm " + (!collection ? "bg-shop-ink font-semibold text-white" : "text-shop-ink-soft hover:bg-shop-bg")}
            >
              Toutes <span className="text-xs opacity-70">{products.length}</span>
            </button>
          </li>
          {collections.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setParam({ collection: c.slug })}
                className={"flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm " + (collection === c.slug ? "bg-shop-ink font-semibold text-white" : "text-shop-ink-soft hover:bg-shop-bg")}
              >
                <span className="truncate">{c.name}</span>
                <span className="text-xs opacity-70">{c.productCount}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setParam({ min: String(f.get("min") ?? ""), max: String(f.get("max") ?? "") });
          setFiltersOpen(false);
        }}
      >
        <p className="mb-3 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-shop-muted">Prix (FCFA)</p>
        <div className="flex items-center gap-2">
          <input name="min" type="number" min={0} inputMode="numeric" defaultValue={min ?? ""} key={`min-${min}`} placeholder="Min" aria-label="Prix minimum" className="h-10 w-full min-w-0 rounded-lg bg-shop-bg px-3 text-sm outline-none ring-1 ring-shop-line focus:ring-2 focus:ring-shop-ink" />
          <span className="text-shop-muted">–</span>
          <input name="max" type="number" min={0} inputMode="numeric" defaultValue={max ?? ""} key={`max-${max}`} placeholder="Max" aria-label="Prix maximum" className="h-10 w-full min-w-0 rounded-lg bg-shop-bg px-3 text-sm outline-none ring-1 ring-shop-line focus:ring-2 focus:ring-shop-ink" />
        </div>
        <button type="submit" className="mt-3 h-10 w-full rounded-lg bg-shop-ink text-sm font-bold text-white hover:bg-shop-accent">
          Appliquer
        </button>
      </form>

      <label className="flex cursor-pointer items-center justify-between rounded-lg bg-shop-accent-soft px-3 py-3 text-sm font-semibold text-shop-accent">
        Uniquement les promos
        <input type="checkbox" checked={promo} onChange={(e) => setParam({ promo: e.target.checked ? "1" : null })} className="h-4 w-4 accent-[var(--shop-accent)]" />
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <nav className="mb-3 text-xs text-shop-muted" aria-label="Fil d'Ariane">
        <Link href="/" className="hover:text-shop-ink">Accueil</Link>
        <span className="mx-1.5">/</span>
        <span className="text-shop-ink">{activeCollection?.name ?? "Produits"}</span>
      </nav>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-shop-ink sm:text-3xl">{title}</h1>
          {!isLoading && (
            <p className="mt-1 text-sm text-shop-muted">{filtered.length} article{filtered.length > 1 ? "s" : ""}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFiltersOpen(true)}
            className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold ring-1 ring-shop-line lg:hidden"
          >
            <SlidersHorizontal size={16} /> Filtres
          </button>
          <select
            value={sort}
            onChange={(e) => setParam({ sort: e.target.value === "new" ? null : e.target.value })}
            aria-label="Trier par"
            className="h-10 rounded-full bg-white px-4 text-sm font-semibold text-shop-ink outline-none ring-1 ring-shop-line"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      {hasFilters && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {q && <Chip label={`« ${q} »`} onClear={() => setParam({ q: null })} />}
          {activeCollection && <Chip label={activeCollection.name} onClear={() => setParam({ collection: null })} />}
          {promo && <Chip label="Promos" onClear={() => setParam({ promo: null })} />}
          {(min !== null || max !== null) && (
            <Chip label={`${min ?? 0} – ${max ?? "∞"} FCFA`} onClear={() => setParam({ min: null, max: null })} />
          )}
          <button onClick={() => router.replace(pathname, { scroll: false })} className="text-xs font-semibold text-shop-muted underline hover:text-shop-ink">
            Tout effacer
          </button>
        </div>
      )}

      <div className="flex gap-8">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-36 rounded-xl bg-white p-4 ring-1 ring-shop-line">{filters}</div>
        </aside>

        <div className="min-w-0 flex-1">
          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl bg-white px-6 py-16 text-center ring-1 ring-shop-line">
              <p className="font-display text-lg font-bold text-shop-ink">Aucun produit trouvé</p>
              <p className="mt-1 text-sm text-shop-muted">Essayez un autre mot-clé ou retirez des filtres.</p>
              <button onClick={() => router.replace(pathname)} className="mt-5 rounded-full bg-shop-ink px-5 py-2.5 text-sm font-bold text-white">
                Voir tous les produits
              </button>
            </div>
          ) : (
            <>
              <ProductGridList products={filtered.slice(0, visible)} className="xl:grid-cols-4" />
              {visible < filtered.length && (
                <div className="mt-8 flex flex-col items-center gap-2">
                  <p className="text-xs text-shop-muted">{visible} sur {filtered.length} articles</p>
                  <button
                    onClick={() => setVisible((v) => v + PAGE_SIZE)}
                    className="rounded-full border-2 border-shop-ink px-8 py-3 text-sm font-bold text-shop-ink hover:bg-shop-ink hover:text-white"
                  >
                    Charger plus
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl p-5">
          <SheetTitle className="mb-4 font-display text-lg font-bold">Filtres</SheetTitle>
          {filters}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-shop-ink py-1 pl-3 pr-1 text-xs font-semibold text-white">
      {label}
      <button onClick={onClear} aria-label={`Retirer ${label}`} className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/20">
        <X size={12} />
      </button>
    </span>
  );
}
