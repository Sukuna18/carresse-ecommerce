"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Chaque nouvelle page s'ouvre en haut. Next.js ne défile que « juste assez » pour
 * montrer la nouvelle page sous l'en-tête fixe : on arrivait souvent au milieu ou
 * en bas. Le bouton Retour garde la position précédente (restauration du navigateur).
 */
export default function ScrollToTop() {
  const pathname = usePathname();
  const fromHistory = useRef(false);
  const first = useRef(true);

  useEffect(() => {
    const onPop = () => {
      fromHistory.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (fromHistory.current) {
      fromHistory.current = false;
      return;
    }
    // Lien vers une ancre (#section) : on laisse le navigateur y aller.
    if (window.location.hash) return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
