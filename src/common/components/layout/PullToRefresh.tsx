"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "nextjs-toploader/app";
import { isStandaloneApp } from "@/lib/pwa";

const THRESHOLD = 72; // tirage (px) nécessaire pour recharger
const MAX_PULL = 110;

/** Vrai si le doigt est posé dans une zone qui défile d'elle-même (liste, panneau…). */
function insideScrolledArea(target: EventTarget | null) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

/**
 * Tirer vers le bas en haut de page pour recharger (repris de nadirbeauty) — seulement dans
 * l'app installée, où iOS n'en propose pas (les navigateurs ont déjà le leur).
 * Ignoré quand une fenêtre ou un menu bloque le défilement.
 * Dans l'admin, seules les données affichées sont rechargées (pas la page) : une saisie en
 * cours (fiche produit…) n'est jamais perdue.
 */
export default function PullToRefresh() {
  const [enabled, setEnabled] = useState(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const startX = useRef(0);
  /** Décidé aux premiers mouvements : tirage vertical (le nôtre) ou autre geste (celui de la page). */
  const engaged = useRef<boolean | null>(null);
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const router = useRouter();
  const isAdmin = pathname.startsWith("/admin");
  // Recharger le paiement ferait perdre la saisie : pas de tirage là.
  const allowed = enabled && !pathname.startsWith("/checkout") && pathname !== "/auth/login";
  const pullRef = useRef(0);

  useEffect(() => {
    // Connu seulement dans le navigateur, lu une fois après le montage (pas de boucle).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(isStandaloneApp());
  }, []);

  useEffect(() => {
    if (!allowed) return;

    const locked = () =>
      document.body.style.overflow === "hidden" ||
      document.documentElement.style.overflow === "hidden" ||
      Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || window.scrollY > 0 || locked() || insideScrolledArea(event.target)) {
        startY.current = null;
        return;
      }
      startY.current = event.touches[0].clientY;
      startX.current = event.touches[0].clientX;
      engaged.current = null;
    };

    const onMove = (event: TouchEvent) => {
      if (startY.current === null) return;
      const delta = event.touches[0].clientY - startY.current;
      const sideways = Math.abs(event.touches[0].clientX - startX.current);
      if (engaged.current === null) {
        // Attend une direction nette : un glissement plutôt horizontal (carrousels) est laissé tranquille.
        if (Math.abs(delta) < 10 && sideways < 10) return;
        engaged.current = delta > 10 && delta > sideways * 1.5;
        if (!engaged.current) {
          startY.current = null;
          return;
        }
      }
      if (delta <= 0 || window.scrollY > 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      // Résistance : plus on tire, moins ça avance.
      const eased = Math.min(MAX_PULL, delta * 0.5);
      pullRef.current = eased;
      setPull(eased);
      if (event.cancelable) event.preventDefault();
    };

    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      if (pullRef.current >= THRESHOLD) {
        setRefreshing(true);
        setPull(THRESHOLD);
        if (isAdmin) {
          const started = Date.now();
          router.refresh();
          void queryClient
            .refetchQueries({ type: "active" })
            .catch(() => undefined)
            .then(() => new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 600 - (Date.now() - started)))))
            .then(() => {
              setRefreshing(false);
              setPull(0);
            });
        } else {
          window.setTimeout(() => window.location.reload(), 250);
        }
      } else {
        setPull(0);
      }
      pullRef.current = 0;
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [allowed, isAdmin, queryClient, router]);

  if (!allowed || (pull === 0 && !refreshing)) return null;

  const progress = Math.min(1, pull / THRESHOLD);
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center"
      style={{ top: `calc(env(safe-area-inset-top, 0px) + ${pull - 44}px)`, transition: pull === 0 ? "top 0.2s" : undefined }}
    >
      <div
        className="grid h-10 w-10 place-items-center rounded-full bg-white shadow-[0_8px_20px_rgba(17,17,17,0.18)]"
        style={{ opacity: 0.4 + progress * 0.6 }}
      >
        <span
          className={refreshing ? "animate-spin" : undefined}
          style={{
            display: "block",
            width: 20,
            height: 20,
            borderRadius: "50%",
            border: "2.5px solid rgba(17,17,17,0.15)",
            borderTopColor: "var(--shop-accent, #E8432E)",
            transform: refreshing ? undefined : `rotate(${progress * 300}deg)`,
          }}
        />
      </div>
    </div>
  );
}
