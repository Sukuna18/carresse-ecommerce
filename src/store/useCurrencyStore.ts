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

/** Formate un montant FCFA dans la devise du visiteur. */
export function usePrice() {
  const currency = useCurrency();
  const madRate = useCurrencyStore((s) => s.madRate);
  return useCallback((valueXof: number | string | null | undefined) => formatIn(valueXof, currency, madRate), [currency, madRate]);
}
