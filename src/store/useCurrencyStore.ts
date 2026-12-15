"use client";
import { useCallback, useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { formatAmount, formatIn, fromXof, isCurrency, productPriceIn, roundAmount, type Currency, type PricedProduct } from "@/lib/currency";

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
 * Prix de la vitrine dans la devise du visiteur (Caresse) : prix saisis en DH / € par la boutique,
 * sinon convertis depuis le FCFA ; mêmes calculs que le serveur à la commande.
 */
export function useShopPrices() {
  const currency = useCurrency();
  const madRate = useCurrencyStore((s) => s.madRate);
  return useMemo(
    () => ({
      currency,
      madRate,
      /** Montant déjà dans la devise du visiteur. */
      format: (amount: number) => formatAmount(amount, currency),
      /** Prix unitaire d'un produit (ou d'un article du panier). */
      unit: (product: PricedProduct) => productPriceIn(product, currency, madRate).price,
      compareAt: (product: PricedProduct) => productPriceIn(product, currency, madRate).compareAt,
      /** Montant réglé en FCFA (frais de zone…) converti. */
      fromXof: (xof: number) => fromXof(xof, currency, madRate),
      /** Sous-total d'articles dans la devise du visiteur. */
      subtotal: (items: (PricedProduct & { quantity: number })[]) =>
        roundAmount(items.reduce((sum, it) => sum + productPriceIn(it, currency, madRate).price * it.quantity, 0), currency),
    }),
    [currency, madRate],
  );
}
