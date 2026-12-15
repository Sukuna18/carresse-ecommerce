"use client";
import { BRAND } from "@/config/brand";
import { useShopPrices } from "@/store/useCurrencyStore";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ShoppingBag, X, User, Menu, Heart, LogOut, PackageSearch, Truck, LayoutGrid, MessageCircle } from "lucide-react";
import { SHOP_WHATSAPP, shopWhatsappUrl } from "@/lib/shop-info";
import { useCartStore } from "@/store/useCartStore";
import { useCustomerStore } from "@/store/useCustomerStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { useFetch } from "@/hooks/useApi";
import { Sheet, SheetContent, SheetTitle } from "@/common/components/ui/sheet";
import ShopSearch from "./ShopSearch";
import CurrencySwitcher from "./CurrencySwitcher";

interface NavCollection {
  id: number;
  slug: string;
  name: string;
  productCount: number;
}

/** Image de logo teintée par CSS (masque) : une seule couleur, celle de `className`. */
function LogoMask({ src, ratio, className }: { src: string; ratio: number; className: string }) {
  return (
    <span
      aria-hidden
      className={"block shrink-0 " + className}
      style={{ aspectRatio: ratio, maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }}
    />
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  if (BRAND.logo) {
    const tint = inverted ? "bg-white" : "bg-shop-gold";
    return (
      <span className="flex items-center gap-2" role="img" aria-label={BRAND.name}>
        <LogoMask src={BRAND.logo.emblem} ratio={378 / 423} className={"h-8 sm:h-9 " + tint} />
        <LogoMask src={BRAND.logo.wordmark} ratio={816 / 151} className={"h-[1.05rem] sm:h-[1.2rem] " + tint} />
      </span>
    );
  }
  return (
    <span className={"font-display text-[1.45rem] font-extrabold leading-none tracking-tight sm:text-[1.6rem] " + (inverted ? "text-white" : "text-shop-ink")}>
      {BRAND.wordmark}
      {BRAND.wordmarkDot && <span className="text-shop-accent">.</span>}
    </span>
  );
}

export default function ShopHeader() {
  const pathname = usePathname();
  const count = useCartStore((s) => s.count());
  const lastAdded = useCartStore((s) => s.lastAdded);
  const showPreview = useCartStore((s) => s.showPreview);
  const hidePreview = useCartStore((s) => s.hidePreview);

  const customer = useCustomerStore((s) => s.customer);
  const logout = useCustomerStore((s) => s.logout);
  const hydrate = useCustomerStore((s) => s.hydrate);
  const loadFavorites = useFavoritesStore((s) => s.load);
  const clearFavorites = useFavoritesStore((s) => s.clear);
  const favLoaded = useFavoritesStore((s) => s.loaded);

  const { data: colData } = useFetch<NavCollection>("storefront-collections", "/storefront/collections");
  const collections = (colData?.results ?? []).filter((c) => c.productCount > 0);

  const [menuOpen, setMenuOpen] = useState(false);
  const shop = useShopPrices();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (customer && !favLoaded) loadFavorites();
  }, [customer, favLoaded, loadFavorites]);

  return (
    <>
      {/* Bandeau d'annonce — clair, de la couleur de la page : sur iPhone, Safari peint la
          zone de la barre d'état avec cette couleur ; un bandeau noir donnait un flou gris. */}
      <div className="border-b border-shop-line bg-background text-shop-ink">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4 text-[0.72rem] font-medium sm:px-6 lg:px-8">
          <p className="flex items-center gap-2">
            <Truck size={14} className="text-shop-accent" />
            Livraison suivie<span className="hidden sm:inline"> · Paiement mobile money ou carte</span>
          </p>
          <div className="flex items-center gap-4">
            <a
              href={shopWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 text-shop-ink-soft hover:text-shop-ink md:flex"
            >
              <MessageCircle size={14} /> WhatsApp {SHOP_WHATSAPP}
            </a>
            <Link href="/compte" className="hidden items-center gap-1.5 text-shop-ink-soft hover:text-shop-ink sm:flex">
              <PackageSearch size={14} /> Suivre ma commande
            </Link>
            {BRAND.modules.currencySwitcher ? <CurrencySwitcher /> : null}
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-shop-line bg-shop-bg/95 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:h-[72px] sm:gap-6 sm:px-6 lg:px-8">
          <button
            onClick={() => setMenuOpen(true)}
            className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-shop-ink hover:bg-shop-bg lg:hidden"
            aria-label="Menu"
          >
            <Menu size={22} strokeWidth={1.8} />
          </button>

          <Link href="/" className="shrink-0" aria-label={`Accueil ${BRAND.name}`}>
            <Logo />
          </Link>

          <Suspense fallback={<div className="hidden h-11 flex-1 md:block" />}>
            <ShopSearch className="mx-auto hidden max-w-2xl flex-1 md:flex" />
          </Suspense>

          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <Link
              href="/compte"
              className="hidden h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-shop-ink hover:bg-shop-bg xl:flex"
            >
              <PackageSearch size={19} strokeWidth={1.8} /> Suivi
            </Link>
            <Link
              href="/compte"
              className="flex h-10 items-center gap-2 rounded-full px-2.5 text-sm font-semibold text-shop-ink hover:bg-shop-bg"
              aria-label="Mon compte"
            >
              <User size={20} strokeWidth={1.8} />
              <span className="hidden max-w-[90px] truncate sm:inline">{customer ? customer.prenom : "Compte"}</span>
            </Link>

            <div className="relative">
              <Link
                href="/panier"
                className="relative flex h-10 items-center gap-2 rounded-full bg-shop-ink px-3 text-sm font-semibold text-white transition-colors hover:bg-shop-accent sm:px-4"
                aria-label="Panier"
              >
                <ShoppingBag size={18} strokeWidth={2} />
                <span className="hidden sm:inline">Panier</span>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[0.65rem] font-extrabold text-shop-ink">
                  {count}
                </span>
              </Link>

              {showPreview && lastAdded && (
                <div className="absolute right-0 top-full mt-3 w-80 origin-top-right rounded-xl bg-white p-4 shadow-2xl ring-1 ring-shop-line" style={{ animation: "fade-up 0.25s ease-out" }}>
                  <p className="mb-3 text-[0.72rem] font-bold uppercase tracking-wide text-shop-success">✓ Ajouté au panier</p>
                  <div className="flex items-start gap-3">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-shop-bg">
                      <Image src={lastAdded.image} alt={lastAdded.name} fill className="object-cover" sizes="64px" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-shop-ink">{lastAdded.name}</p>
                      <p className="mt-0.5 text-xs text-shop-muted">Qté : {lastAdded.quantity}</p>
                      <p className="mt-1 text-sm font-bold text-shop-ink">{shop.format(shop.unit(lastAdded) * lastAdded.quantity)}</p>
                    </div>
                    <button onClick={hidePreview} className="text-shop-muted hover:text-shop-ink" aria-label="Fermer">
                      <X size={16} />
                    </button>
                  </div>
                  <Link
                    href="/panier"
                    onClick={hidePreview}
                    className="mt-4 block w-full rounded-full bg-shop-accent py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-shop-accent-dark"
                  >
                    Voir mon panier
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recherche mobile */}
        <div className="px-4 pb-3 md:hidden">
          <Suspense fallback={<div className="h-11" />}>
            <ShopSearch />
          </Suspense>
        </div>

        {/* Navigation catégories */}
        <nav className="hidden border-t border-shop-line lg:block">
          <div className="no-scrollbar mx-auto flex h-11 max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            <Link
              href="/produits"
              className={"flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8rem] font-bold " + (pathname === "/produits" ? "bg-shop-ink text-white" : "text-shop-ink hover:bg-shop-bg")}
            >
              <LayoutGrid size={15} /> Tous les produits
            </Link>
            <Link href="/produits?promo=1" className="shrink-0 rounded-full px-3 py-1.5 text-[0.8rem] font-bold text-shop-accent hover:bg-shop-accent-soft">
              Promos
            </Link>
            <Link href="/produits?sort=new" className="shrink-0 rounded-full px-3 py-1.5 text-[0.8rem] font-semibold text-shop-ink hover:bg-shop-bg">
              Nouveautés
            </Link>
            <span className="mx-2 h-4 w-px shrink-0 bg-shop-line" />
            {collections.map((c) => (
              <Link
                key={c.id}
                href={`/collections/${c.slug}`}
                className={"shrink-0 rounded-full px-3 py-1.5 text-[0.8rem] font-medium " + (pathname === `/collections/${c.slug}` ? "bg-shop-bg text-shop-ink" : "text-shop-ink-soft hover:bg-shop-bg hover:text-shop-ink")}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      {/* Menu mobile */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[85%] max-w-sm overflow-y-auto p-0">
          <SheetTitle className="border-b border-shop-line px-5 py-4 text-left">
            <Logo />
          </SheetTitle>

          <nav className="flex flex-col p-2">
            {[
              { label: "Accueil", href: "/" },
              { label: "Tous les produits", href: "/produits" },
              { label: "Promos", href: "/produits?promo=1" },
              { label: "Nouveautés", href: "/produits?sort=new" },
              { label: "Suivre ma commande", href: "/compte" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={"rounded-lg px-3 py-3 text-sm font-semibold " + (pathname === item.href ? "bg-shop-bg text-shop-ink" : "text-shop-ink-soft hover:bg-shop-bg")}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {collections.length > 0 && (
            <div className="border-t border-shop-line p-2">
              <p className="px-3 pb-1 pt-2 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-shop-muted">Catégories</p>
              {collections.map((c) => (
                <Link
                  key={c.id}
                  href={`/collections/${c.slug}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-shop-ink-soft hover:bg-shop-bg"
                >
                  {c.name}
                  <span className="text-xs text-shop-muted">{c.productCount}</span>
                </Link>
              ))}
            </div>
          )}

          <div className="border-t border-shop-line p-2">
            <Link href="/compte" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-semibold text-shop-ink-soft hover:bg-shop-bg">
              <User size={18} strokeWidth={1.8} />
              {customer ? `Mon compte (${customer.prenom})` : "Se connecter / S'inscrire"}
            </Link>
            {customer && (
              <Link href="/compte" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-semibold text-shop-ink-soft hover:bg-shop-bg">
                <Heart size={18} strokeWidth={1.8} /> Mes favoris
              </Link>
            )}
            <a
              href={shopWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-semibold text-shop-ink-soft hover:bg-shop-bg"
            >
              <MessageCircle size={18} strokeWidth={1.8} /> Nous contacter sur WhatsApp
            </a>
            <Link href="/panier" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-semibold text-shop-ink-soft hover:bg-shop-bg">
              <ShoppingBag size={18} strokeWidth={1.8} /> Mon panier{count > 0 ? ` (${count})` : ""}
            </Link>
            {customer && (
              <button
                onClick={() => {
                  setMenuOpen(false);
                  clearFavorites();
                  logout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut size={18} strokeWidth={1.8} /> Déconnexion
              </button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
