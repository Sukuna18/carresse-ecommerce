"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartItem {
  key: string;
  productId: number;
  slug: string;
  name: string;
  subtitle: string;
  image: string;
  /** Prix en FCFA, et prix saisis en dirhams / euros (vides : calculés). */
  price: number;
  priceMad?: number | null;
  priceEur?: number | null;
  quantity: number;
  selectedOptions: Record<string, string>;
}

interface LastAdded {
  name: string;
  image: string;
  price: number;
  priceMad?: number | null;
  priceEur?: number | null;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  /** Panier relu depuis l'appareil (après l'hydratation de la page). */
  hydrated: boolean;
  lastAdded: LastAdded | null;
  showPreview: boolean;
  addToCart: (item: Omit<CartItem, "key">) => void;
  changeQuantity: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  /** Remplace tout le panier (lien de récupération d'un panier abandonné). */
  replaceItems: (items: Omit<CartItem, "key">[]) => void;
  hidePreview: () => void;
  count: () => number;
  /** Sous-total en FCFA (paniers abandonnés). L'affichage passe par useShopPrices(). */
  subtotal: () => number;
}

function makeKey(productId: number, selectedOptions: Record<string, string>) {
  const opts = Object.entries(selectedOptions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join("|");
  return `${productId}|${opts}`;
}

let previewTimeout: ReturnType<typeof setTimeout> | null = null;

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      hydrated: false,
      lastAdded: null,

      replaceItems: (items) =>
        set({ items: items.map((item) => ({ ...item, key: makeKey(item.productId, item.selectedOptions) })), showPreview: false }),
      showPreview: false,

      addToCart: (item) => {
        const key = makeKey(item.productId, item.selectedOptions);
        set((state) => {
          const existing = state.items.find((it) => it.key === key);
          if (existing) {
            return {
              items: state.items.map((it) =>
                it.key === key ? { ...it, quantity: it.quantity + item.quantity } : it
              ),
            };
          }
          return { items: [...state.items, { ...item, key }] };
        });

        set({
          lastAdded: {
            name: item.name,
            image: item.image,
            price: item.price,
            priceMad: item.priceMad ?? null,
            priceEur: item.priceEur ?? null,
            quantity: item.quantity,
          },
          showPreview: true,
        });

        if (previewTimeout) clearTimeout(previewTimeout);
        previewTimeout = setTimeout(() => {
          set({ showPreview: false });
        }, 4000);
      },

      changeQuantity: (key, delta) => {
        set((state) => ({
          items: state.items
            .map((it) =>
              it.key === key ? { ...it, quantity: Math.max(1, it.quantity + delta) } : it
            )
            .filter((it) => it.quantity > 0),
        }));
      },

      removeItem: (key) => {
        set((state) => ({ items: state.items.filter((it) => it.key !== key) }));
      },

      clearCart: () => set({ items: [] }),

      hidePreview: () => set({ showPreview: false }),

      count: () => {
        return get().items.reduce((sum, it) => sum + it.quantity, 0);
      },

      subtotal: () => {
        return get().items.reduce((sum, it) => sum + it.price * it.quantity, 0);
      },
    }),
    // Seuls les articles sont gardés sur l'appareil : l'aperçu « Ajouté au panier »
    // ne doit pas réapparaître au rechargement d'une autre page.
    {
      name: "eshop-cart",
      partialize: (state) => ({ items: state.items }),
      // Relu après le rendu (StoreHydration) : le serveur et le téléphone affichent
      // d'abord la même chose, sinon React signale une différence (compteur du panier).
      skipHydration: true,
    }
  )
);