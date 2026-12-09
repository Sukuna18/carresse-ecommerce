import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
    // Carte : photo nette en haut, nom en dessous (aucun texte posé sur l'image).
    <Link
      href={`/collections/${c.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl bg-shop-surface ring-1 ring-shop-line transition-shadow hover:shadow-lg"
    >
      <div className="relative aspect-square overflow-hidden bg-shop-nude/40">
        <Image
          src={c.image}
          alt=""
          fill
          className="object-cover transition-transform duration-500 group-hover:scale-[1.05]"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
        />
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <div className="min-w-0">
          <p className="truncate font-display text-[1.05rem] font-semibold leading-tight text-shop-ink">{c.name}</p>
          {typeof c.productCount === "number" && (
            <p className="mt-0.5 text-[0.72rem] font-medium text-shop-muted">
              {c.productCount} produit{c.productCount > 1 ? "s" : ""}
            </p>
          )}
        </div>
        <ArrowRight size={16} className="shrink-0 text-shop-gold transition-transform group-hover:translate-x-0.5" />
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {items.map((c) => (
          <CategoryTile key={c.id} c={c} />
        ))}
      </div>
    </section>
  );
}
