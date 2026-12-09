"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";

export interface Spotlight {
  id: number;
  badge: string | null;
  title: string;
  copy: string;
  image: string;
  primaryCtaLabel: string | null;
  primaryCtaHref: string | null;
}

const SLIDE_DURATION = 6000;

/** Bannière promotionnelle (mise en avant) — format bandeau large. */
export default function SpotlightCarousel({ spotlights }: { spotlights: Spotlight[] }) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (spotlights.length <= 1) return;
    const t = setInterval(() => setCurrent((c) => (c + 1) % spotlights.length), SLIDE_DURATION);
    return () => clearInterval(t);
  }, [spotlights.length]);

  if (!spotlights.length) return null;
  const s = spotlights[current % spotlights.length];

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="relative grid overflow-hidden rounded-2xl bg-shop-ink md:grid-cols-2">
        <div key={s.id} className="relative z-10 flex flex-col justify-center p-7 sm:p-10" style={{ animation: "fade-up 0.5s ease-out" }}>
          {s.badge && (
            <span className="mb-4 w-fit rounded-full bg-shop-accent px-3 py-1 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-white">
              {s.badge}
            </span>
          )}
          <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{s.title}</h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70 sm:text-base">{s.copy}</p>
          {s.primaryCtaLabel && (
            <Link
              href={s.primaryCtaHref ?? "/produits"}
              className="mt-6 w-fit rounded-full bg-white px-6 py-3 text-sm font-bold text-shop-ink transition-colors hover:bg-shop-deal"
            >
              {s.primaryCtaLabel}
            </Link>
          )}
          {spotlights.length > 1 && (
            <div className="mt-8 flex gap-1.5">
              {spotlights.map((x, i) => (
                <button
                  key={x.id}
                  onClick={() => setCurrent(i)}
                  aria-label={`Mise en avant ${i + 1}`}
                  className={"h-1.5 rounded-full transition-all " + (i === current ? "w-7 bg-white" : "w-1.5 bg-white/40")}
                />
              ))}
            </div>
          )}
        </div>
        <div className="relative h-56 md:h-auto md:min-h-[340px]">
          {spotlights.map((x, i) => (
            <Image
              key={x.id}
              src={x.image}
              alt=""
              fill
              className="object-cover transition-opacity duration-700"
              style={{ opacity: i === current ? 1 : 0 }}
              sizes="(max-width: 768px) 100vw, 640px"
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-shop-ink/60 to-transparent md:bg-gradient-to-r md:from-shop-ink md:via-shop-ink/20" />
        </div>
      </div>
    </section>
  );
}
