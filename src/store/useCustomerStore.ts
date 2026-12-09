"use client";
import { create } from "zustand";
import Cookies from "js-cookie";
import customerAxios from "@/lib/axios/customerAxios";

export interface Customer {
  id: number;
  email: string;
  nom: string;
  prenom: string;
  telephone: string;
  adresse: string | null;
  quartier: string | null;
  ville: string | null;
}

const CUSTOMER_DATA_COOKIE = "customer_data";

function readCustomer(): Customer | null {
  try {
    const raw = Cookies.get(CUSTOMER_DATA_COOKIE);
    return raw ? (JSON.parse(raw) as Customer) : null;
  } catch {
    return null;
  }
}

interface CustomerStore {
  customer: Customer | null;
  hydrated: boolean;
  setAuth: (customer: Customer) => void;
  setCustomer: (customer: Customer) => void;
  hydrate: () => void;
  logout: () => Promise<void>;
  isAuthenticated: () => boolean;
}

export const useCustomerStore = create<CustomerStore>((set, get) => ({
  customer: null,
  hydrated: false,

  // Lit le cookie côté client (évite le mismatch d'hydratation SSR)
  hydrate: () => {
    if (get().hydrated) return;
    set({ customer: readCustomer(), hydrated: true });
  },

  setAuth: (customer) => {
    Cookies.set(CUSTOMER_DATA_COOKIE, JSON.stringify(customer), { expires: 30, path: "/" });
    set({ customer, hydrated: true });
  },

  setCustomer: (customer) => {
    Cookies.set(CUSTOMER_DATA_COOKIE, JSON.stringify(customer), { expires: 30, path: "/" });
    set({ customer });
  },

  logout: async () => {
    try {
      await customerAxios.post("/customer/logout");
    } catch {
      // ignore
    }
    Cookies.remove(CUSTOMER_DATA_COOKIE);
    Cookies.remove("customer_token");
    set({ customer: null });
  },

  isAuthenticated: () => !!get().customer,
}));
