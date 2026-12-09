import Image from "next/image";
import Link from "next/link";
import SectionHeader from "./SectionHeader";

export interface Collection {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  image: string;
  productCount?: number;
}

export function CategoryTile({ c }: { c: Collection }) {
  return (
    <Link
      href={`/collections/${c.slug}`}
      className="group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-xl bg-shop-ink sm:aspect-square"
    >
      <Image
        src={c.image}
        alt=""
        fill
        className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-shop-bg/90 via-shop-bg/0 via-45% to-transparent" />
      <div className="relative p-3 sm:p-4">
        <p className="font-display text-[0.95rem] font-bold leading-tight text-shop-ink">{c.name}</p>
        {typeof c.productCount === "number" && (
          <p className="mt-0.5 text-[0.72rem] font-medium text-shop-muted">
            {c.productCount} produit{c.productCount > 1 ? "s" : ""}
          </p>
        )}
      </div>
    </Link>
  );
}

export default function CategoryGrid({ collections }: { collections: Collection[] }) {
  const items = collections.filter((c) => (c.productCount ?? 1) > 0).slice(0, 12);
  if (!items.length) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <SectionHeader title="Explorez nos catégories" subtitle="Trouvez vite ce qu'il vous faut" href="/collections" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
        {items.map((c) => (
          <CategoryTile key={c.id} c={c} />
        ))}
      </div>
    </section>
  );
}
