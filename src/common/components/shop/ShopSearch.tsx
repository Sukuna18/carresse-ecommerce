"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
// Variante de useRouter qui affiche la barre de chargement pendant router.push/replace.
import { useRouter } from "nextjs-toploader/app";
import { Search } from "lucide-react";

type Props = { className?: string; onSubmitted?: () => void };

/** Le `key` remonte le champ quand le `?q=` de l'URL change (pas de setState dans un effet). */
export default function ShopSearch(props: Props) {
  const initial = useSearchParams().get("q") ?? "";
  return <SearchForm key={initial} initial={initial} {...props} />;
}

function SearchForm({ initial, className = "", onSubmitted }: Props & { initial: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        router.push(term ? `/produits?q=${encodeURIComponent(term)}` : "/produits");
        onSubmitted?.();
      }}
      className={"flex h-11 items-center overflow-hidden rounded-full bg-shop-bg ring-1 ring-shop-line transition focus-within:bg-white focus-within:ring-2 focus-within:ring-shop-ink " + className}
    >
      <Search size={18} className="ml-4 shrink-0 text-shop-muted" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher un produit, une marque, une catégorie…"
        aria-label="Rechercher"
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-shop-ink outline-none placeholder:text-shop-muted"
      />
      <button
        type="submit"
        className="mr-1 h-9 shrink-0 rounded-full bg-shop-ink px-4 text-[0.75rem] font-bold text-white transition-colors hover:bg-shop-accent"
      >
        Rechercher
      </button>
    </form>
  );
}
