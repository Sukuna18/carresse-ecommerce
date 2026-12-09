import Link from "next/link";
import { ArrowRight, MessageCircle, PackageSearch, Search } from "lucide-react";
import { SHOP_WHATSAPP, shopWhatsappUrl } from "@/lib/shop-info";

/** Page 404 : ce qu'on cherchait n'existe pas (ou plus). */
export default function NotFoundView({
  title = "Cette page s'est perdue en route",
  text = "Le lien est peut-être erroné, ou ce produit n'est plus disponible. Pas d'inquiétude : tout le reste de la boutique vous attend.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="relative">
        <span className="font-display text-[7rem] font-extrabold leading-none tracking-tighter text-shop-ink/[0.07] sm:text-[9rem]" aria-hidden>
          404
        </span>
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-20 w-20 place-items-center rounded-3xl bg-shop-accent text-white shadow-[0_18px_40px_-14px_color-mix(in_srgb,var(--shop-accent)_70%,transparent)] sm:h-24 sm:w-24">
            <PackageSearch size={40} strokeWidth={1.8} />
          </span>
        </span>
      </div>

      <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-shop-accent">Erreur 404</p>
      <h1 className="mt-2 font-display text-[1.7rem] font-extrabold leading-tight tracking-tight text-shop-ink sm:text-[2.2rem]">{title}</h1>
      <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-shop-muted">{text}</p>

      {/* Recherche : envoie sur le catalogue (?q=) sans JavaScript */}
      <form action="/produits" method="get" role="search" className="mt-7 flex w-full max-w-md items-center gap-2 rounded-full bg-white p-1.5 ring-1 ring-shop-line focus-within:ring-2 focus-within:ring-shop-ink">
        <Search size={18} className="ml-3 shrink-0 text-shop-muted" />
        <input
          name="q"
          type="search"
          placeholder="Rechercher un produit…"
          aria-label="Rechercher un produit"
          className="min-w-0 flex-1 bg-transparent py-2 text-[0.95rem] text-shop-ink outline-none placeholder:text-shop-muted"
        />
        <button type="submit" className="shrink-0 rounded-full bg-shop-ink px-4 py-2 text-sm font-bold text-white hover:bg-black">
          Rechercher
        </button>
      </form>

      <div className="mt-5 flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
        <Link
          href="/"
          className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-shop-accent px-5 text-sm font-extrabold text-white transition hover:bg-shop-accent-dark"
        >
          Retour à l&apos;accueil
        </Link>
        <Link
          href="/produits"
          className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full border border-shop-ink px-5 text-sm font-extrabold text-shop-ink transition hover:bg-shop-ink hover:text-white"
        >
          Voir les produits <ArrowRight size={16} />
        </Link>
      </div>

      <a
        href={shopWhatsappUrl("Bonjour, je ne trouve pas ce que je cherche sur le site.")}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-shop-ink-soft hover:text-shop-ink"
      >
        <MessageCircle size={16} /> Besoin d&apos;aide ? WhatsApp {SHOP_WHATSAPP}
      </a>
    </main>
  );
}
