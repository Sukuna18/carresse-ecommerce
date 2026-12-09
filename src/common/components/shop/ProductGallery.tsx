"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Carrousel des photos d'un produit : glisser au doigt (mobile), flèches
 * (ordinateur), compteur « 3 / 9 » et bande de vignettes défilante avec toutes
 * les photos. Contrôlé par le parent (`index`) pour qu'un choix de couleur
 * puisse afficher la photo de cette couleur.
 */
export default function ProductGallery({
  images,
  alt,
  index,
  onIndexChange,
  badge,
}: {
  images: string[];
  alt: string;
  index: number;
  onIndexChange: (index: number) => void;
  badge?: string | null;
}) {
  const track = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const count = images.length;
  const current = Math.min(Math.max(index, 0), Math.max(count - 1, 0));

  // Le parent change de photo (flèche, vignette, couleur) : on fait défiler jusqu'à elle.
  useEffect(() => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    if (Math.round(el.scrollLeft / el.clientWidth) !== current) {
      el.scrollTo({ left: current * el.clientWidth, behavior: "smooth" });
    }
    // La vignette active reste visible dans la bande (sans faire défiler la page).
    const strip = thumbs.current;
    const thumb = strip?.children[current] as HTMLElement | undefined;
    if (strip && thumb) {
      const target = thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2;
      strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
    }
  }, [current]);

  // Glissé au doigt : la photo affichée devient la photo active.
  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const visible = Math.round(el.scrollLeft / el.clientWidth);
    if (visible !== current) onIndexChange(visible);
  };

  const go = (delta: number) => onIndexChange((current + delta + count) % count);

  if (count === 0) return <div className="aspect-square rounded-lg bg-shop-bg lg:aspect-[4/5]" />;

  return (
    <div>
      <div className="group relative overflow-hidden rounded-lg bg-shop-bg">
        <div
          ref={track}
          onScroll={onScroll}
          className="no-scrollbar flex aspect-square snap-x snap-mandatory overflow-x-auto overscroll-x-contain lg:aspect-[4/5]"
          aria-roledescription="carrousel"
          aria-label={`Photos de ${alt}`}
        >
          {images.map((src, i) => (
            <div key={src + i} className="relative h-full w-full shrink-0 snap-center" aria-label={`Photo ${i + 1} sur ${count}`}>
              <Image
                src={src}
                alt={i === 0 ? alt : ""}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority={i === 0}
              />
            </div>
          ))}
        </div>

        {badge ? (
          <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-shop-ink px-3 py-1.5 text-[0.55rem] font-semibold uppercase tracking-[0.1em] text-white">
            {badge}
          </span>
        ) : null}

        {count > 1 ? (
          <>
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[0.72rem] font-semibold tabular-nums text-white">
              {current + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Photo précédente"
              className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-shop-ink shadow-md transition hover:bg-white group-hover:flex md:flex md:opacity-0 md:group-hover:opacity-100"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Photo suivante"
              className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-shop-ink shadow-md transition hover:bg-white group-hover:flex md:flex md:opacity-0 md:group-hover:opacity-100"
            >
              <ChevronRight size={20} />
            </button>
            {/* Points (mobile) */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 md:hidden">
              {images.map((src, i) => (
                <span key={src + i} className={`h-1.5 rounded-full transition-all ${i === current ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Marge de 3 px : le cadre de la miniature choisie (ring 2 px + écart 1 px) dépasse, la bande défilante le couperait. */}
      {count > 1 ? (
        <div ref={thumbs} className="no-scrollbar mt-2 flex gap-2 overflow-x-auto p-[3px] pb-1">
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => onIndexChange(i)}
              aria-label={`Afficher la photo ${i + 1}`}
              aria-current={i === current}
              className={`relative aspect-square w-16 shrink-0 overflow-hidden rounded-md bg-shop-bg transition sm:w-20 ${
                i === current ? "ring-2 ring-shop-ink ring-offset-1" : "opacity-60 hover:opacity-100"
              }`}
            >
              <Image src={src} alt="" fill className="object-cover" sizes="80px" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
