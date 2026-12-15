"use client";
import { useCallback } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { formatIn, isCurrency, type Currency } from "@/lib/currency";

interface CurrencyStore {
  /** Choix manuel du visiteur (prioritaire), mémorisé sur l'appareil. */
  chosen: Currency | null;
  /** Devise déduite du pays (IP). */
  detected: Currency;
  madRate: number;
  choose: (c: Currency) => void;
  setDetected: (c: Currency, madRate: number) => void;
}

export const useCurrencyStore = create<CurrencyStore>()(
  persist(
    (set) => ({
      chosen: null,
      detected: "XOF",
      madRate: 60.7,
      choose: (chosen) => set({ chosen }),
      setDetected: (detected, madRate) => set({ detected, madRate }),
    }),
    // Relu après le rendu (StoreHydration), comme le panier.
    { name: "shop-currency", partialize: (s) => ({ chosen: s.chosen }), skipHydration: true },
  ),
);

export function useCurrency(): Currency {
  // Un ancien choix qui n'existe plus (ex. « $ ») est ignoré.
  return useCurrencyStore((s) => (isCurrency(s.chosen) ? s.chosen : s.detected));
}

/**
 * Formate un montant FCFA dans la devise du visiteur. `fallback` : devise à utiliser tant que le
 * visiteur n'en a pas choisi une lui-même (le suivi de commande, payée en FCFA, s'affiche en FCFA).
 */
export function usePrice(fallback?: Currency) {
  const detected = useCurrency();
  const chosen = useCurrencyStore((s) => (isCurrency(s.chosen) ? s.chosen : null));
  const currency = chosen ?? fallback ?? detected;
  const madRate = useCurrencyStore((s) => s.madRate);
  return useCallback((valueXof: number | string | null | undefined) => formatIn(valueXof, currency, madRate), [currency, madRate]);
}

/**
 * Montants d'une commande (suivi) : en francs CFA, la devise du paiement, sauf pour un visiteur
 * en dirhams (Maroc) qui ne voit jamais de francs CFA.
 */
export function useOrderPrice() {
  return usePrice(useCurrency() === "MAD" ? "MAD" : "XOF");
}
