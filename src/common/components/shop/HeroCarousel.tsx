"use client";
import { BRAND } from "@/config/brand";
import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
    id: 0, badge: "Maison de beauté", eyebrow: BRAND.name,
    title: `${BRAND.tagline}.`,
    copy: "Des soins capillaires tout en douceur, pour sublimer vos cheveux. Commandez en quelques clics, suivez votre colis.",
    image: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=2000",
    primaryCtaLabel: "Voir les produits", primaryCtaHref: "/produits",
    secondaryCtaLabel: "Nouveautés", secondaryCtaHref: "/produits?sort=new",
  },
];

const SLIDE_DURATION = 7000;

export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const items = slides.length > 0 ? slides : FALLBACK_SLIDES;
  const [current, setCurrent] = useState(0);

  const next = useCallback(() => setCurrent((c) => (c + 1) % items.length), [items.length]);
  const prev = useCallback(() => setCurrent((c) => (c - 1 + items.length) % items.length), [items.length]);

  useEffect(() => {
    if (items.length <= 1) return;
    const tick = setInterval(next, SLIDE_DURATION);
    return () => clearInterval(tick);
  }, [items.length, next, current]);

  const slide = items[current];
  // Vidéo sans aucun texte : affichée pleine, sans voile ni bouton.
  const bare = !slide.title && !slide.copy && !slide.primaryCtaLabel && !slide.badge && !slide.eyebrow;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* Mobile : photo (ou vidéo) nette en haut, texte en dessous. À partir de sm : texte sur la photo. */}
      <div className="relative w-full overflow-hidden rounded-2xl bg-shop-surface ring-1 ring-shop-line sm:h-[420px] sm:ring-0 lg:h-[480px]">
        <div className={"relative sm:absolute sm:inset-0 sm:h-auto " + (bare ? "h-[340px]" : "h-[230px]")}>
        {items.map((s, i) => (
          <div
            key={s.id}
            className="absolute inset-0 transition-opacity duration-700 ease-in-out"
            style={{ opacity: i === current ? 1 : 0 }}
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
                className="h-full w-full object-cover"
                style={{ objectPosition: s.imagePosition ?? "center" }}
              />
            ) : (
              <Image src={s.image} alt="" fill priority={i === 0} className="object-cover" style={{ objectPosition: s.imagePosition ?? "center" }} sizes="(max-width: 1280px) 100vw, 1280px" />
            )}
          </div>
        ))}
        </div>

        {!bare && <div className="absolute inset-0 hidden bg-gradient-to-r from-shop-bg/95 via-shop-bg/55 to-transparent sm:block" />}

        {!bare && (
        <div className="relative sm:absolute sm:inset-0 sm:flex sm:items-center">
          <div key={slide.id} className="w-full max-w-2xl p-5 sm:p-12" style={{ animation: "fade-up 0.6s ease-out" }}>
            {(slide.badge || slide.eyebrow) && (
              <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-shop-accent-soft sm:mb-4 sm:bg-white/70 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-shop-ink backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-shop-deal" />
                {slide.badge ?? slide.eyebrow}
              </span>
            )}
            {slide.title ? (
              <h1 className="font-display text-[1.7rem] font-extrabold leading-[1.05] tracking-tight text-shop-ink sm:text-[2.8rem] lg:text-[3.4rem]">
                {slide.title}
              </h1>
            ) : null}
            {slide.copy ? <p className="mt-3 max-w-lg text-sm leading-relaxed text-shop-ink-soft sm:mt-4 sm:text-base">{slide.copy}</p> : null}
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-6">
              <Link
                href={slide.primaryCtaHref ?? "/produits"}
                className="rounded-full bg-shop-accent px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-shop-accent-dark"
              >
                {slide.primaryCtaLabel ?? "Voir les produits"}
              </Link>
              {slide.secondaryCtaLabel && (
                <Link
                  href={slide.secondaryCtaHref ?? "/produits?sort=new"}
                  className="rounded-full bg-white px-6 py-3 text-sm font-bold text-shop-ink ring-1 ring-shop-line transition-colors hover:bg-shop-bg"
                >
                  {slide.secondaryCtaLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
        )}

        {items.length > 1 && (
          <>
            <div className="absolute bottom-6 right-6 hidden gap-2 sm:flex">
              <button onClick={prev} aria-label="Précédent" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-shop-ink transition hover:bg-white">
                <ChevronLeft size={18} />
              </button>
              <button onClick={next} aria-label="Suivant" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-shop-ink transition hover:bg-white">
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="absolute right-6 top-6 flex gap-1.5 sm:left-12 sm:right-auto sm:top-auto sm:bottom-6">
              {items.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setCurrent(i)}
                  className={"h-1.5 rounded-full transition-all " + (i === current ? "w-7 bg-shop-ink" : "w-1.5 bg-shop-ink/30")}
                  aria-label={`Slide ${i + 1}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
