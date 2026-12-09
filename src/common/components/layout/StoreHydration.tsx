"use client";
import { useEffect } from "react";
import { useCartStore } from "@/store/useCartStore";
import { useCurrencyStore } from "@/store/useCurrencyStore";

/**
 * Relit le panier et la devise choisie, gardés sur l'appareil, juste après
 * l'affichage de la page. Les lire pendant le rendu donnerait un affichage
 * différent du serveur (erreur d'hydratation React).
 */
export default function StoreHydration() {
  useEffect(() => {
    void useCurrencyStore.persist.rehydrate();
    void Promise.resolve(useCartStore.persist.rehydrate()).then(() => useCartStore.setState({ hydrated: true }));
  }, []);
  return null;
}
