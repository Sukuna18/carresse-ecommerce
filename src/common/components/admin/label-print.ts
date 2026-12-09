"use client";
import { useEffect, useState } from "react";

/**
 * Impression des étiquettes dans l'app installée sur iPhone (comme nadirbeauty) : l'app
 * ajoutée à l'écran d'accueil ne peut pas ouvrir la fenêtre d'impression. Le PDF des
 * étiquettes est préparé à l'avance, puis envoyé au partage iOS, qui propose « Imprimer ».
 * Partout ailleurs, la fenêtre d'impression habituelle (print-labels.ts).
 */
export function printsThroughShare(
  env: { standalone: boolean; userAgent: string; platform?: string; maxTouchPoints?: number } | null = browserEnv(),
) {
  if (!env) return false;
  const ios = /iPhone|iPad|iPod/.test(env.userAgent) || (env.platform === "MacIntel" && (env.maxTouchPoints ?? 0) > 1);
  return env.standalone && ios;
}

function browserEnv() {
  if (typeof window === "undefined") return null;
  return {
    standalone:
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  };
}

/**
 * PDF des étiquettes de ces commandes, chargé à l'avance (app iPhone seulement) : iOS n'ouvre
 * le partage que directement depuis un appui, le fichier doit donc être prêt avant.
 * `null` tant qu'il n'est pas prêt (ou hors app iPhone).
 */
export function useLabelPdf(orderIds: number[] | null) {
  const key = (orderIds ?? []).join(",");
  const [state, setState] = useState<{ key: string; file: File | null }>({ key: "", file: null });
  useEffect(() => {
    if (!key || !printsThroughShare()) return;
    let cancelled = false;
    fetch(`/api/orders/labels?ids=${encodeURIComponent(key)}`, { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const blob = await response.blob();
        const name = key.includes(",") ? "etiquettes.pdf" : "etiquette.pdf";
        if (!cancelled) setState({ key, file: new File([blob], name, { type: "application/pdf" }) });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key]);
  return state.key === key ? state.file : null;
}

/**
 * Imprime les étiquettes : fenêtre d'impression habituelle, ou dans l'app iPhone le partage
 * iOS avec le PDF de `useLabelPdf` (« Imprimer »). À appeler directement depuis l'appui.
 */
export function startLabelPrint(pdf: File | null, printHere: () => void, onNotReady: () => void) {
  if (!printsThroughShare()) {
    printHere();
    return;
  }
  if (!pdf) {
    onNotReady();
    return;
  }
  if (navigator.canShare?.({ files: [pdf] })) {
    void navigator.share({ files: [pdf] }).catch(() => undefined);
    return;
  }
  printHere();
}

export const LABEL_NOT_READY = "Étiquette en préparation, réessayez dans un instant";
