"use client";
import { create } from "zustand";
import customerAxios from "@/lib/axios/customerAxios";

interface FavoritesStore {
  ids: number[];
  loaded: boolean;
  load: () => Promise<void>;
  toggle: (productId: number) => Promise<boolean>;
  isFavorite: (productId: number) => boolean;
  clear: () => void;
}

export const useFavoritesStore = create<FavoritesStore>((set, get) => ({
  ids: [],
  loaded: false,

  load: async () => {
    try {
      const res = await customerAxios.get<{ results: { id: number }[] }>("/customer/favorites");
      set({ ids: res.data.results.map((p) => p.id), loaded: true });
    } catch {
      set({ ids: [], loaded: true });
    }
  },

  // Renvoie le nouvel état (true = ajouté, false = retiré)
  toggle: async (productId) => {
    const isFav = get().ids.includes(productId);
    // Optimiste
    set((s) => ({
      ids: isFav ? s.ids.filter((id) => id !== productId) : [...s.ids, productId],
    }));
    try {
      if (isFav) {
        await customerAxios.delete(`/customer/favorites?productId=${productId}`);
      } else {
        await customerAxios.post("/customer/favorites", { productId });
      }
      return !isFav;
    } catch {
      // Rollback
      set((s) => ({
        ids: isFav ? [...s.ids, productId] : s.ids.filter((id) => id !== productId),
      }));
      throw new Error("favorite-toggle-failed");
    }
  },

  isFavorite: (productId) => get().ids.includes(productId),

  clear: () => set({ ids: [], loaded: false }),
}));
