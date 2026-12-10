"use client";

/**
 * Visionneuse PDF de l'app installée (comme le navigateur intégré de nadirbeauty) : dans l'app
 * ajoutée à l'écran d'accueil, un PDF ouvert « normalement » prend tout l'écran sans aucun
 * moyen de revenir. Ici le PDF s'affiche par-dessus la page, avec « Fermer » et « Partager »
 * (le partage iOS propose Imprimer, Enregistrer dans Fichiers, WhatsApp…).
 * Hors app installée, le PDF s'ouvre simplement dans un nouvel onglet (openPdf).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Share, X } from "lucide-react";

type PdfFile = { url: string; filename: string; title: string };

export function isStandaloneApp() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * `open(url, filename, title)` : visionneuse dans l'app installée, nouvel onglet sinon.
 * `viewer` : à placer dans la page.
 */
export function usePdfViewer() {
  const [file, setFile] = useState<PdfFile | null>(null);
  const open = useCallback((url: string, filename: string, title: string) => {
    if (!isStandaloneApp()) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    setFile({ url, filename, title });
  }, []);
  const close = useCallback(() => setFile(null), []);
  const viewer = file ? <PdfViewer key={file.url} file={file} onClose={close} /> : null;
  return { open, viewer };
}

function PdfViewer({ file, onClose }: { file: PdfFile; onClose: () => void }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Page figée derrière la visionneuse ; Échap ferme.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      try {
        const response = await fetch(file.url, { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null;
          throw new Error(body?.message || "PDF indisponible");
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (cancelled) return;
        setPdf(new File([bytes], file.filename, { type: "application/pdf" }));

        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        // pdf.js garde les données : une copie, le File ci-dessus reste intact.
        const task = pdfjs.getDocument({ data: bytes.slice() });
        destroy = () => void task.destroy();
        const doc = await task.promise;
        const container = pagesRef.current;
        if (cancelled || !container) return;
        const width = Math.min(container.clientWidth, 900);
        const ratio = Math.min(window.devicePixelRatio || 1, 3);
        for (let n = 1; n <= doc.numPages; n += 1) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${width}px`;
          canvas.className = "mx-auto block bg-white shadow-[0_2px_12px_rgba(0,0,0,0.25)]";
          canvas.setAttribute("aria-label", `Page ${n}`);
          container.appendChild(canvas);
          await page.render({ canvas, viewport }).promise;
          if (n === 1) setLoading(false);
        }
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "PDF indisponible");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [file]);

  const canShare = typeof navigator !== "undefined" && !!pdf && !!navigator.canShare?.({ files: [pdf] });
  const share = () => {
    if (pdf && canShare) void navigator.share({ files: [pdf], title: file.title }).catch(() => undefined);
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-[#3A3634]" role="dialog" aria-modal="true" aria-label={file.title}>
      <div className="flex shrink-0 items-center gap-2 bg-[#1C1917] px-2 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] text-white">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-[0.95rem] font-semibold">{file.title}</p>
        {canShare ? (
          <button
            type="button"
            onClick={share}
            aria-label="Partager ou imprimer"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:bg-white/20"
          >
            <Share className="h-5 w-5" />
          </button>
        ) : (
          <span className="h-11 w-11" aria-hidden />
        )}
      </div>

      <div className="relative flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div ref={pagesRef} className="flex flex-col gap-4" />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-white/80">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
        )}
        {error && (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center text-white">
            <p className="text-[0.95rem]">{error}</p>
            <button type="button" onClick={onClose} className="rounded-full bg-white px-5 py-2.5 text-[0.85rem] font-bold text-[#1C1917]">
              Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
