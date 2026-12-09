"use client";
import { useCallback } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { formatIn, type Currency } from "@/lib/currency";

interface CurrencyStore {
  /** Choix manuel du visiteur (prioritaire), mémorisé sur l'appareil. */
  chosen: Currency | null;
  /** Devise déduite du pays (IP). */
  detected: Currency;
  usdRate: number;
  choose: (c: Currency) => void;
  setDetected: (c: Currency, usdRate: number) => void;
}

export const useCurrencyStore = create<CurrencyStore>()(
  persist(
    (set) => ({
      chosen: null,
      detected: "XOF",
      usdRate: 600,
      choose: (chosen) => set({ chosen }),
      setDetected: (detected, usdRate) => set({ detected, usdRate }),
    }),
    // Relu après le rendu (StoreHydration), comme le panier.
    { name: "shop-currency", partialize: (s) => ({ chosen: s.chosen }), skipHydration: true },
  ),
);

export function useCurrency(): Currency {
  return useCurrencyStore((s) => s.chosen ?? s.detected);
}

/** Formate un montant FCFA dans la devise du visiteur. */
export function usePrice() {
  const currency = useCurrency();
  const usdRate = useCurrencyStore((s) => s.usdRate);
  return useCallback((valueXof: number | string | null | undefined) => formatIn(valueXof, currency, usdRate), [currency, usdRate]);
}
