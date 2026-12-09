"use client";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ProductCard, { type Product } from "./ProductCard";
import SectionHeader from "./SectionHeader";

export default function ProductRail({
  title,
  subtitle,
  href,
  products,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  products: Product[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  if (!products.length) return null;

  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="relative">
        <SectionHeader title={title} subtitle={subtitle} href={href} />
        <div ref={ref} className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:gap-4 sm:px-0 sm:scroll-px-0">
          {products.map((p) => (
            <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] md:w-[23.5%] lg:w-[18.8%]">
              <ProductCard p={p} />
            </div>
          ))}
        </div>
        {products.length > 5 && (
          <>
            <button onClick={() => scroll(-1)} aria-label="Précédent" className="absolute -left-4 top-1/2 hidden h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg ring-1 ring-shop-line hover:bg-shop-bg lg:flex">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => scroll(1)} aria-label="Suivant" className="absolute -right-4 top-1/2 hidden h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg ring-1 ring-shop-line hover:bg-shop-bg lg:flex">
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
