import { create } from "zustand";
import Cookies from "js-cookie";

export type EcomRole = "ADMIN";

export interface EcomUser {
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
  logout: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: Cookies.get("user") ? JSON.parse(Cookies.get("user")!) : null,
  role: (Cookies.get("role") as EcomRole) || null,

  setUser: (user) => {
    set({ user });
    if (user) Cookies.set("user", JSON.stringify(user), { expires: 7, path: "/" });
    else Cookies.remove("user");
  },

  setRole: (role) => {
    set({ role });
    Cookies.set("role", role, { expires: 7, path: "/" });
  },

  logout: () => {
    set({ user: null, role: null });
    Cookies.remove("user");
    Cookies.remove("role");
    // Le cookie de session (httpOnly) n'est effacé que par le serveur.
    void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
      window.location.href = "/auth/login";
    });
  },
}));