"use client";

import { BRAND } from "@/config/brand";
import OrderAlerts from "@/common/components/admin/OrderAlerts";
import type { ReactNode } from "react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import {
  Bell,
  ExternalLink,
  FolderOpen,
  Home,
  KeyRound,
  Image as ImageIcon,
  LogOut,
  Package,
  ShoppingBag,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useFetch } from "@/hooks/useApi";
import { useAuthStore } from "@/store/useAuthStore";
import myAxios from "@/lib/axios/myAxios";
import { cn } from "@/lib/utils";
import { AdminShellProvider, Btn, Panel } from "@/common/components/admin/kit";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: "pending";
};

const MAIN_NAV: NavItem[] = [
  { href: "/admin/dashboard", label: "Accueil", icon: Home },
  { href: "/admin/commandes", label: "Commandes", icon: ShoppingBag, badge: "pending" },
  { href: "/admin/produits", label: "Produits", icon: Package },
  { href: "/admin/clients", label: "Clients", icon: Users },
  { href: "/admin/paniers", label: "Paniers abandonnés", icon: ShoppingCart },
];

const MORE_NAV: NavItem[] = [
  { href: "/admin/collections", label: "Collections", icon: FolderOpen },
  { href: "/admin/hero-spotlight", label: "Bannières", icon: ImageIcon },
  { href: "/admin/promos", label: "Réductions", icon: Tag },
  { href: "/admin/logistique", label: "Logistique", icon: Truck },
  { href: "/admin/avis", label: "Avis clients", icon: Star },
  { href: "/admin/notifications", label: "Notifications", icon: Bell },
  { href: "/admin/reglages", label: "Réglages", icon: Settings },
];

type OrderLite = { status: string; archivedAt?: string | null };

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.logout);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Même clé + URL que la page Commandes : le cache est partagé. Rechargé toutes les 30 s
  // (seulement quand l'admin est à l'écran) : une nouvelle commande apparaît sans recharger.
  const { data: ordersData } = useFetch<OrderLite>("admin-orders", "/orders", true, { refetchInterval: 30_000 });
  const pendingCount = (ordersData?.results ?? []).filter((o) => o.status === "PENDING" && !o.archivedAt).length;
  const queryClient = useQueryClient();

  // Notification reçue (nouvelle commande, paiement…) : on recharge sans attendre les 30 s.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "push") return;
      for (const key of ["admin-orders", "admin-order", "admin-dashboard", "logistics", "notif-stats"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [queryClient]);

  // Ferme le tiroir mobile à chaque changement de page.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  const openMenu = useCallback(() => setMenuOpen(true), []);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await myAxios.post("/auth/logout");
    } catch {
      /* la session locale est vidée quoi qu'il arrive */
    }
    clearSession();
  };

  const initials = `${user?.prenom?.[0] ?? ""}${user?.nom?.[0] ?? ""}`.toUpperCase() || "S";

  const navLink = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.92rem] font-semibold transition-colors",
          active ? "bg-[#F1EFED] text-[#1C1917]" : "text-[#57534E] hover:bg-[#F6F4F2] hover:text-[#1C1917]",
        )}
      >
        <Icon className={cn("h-[19px] w-[19px] shrink-0", active && "text-shop-accent")} strokeWidth={1.9} />
        <span className="flex-1 truncate">{item.label}</span>
        {item.badge === "pending" && pendingCount > 0 ? (
          <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-shop-accent px-1.5 text-[0.72rem] font-bold text-white">
            {pendingCount}
          </span>
        ) : null}
      </Link>
    );
  };

  const sidebar = (
    <div className="flex h-full flex-col gap-1 px-3 py-4">
      <div className="flex items-center gap-2.5 px-2 pb-4">
        <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-[#1C1917] font-[family-name:var(--font-display)] text-[0.85rem] font-bold tracking-wide text-white">
          {initials}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-[family-name:var(--font-display)] text-[1rem] font-bold text-[#1C1917]">
            {BRAND.wordmark}{BRAND.wordmarkDot && <span className="text-shop-accent">.</span>}
          </span>
          <span className="truncate text-[0.74rem] text-[#78716C]">{user?.email ?? "Espace boutique"}</span>
        </span>
        <button
          type="button"
          onClick={() => setMenuOpen(false)}
          aria-label="Fermer le menu"
          className="grid h-10 w-10 place-items-center rounded-xl text-[#57534E] hover:bg-[#F6F4F2] md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav aria-label="Menu principal" className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {MAIN_NAV.map(navLink)}
        <div className="mx-3 my-2 h-px bg-[#F0EBE7]" />
        {MORE_NAV.map(navLink)}
      </nav>
      <div className="flex flex-col gap-1 border-t border-[#F0EBE7] pt-2">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.92rem] font-semibold text-[#57534E] transition-colors hover:bg-[#F6F4F2] hover:text-[#1C1917]"
        >
          <ExternalLink className="h-[19px] w-[19px]" strokeWidth={1.9} />
          Voir la boutique
        </a>
        <Link
          href="/admin/password"
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.92rem] font-semibold text-[#57534E] transition-colors hover:bg-[#F6F4F2] hover:text-[#1C1917]"
        >
          <KeyRound className="h-[19px] w-[19px]" strokeWidth={1.9} />
          Mot de passe
        </Link>
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[0.92rem] font-semibold text-[#57534E] transition-colors hover:bg-[#F6F4F2] hover:text-[#1C1917]"
        >
          <LogOut className="h-[19px] w-[19px]" strokeWidth={1.9} />
          Se déconnecter
        </button>
      </div>
    </div>
  );

  return (
    <AdminShellProvider openMenu={openMenu}>
      <div className="min-h-screen bg-[#F6F4F2] font-[family-name:var(--font-body)] text-[#1C1917] md:[--admin-sidebar:248px]">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-[#ECE7E3] bg-white md:block">
          {sidebar}
        </aside>

        <div className={cn("fixed inset-0 z-50 md:hidden", menuOpen ? "pointer-events-auto" : "pointer-events-none")}>
          <button
            type="button"
            aria-label="Fermer le menu"
            tabIndex={menuOpen ? 0 : -1}
            onClick={() => setMenuOpen(false)}
            className={cn("absolute inset-0 bg-[#1C1917]/40 transition-opacity duration-300", menuOpen ? "opacity-100" : "opacity-0")}
          />
          <aside
            aria-hidden={!menuOpen}
            className={cn(
              "absolute inset-y-0 left-0 w-[284px] max-w-[85vw] bg-white shadow-[0_20px_50px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]",
              menuOpen ? "translate-x-0" : "-translate-x-full",
            )}
          >
            {sidebar}
          </aside>
        </div>

        <main className="min-w-0 md:pl-[248px]">
          {/* Bandeau « activer les alertes » sur toutes les pages sauf l'accueil (qui a la carte complète). */}
          {pathname !== "/admin/dashboard" && pathname !== "/admin/notifications" ? <OrderAlerts compact /> : null}
          {children}
        </main>
      </div>

      <Panel
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title="Se déconnecter ?"
        footer={
          <>
            <Btn block onClick={() => setLogoutOpen(false)}>
              Annuler
            </Btn>
            <Btn block variant="primary" loading={loggingOut} onClick={logout}>
              Se déconnecter
            </Btn>
          </>
        }
      >
        <p className="text-[0.95rem] text-[#57534E]">La session admin sera fermée sur cet appareil.</p>
      </Panel>
    </AdminShellProvider>
  );
}
