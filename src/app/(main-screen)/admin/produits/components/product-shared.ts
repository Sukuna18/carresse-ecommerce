export interface ProductOptionValue {
  id?: number;
  value: string;
  image?: string | null;
}

export interface ProductOption {
  id?: number;
  name: string;
  values: ProductOptionValue[];
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  price: number | string;
  compareAt: number | string | null;
  /** Prix saisis en dirhams et en euros (vides : calculés depuis le FCFA). */
  priceMad?: number | string | null;
  priceEur?: number | string | null;
  compareAtMad?: number | string | null;
  compareAtEur?: number | string | null;
  badge: string | null;
  image: string;
  images: string[];
  category: string;
  stock: number;
  /** Poids en kg (transport au kilo). */
  weight?: number | string | null;
  disabled: boolean;
  isNew: boolean;
  isBestSeller: boolean;
  isPreorder: boolean;
  createdAt?: string;
  options?: ProductOption[];
  collections?: { id: number; slug: string; name: string }[];
}

/** Liste complète (l'API pagine par défaut à 20). */
export const PRODUCTS_URL = "/products?page=1&limit=500";
