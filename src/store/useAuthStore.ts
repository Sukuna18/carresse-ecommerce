import { create } from "zustand";
import Cookies from "js-cookie";

export type EcomRole = "ADMIN";

export interface EcomUser {
  token: string;
  email: string;
  role: EcomRole;
  nom: string;
  prenom: string;
  userId: number;
}

interface AuthStore {
  user: EcomUser | null;
  setUser: (user: EcomUser | null) => void;
  role: EcomRole | null;
  setRole: (role: EcomRole) => void;
  token: string | null;
  setToken: (token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: Cookies.get("user") ? JSON.parse(Cookies.get("user")!) : null,
  role: (Cookies.get("role") as EcomRole) || null,
  token: Cookies.get("auth_token") || null,

  setUser: (user) => {
    set({ user });
    if (user) Cookies.set("user", JSON.stringify(user), { expires: 7, path: "/" });
    else Cookies.remove("user");
  },

  setRole: (role) => {
    set({ role });
    Cookies.set("role", role, { expires: 7, path: "/" });
  },

  setToken: (token) => {
    set({ token });
    Cookies.set("auth_token", token, { expires: 7, path: "/" });
  },

  logout: () => {
    set({ user: null, role: null, token: null });
    Cookies.remove("user");
    Cookies.remove("role");
    Cookies.remove("auth_token");
    window.location.href = "/auth/login";
  },
}));