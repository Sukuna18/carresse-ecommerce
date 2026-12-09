"use client";
import { useEffect, useState } from "react";

/**
 * Barre « Ajouter · prix » fixée en bas de l'écran (mobile), comme sur
 * nadirbeauty : elle n'apparaît que lorsque le bouton principal n'est plus visible.
 */
export default function StickyBuyBar({
  targetId,
  quantity,
  onQuantity,
  total,
  onAdd,
}: {
  /** id de la rangée « quantité + Ajouter au panier » principale. */
  targetId: string;
  quantity: number;
  onQuantity: (q: number) => void;
  /** Montant affiché (prix × quantité), déjà formaté. */
  total: string;
  onAdd: () => void;
}) {
  const [shown, setShown] = useState(false);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    // Visible seulement quand la rangée principale est passée au-dessus de l'écran.
    const observer = new IntersectionObserver(([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (!shown) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-shop-line bg-white/95 px-4 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-sm lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-2.5">
        <div className="inline-flex shrink-0 items-center overflow-hidden rounded-full border border-shop-line bg-white">
          <button type="button" aria-label="Diminuer" onClick={() => onQuantity(Math.max(1, quantity - 1))} className="grid h-10 w-9 place-items-center text-shop-ink disabled:opacity-30" disabled={quantity <= 1}>
            −
          </button>
          <span className="w-7 text-center text-[0.92rem] font-bold tabular-nums">{quantity}</span>
          <button type="button" aria-label="Augmenter" onClick={() => onQuantity(quantity + 1)} className="grid h-10 w-9 place-items-center text-shop-ink">
            +
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            onAdd();
            setAdded(true);
            window.setTimeout(() => setAdded(false), 1600);
          }}
          className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-shop-ink px-4 text-[0.84rem] font-extrabold text-white transition active:scale-[0.98]"
        >
          {added ? (
            "Ajouté ✓"
          ) : (
            <>
              <span>Ajouter</span>
              <span className="opacity-70">·</span>
              <span className="whitespace-nowrap tabular-nums">{total}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
