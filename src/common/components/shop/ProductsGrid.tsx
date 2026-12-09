import Link from "next/link";
import ProductCard, { type Product } from "./ProductCard";
import SectionHeader from "./SectionHeader";

export type { Product };

export function ProductGridList({
  products,
  className = "md:grid-cols-4 lg:grid-cols-5",
}: {
  products: Product[];
  className?: string;
}) {
  return (
    <div className={"grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 " + className}>
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

export default function ProductsGrid({ products, total }: { products: Product[]; total?: number }) {
  if (!products.length) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <SectionHeader title="Tous nos produits" subtitle={total ? `${total} article${total > 1 ? "s" : ""} disponibles` : undefined} href="/produits" />
      <ProductGridList products={products} />
      {total !== undefined && total > products.length && (
        <div className="mt-8 flex justify-center">
          <Link href="/produits" className="rounded-full border-2 border-shop-ink px-8 py-3 text-sm font-bold text-shop-ink transition-colors hover:bg-shop-ink hover:text-white">
            Voir les {total} produits
          </Link>
        </div>
      )}
    </section>
  );
}
