"use client";
import { usePrice } from "@/store/useCurrencyStore";
import Image from "next/image";
import Link from "next/link";
import { useCartStore } from "@/store/useCartStore";
import { useStorefrontSettings } from "./CurrencySwitcher";

export default function PanierContent() {
  const formatPrice = usePrice();
  const deliveryMode = useStorefrontSettings()?.deliveryMode;
  const items = useCartStore((s) => s.items);
  const cartHydrated = useCartStore((s) => s.hydrated);
  const changeQuantity = useCartStore((s) => s.changeQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const subtotal = useCartStore((s) => s.subtotal());

  // Panier pas encore relu depuis l'appareil : rien à afficher (évite un « panier vide » furtif).
  if (!cartHydrated) return <div className="min-h-[60vh]" />;

  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-7xl flex-col items-center justify-center px-4 py-16 text-center">
        <h1 className="font-display font-extrabold tracking-tight text-[2rem] text-shop-ink sm:text-[2rem]">
          Votre panier est vide
        </h1>
        <p className="mt-3 text-sm text-shop-muted">Découvrez nos produits et commencez votre rituel de soin.</p>
        <Link href="/produits" className="mt-8 rounded-full bg-shop-ink px-9 py-4 text-[0.65rem] font-bold uppercase tracking-[0.1em] text-white transition-colors hover:bg-shop-accent">
          Voir les produits
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mb-10 sm:mb-14">
        <span className="text-[0.55rem] font-semibold uppercase tracking-[0.1em] text-shop-muted">Votre sélection</span>
        <h1 className="mt-4 font-display font-extrabold tracking-tight text-[2rem]  text-shop-ink sm:text-[2rem]">
          Panier
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {items.map((it) => (
            <div key={it.key} className="flex gap-4 border-b border-shop-line pb-6 sm:gap-6">
              <Link href={`/produits/${it.slug}`} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-lg bg-shop-bg">
                <Image src={it.image} alt={it.name} fill className="object-cover" sizes="96px" />
              </Link>
              <div className="flex-1">
                <Link href={`/produits/${it.slug}`}>
                  <p className="font-display font-extrabold tracking-tight text-[1.1rem] text-shop-ink">{it.name}</p>
                </Link>
                <p className="mt-0.5 text-[0.62rem] uppercase tracking-[0.1em] text-shop-muted">{it.subtitle}</p>
                {Object.entries(it.selectedOptions).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {Object.entries(it.selectedOptions).map(([k, v]) => (
                      <span key={k} className="text-[0.6rem] text-shop-muted">{k} : {v}</span>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[0.9rem] font-semibold text-shop-ink">{formatPrice(it.price * it.quantity)}</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex items-center border border-shop-line">
                    <button onClick={() => changeQuantity(it.key, -1)} className="px-3 py-1.5 text-sm text-shop-muted hover:text-shop-ink">−</button>
                    <span className="px-3 py-1.5 text-sm tabular-nums">{it.quantity}</span>
                    <button onClick={() => changeQuantity(it.key, 1)} className="px-3 py-1.5 text-sm text-shop-muted hover:text-shop-ink">+</button>
                  </div>
                  <button onClick={() => removeItem(it.key)} className="text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-shop-muted transition-colors hover:text-shop-accent">Retirer</button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-1">
          <div className="sticky top-28 rounded-lg border border-shop-line bg-white p-6 sm:p-8">
            <h2 className="mb-5 text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-shop-ink">Récapitulatif</h2>
            <div className="flex justify-between py-2 text-sm">
              <span className="text-shop-muted">Sous-total</span>
              <span className="font-medium">{formatPrice(subtotal)}</span>
            </div>
            <div className="flex justify-between py-2 text-sm">
              <span className="text-shop-muted">Livraison</span>
              <span className="text-shop-muted">{deliveryMode === "courier" ? "Hors site, avec le livreur" : deliveryMode === "whatsapp" ? "À régler sur WhatsApp" : "Calculée à la commande"}</span>
            </div>
            <div className="mt-4 flex justify-between border-t border-shop-line pt-4">
              <span className="font-medium text-shop-ink">Total</span>
              <span className="font-display font-extrabold tracking-tight text-[1.4rem] text-shop-ink">{formatPrice(subtotal)}</span>
            </div>
            <Link href="/checkout" className="mt-6 block rounded-full bg-shop-ink py-4 text-center text-[0.65rem] font-bold uppercase tracking-[0.1em] text-white transition-colors hover:bg-shop-accent">
              Passer commande
            </Link>
            <Link href="/produits" className="mt-4 block text-center text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-shop-muted hover:text-shop-ink">
              Continuer mes achats
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}