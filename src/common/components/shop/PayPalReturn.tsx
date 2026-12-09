"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import customerAxios from "@/lib/axios/customerAxios";

/**
 * Retour de PayPal (repris de nadirbeauty) : encaissement du paiement validé, puis la commande.
 * En cas de souci, le client peut réessayer : il n'est jamais débité deux fois
 * (PayPal n'encaisse un paiement qu'une fois).
 */
export default function PayPalReturn() {
  const params = useSearchParams();
  const reference = params.get("ref") ?? "";
  const token = params.get("t") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);
  const orderUrl = `/commande/${encodeURIComponent(reference)}?t=${encodeURIComponent(token)}`;

  useEffect(() => {
    if (!reference || started.current === attempt) return;
    started.current = attempt;
    void (async () => {
      try {
        await customerAxios.post(`/storefront/orders/${encodeURIComponent(reference)}/paypal/capture?t=${encodeURIComponent(token)}`);
        window.location.replace(`${orderUrl}&paiement=ok`);
      } catch (err) {
        const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
        setError(message ?? "Connexion impossible. Vérifiez votre connexion puis réessayez.");
      }
    })();
  }, [reference, token, attempt, orderUrl]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-20 text-center">
      {error ? (
        <>
          <p className="font-display text-xl font-bold text-shop-ink">Le paiement n&apos;a pas pu être confirmé</p>
          <p className="text-sm text-shop-ink-soft">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAttempt((value) => value + 1);
            }}
            className="min-h-12 rounded-full bg-shop-accent px-6 text-sm font-bold text-white hover:bg-shop-accent-dark"
          >
            Réessayer
          </button>
          <a href={orderUrl} className="text-sm font-semibold text-shop-ink underline underline-offset-2">
            Voir ma commande
          </a>
        </>
      ) : (
        <>
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-shop-line border-t-[#003087]" aria-hidden />
          <p className="font-display text-xl font-bold text-shop-ink">Confirmation du paiement PayPal…</p>
          <p className="text-sm text-shop-muted">Ne fermez pas cette page, cela ne prend que quelques secondes.</p>
        </>
      )}
    </div>
  );
}
