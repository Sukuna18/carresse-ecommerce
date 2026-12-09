"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/config/brand";

export interface HeroSlide {
  id: number;
  badge: string | null;
  eyebrow: string | null;
  title: string;
  copy: string;
  image: string;
  imagePosition?: string | null;
  /** Vidéo (lue en boucle, sans son) ; `image` sert alors de couverture. */
  video?: string;
  primaryCtaLabel: string | null;
  primaryCtaHref: string | null;
  secondaryCtaLabel: string | null;
  secondaryCtaHref: string | null;
}

const FALLBACK_SLIDES: HeroSlide[] = [
  {
    id: 0,
    badge: "Maison de beauté",
    eyebrow: BRAND.name,
    title: `${BRAND.tagline}.`,
    copy: "Des soins capillaires tout en douceur, pour sublimer vos cheveux. Commandez en quelques clics, suivez votre colis.",
    image: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=2000",
    primaryCtaLabel: "Voir les produits",
    primaryCtaHref: "/produits",
    secondaryCtaLabel: "Nouveautés",
    secondaryCtaHref: "/produits?sort=new",
  },
];

const SLIDE_DURATION = 5000;
/** Glissement minimal (px) pour changer de bannière. */
const SWIPE = 40;

/**
 * Bannière du haut de l'accueil, sur le modèle de nadirbeauty : portrait 4:5 sur téléphone
 * (16:9 sur ordinateur), presque bord à bord, défilement au doigt, points centrés en bas,
 * bouton principal blanc et secondaire en contour. Une vidéo sans texte s'affiche pleine.
 */
export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const items = slides.length > 0 ? slides : FALLBACK_SLIDES;
  const [current, setCurrent] = useState(0);
  const dragStart = useRef<number | null>(null);
  const count = items.length;

  // Défilement automatique ; repart de zéro après chaque changement (doigt, point).
  useEffect(() => {
    if (count <= 1) return;
    const tick = setInterval(() => setCurrent((c) => (c + 1) % count), SLIDE_DURATION);
    return () => clearInterval(tick);
  }, [count, current]);

  function dragEnd(x: number) {
    if (dragStart.current === null) return;
    const delta = dragStart.current - x;
    dragStart.current = null;
    if (Math.abs(delta) < SWIPE || count < 2) return;
    setCurrent((c) => (delta > 0 ? (c + 1) % count : (c - 1 + count) % count));
  }

  return (
    <section className="mx-auto w-full max-w-7xl px-2 sm:px-4 lg:px-8">
      <div
        className="relative min-h-[460px] select-none overflow-hidden rounded-[22px] bg-shop-ink [aspect-ratio:4/5] lg:min-h-[520px] lg:[aspect-ratio:16/9]"
        onTouchStart={(e) => (dragStart.current = e.touches[0].clientX)}
        onTouchEnd={(e) => dragEnd(e.changedTouches[0].clientX)}
        onMouseDown={(e) => (dragStart.current = e.clientX)}
        onMouseUp={(e) => dragEnd(e.clientX)}
        onMouseLeave={() => (dragStart.current = null)}
      >
        {items.map((s, i) => {
          // Vidéo sans aucun texte : affichée pleine, sans voile ni bouton.
          const bare = !s.title && !s.copy && !s.primaryCtaLabel && !s.secondaryCtaLabel && !s.badge && !s.eyebrow;
          return (
            <article
              key={s.id}
              className={"absolute inset-0 transition-opacity duration-700 " + (i === current ? "z-[1] opacity-100" : "z-0 opacity-0")}
              aria-hidden={i !== current}
            >
              {s.video ? (
                // Lecture automatique en muet (seule façon permise sur téléphone), couverture le temps du chargement.
                <video
                  src={s.video}
                  poster={s.image || undefined}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-label={s.title || undefined}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ objectPosition: s.imagePosition ?? "center" }}
                />
              ) : (
                <Image
                  src={s.image}
                  alt={s.title}
                  fill
                  priority={i === 0}
                  draggable={false}
                  className="object-cover"
                  style={{ objectPosition: s.imagePosition ?? "center" }}
                  sizes="(max-width: 1280px) 100vw, 1280px"
                />
              )}

              {!bare && (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent lg:bg-gradient-to-r lg:from-black/80 lg:via-black/45 lg:to-transparent" />
                  <div className="absolute bottom-12 left-5 right-5 z-[2] lg:bottom-auto lg:left-10 lg:top-1/2 lg:w-[48%] lg:-translate-y-1/2">
                    {/* Étiquette et petit titre seulement s'ils sont renseignés (pas de pastille vide). */}
                    {s.badge ? (
                      <span className="mb-3 inline-flex rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-white">
                        {s.badge}
                      </span>
                    ) : null}
                    {s.eyebrow ? (
                      <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-white/65">{s.eyebrow}</p>
                    ) : null}
                    {s.title ? (
                      <h1 className="mt-2 font-display text-[1.9rem] font-extrabold leading-[1.12] tracking-tight text-white lg:text-[2.8rem]">
                        {s.title}
                      </h1>
                    ) : null}
                    {s.copy ? (
                      <p className="mt-2 max-w-[36ch] text-[0.85rem] leading-relaxed text-white/80 lg:text-[0.95rem]">{s.copy}</p>
                    ) : null}
                    {(s.primaryCtaLabel && s.primaryCtaHref) || (s.secondaryCtaLabel && s.secondaryCtaHref) ? (
                      <div className="mt-4 flex flex-wrap gap-2.5">
                        {s.primaryCtaLabel && s.primaryCtaHref ? (
                          <Link
                            href={s.primaryCtaHref}
                            className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-[0.82rem] font-bold text-shop-ink shadow-[0_10px_22px_rgba(0,0,0,0.14)] transition hover:bg-shop-bg"
                          >
                            {s.primaryCtaLabel}
                          </Link>
                        ) : null}
                        {s.secondaryCtaLabel && s.secondaryCtaHref ? (
                          <Link
                            href={s.secondaryCtaHref}
                            className="inline-flex h-10 items-center justify-center rounded-full border border-white/60 px-5 text-[0.82rem] font-bold text-white transition hover:bg-white/10"
                          >
                            {s.secondaryCtaLabel}
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </article>
          );
        })}

        {count > 1 && (
          <div className="absolute bottom-4 left-1/2 z-[2] flex -translate-x-1/2 gap-1.5">
            {items.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={`Bannière ${i + 1}`}
                aria-current={i === current}
                className={"h-2 rounded-full border border-white/40 transition-all " + (i === current ? "w-5 bg-white" : "w-2 bg-white/35")}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
