import Link from "next/link";
import { Flame } from "lucide-react";
import ProductCard, { type Product, discountOf } from "./ProductCard";

export default function DealsSection({ products }: { products: Product[] }) {
  if (!products.length) return null;
  const best = Math.max(...products.map(discountOf));

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-2xl bg-shop-accent-soft px-5 py-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[0.72rem] font-extrabold uppercase tracking-[0.16em] text-shop-accent">
              <Flame size={15} /> Bons plans
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-shop-ink sm:text-3xl">
              Promos du moment{best > 0 ? ` — jusqu'à -${best}%` : ""}
            </h2>
          </div>
          <Link href="/produits?promo=1" className="rounded-full bg-shop-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-shop-accent-dark">
            Toutes les promos
          </Link>
        </div>
        <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-5">
          {products.slice(0, 5).map((p) => (
            <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-auto">
              <ProductCard p={p} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
