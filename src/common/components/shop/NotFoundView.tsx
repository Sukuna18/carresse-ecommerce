import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageCircle, Search, Sparkles } from "lucide-react";
import { BRAND } from "@/config/brand";
import { prisma } from "@/lib/prisma";
import { SHOP_WHATSAPP, shopWhatsappUrl } from "@/lib/shop-info";

/** Collections mises en avant, pour repartir de quelque part (rien si la base ne répond pas). */
async function suggestions() {
  try {
    return await prisma.collection.findMany({
      where: { featured: true },
      orderBy: { sortOrder: "asc" },
      take: 4,
      select: { slug: true, name: true, image: true },
    });
  } catch {
    return [];
  }
}

/** Emblème du logo teinté (masque CSS), à la place du « 0 » de 404. */
function Emblem({ className }: { className: string }) {
  if (!BRAND.logo) return <span className={className}>0</span>;
  const src = BRAND.logo.emblem;
  return (
    <span
      aria-hidden
      className={"inline-block aspect-[378/423] bg-shop-gold " + className}
      style={{ WebkitMask: `url(${src}) center/contain no-repeat`, mask: `url(${src}) center/contain no-repeat` }}
    />
  );
}

/** Page 404 : ce qu'on cherchait n'existe pas (ou plus). */
export default async function NotFoundView({
  title = "Cette page s'est perdue en route",
  text = "Le lien est peut-être erroné, ou ce produit n'est plus disponible. Laissez-vous guider : le reste de la boutique vous attend.",
}: {
  title?: string;
  text?: string;
}) {
  const collections = await suggestions();

  return (
    <main className="relative isolate overflow-hidden">
      {/* Halos doux aux couleurs de la marque */}
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-shop-accent-soft blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-20 top-40 -z-10 h-72 w-72 rounded-full bg-shop-nude/70 blur-3xl" />

      <section className="mx-auto flex max-w-2xl flex-col items-center px-5 pb-10 pt-14 text-center sm:pt-20">
        {/* 4 · emblème · 4 */}
        <p aria-label="Erreur 404" className="flex items-center gap-2 font-display text-[6.5rem] font-semibold leading-none text-shop-ink/90 sm:gap-3 sm:text-[9rem]">
          <span>4</span>
          <Emblem className="relative top-2 h-[5rem] sm:top-3 sm:h-[7rem]" />
          <span>4</span>
        </p>

        <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-shop-accent ring-1 ring-shop-line">
          <Sparkles size={13} /> Page introuvable
        </p>
        <h1 className="mt-4 font-display text-[1.9rem] font-semibold leading-tight text-shop-ink sm:text-[2.5rem]">{title}</h1>
        <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-shop-ink-soft">{text}</p>

        {/* Recherche : envoie sur le catalogue (?q=), sans JavaScript */}
        <form
          action="/produits"
          method="get"
          role="search"
          className="mt-8 flex w-full max-w-md items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_14px_34px_-22px_rgba(69,52,56,0.5)] ring-1 ring-shop-line focus-within:ring-2 focus-within:ring-shop-accent"
        >
          <Search size={18} className="ml-3 shrink-0 text-shop-muted" />
          <input
            name="q"
            type="search"
            placeholder="Un parfum, une marque…"
            aria-label="Rechercher un produit"
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-shop-ink outline-none placeholder:text-shop-muted"
          />
          <button type="submit" className="shrink-0 rounded-full bg-shop-ink px-4 py-2 text-sm font-bold text-white transition hover:bg-black">
            Rechercher
          </button>
        </form>

        <div className="mt-4 flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
          <Link
            href="/"
            className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-shop-accent px-5 text-sm font-extrabold text-white transition hover:bg-shop-accent-dark"
          >
            Retour à l&apos;accueil
          </Link>
          <Link
            href="/produits"
            className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-5 text-sm font-extrabold text-shop-ink ring-1 ring-shop-line transition hover:ring-shop-ink"
          >
            Voir les produits <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {collections.length > 0 ? (
        <section className="mx-auto max-w-4xl px-5 pb-6">
          <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.16em] text-shop-muted">Nos incontournables</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {collections.map((c) => (
              <Link
                key={c.slug}
                href={`/collections/${c.slug}`}
                className="group overflow-hidden rounded-2xl bg-white ring-1 ring-shop-line transition hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-20px_rgba(69,52,56,0.55)]"
              >
                <div className="relative aspect-square bg-shop-nude/40">
                  {c.image ? (
                    <Image src={c.image} alt="" fill sizes="(max-width: 640px) 50vw, 220px" className="object-cover transition duration-500 group-hover:scale-105" />
                  ) : null}
                </div>
                <p className="flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-bold text-shop-ink">
                  <span className="truncate">{c.name}</span>
                  <ArrowRight size={15} className="shrink-0 text-shop-gold transition group-hover:translate-x-0.5" />
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {SHOP_WHATSAPP ? (
        <p className="pb-16 pt-4 text-center">
          <a
            href={shopWhatsappUrl("Bonjour, je ne trouve pas ce que je cherche sur le site.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-shop-ink-soft underline-offset-4 hover:text-shop-ink hover:underline"
          >
            <MessageCircle size={16} /> Besoin d&apos;aide ? Écrivez-nous sur WhatsApp
          </a>
        </p>
      ) : (
        <div className="pb-16" />
      )}
    </main>
  );
}
