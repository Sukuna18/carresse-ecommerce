"use client";
import { useShopPrices } from "@/store/useCurrencyStore";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchFetch } from "@/hooks/useApi";
// Variante de useRouter qui affiche la barre de chargement pendant router.push/replace.
import { useRouter } from "nextjs-toploader/app";
import { Loader2, Plus, Heart } from "lucide-react";
import { useCartStore } from "@/store/useCartStore";
import { useCustomerStore } from "@/store/useCustomerStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { toastMessage } from "@/utils/helper";
import { formatMoney } from "@/lib/money";
import { CardStars } from "./ReviewSection";

export interface Product {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  price: string | number;
  compareAt: string | number | null;
  /** Prix saisis en dirhams / euros (vides : calculés depuis le FCFA). */
  priceMad?: string | number | null;
  priceEur?: string | number | null;
  compareAtMad?: string | number | null;
  compareAtEur?: string | number | null;
  badge: string | null;
  image: string;
  category?: string;
  isNew?: boolean;
  isBestSeller?: boolean;
  isPreorder?: boolean;
  hasOptions?: boolean;
  collections?: string[];
  createdAt?: string;
}

/** Prix en FCFA (admin, Wave, e-mails). Côté vitrine, utiliser useShopPrices(). */
export function formatPrice(p: string | number) {
  const n = typeof p === "string" ? parseFloat(p) : p;
  return formatMoney(n);
}

/** Prix facultatif (DH, €) reçu de l'API. */
export function num(value: string | number | null | undefined) {
  return value == null || value === "" ? null : Number(value);
}

export function discountOf(p: Pick<Product, "price" | "compareAt">) {
  if (!p.compareAt || Number(p.price) >= Number(p.compareAt)) return 0;
  return Math.round((1 - Number(p.price) / Number(p.compareAt)) * 100);
}

function productBadges(p: Product) {
  const out: { label: string; className: string }[] = [];
  const custom = (p.badge ?? "").toLowerCase();
  // Le badge libre de l'admin remplace le badge automatique équivalent.
  if (p.badge && !/nouv|best|promo|pr[ée]co/.test(custom)) out.push({ label: p.badge, className: "bg-shop-ink text-white" });
  if (p.isNew || custom.includes("nouv")) out.push({ label: "Nouveauté", className: "bg-white text-shop-ink ring-1 ring-shop-line" });
  if (p.isBestSeller || custom.includes("best")) out.push({ label: "Bestseller", className: "bg-shop-deal text-shop-ink" });
  if (p.isPreorder) out.push({ label: "Précommande", className: "bg-shop-ink-soft text-white" });
  return out.slice(0, 2);
}

export default function ProductCard({ p }: { p: Product }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Dès que le doigt touche la carte (ou que la souris la survole), la fiche se charge :
  // elle s'ouvre le plus souvent déjà remplie. Même clé que la fiche, donc aucun double appel.
  const prefetch = () => void prefetchFetch(queryClient, "storefront-product", `/storefront/products/${p.slug}`);
  const [loading, setLoading] = useState(false);
  const addToCart = useCartStore((s) => s.addToCart);
  const isAuthenticated = useCustomerStore((s) => !!s.customer);
  const isFavorite = useFavoritesStore((s) => s.ids.includes(p.id));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);

  const shop = useShopPrices();
  // Remise dans la devise du visiteur (prix barré DH / € saisi, sinon même remise qu'en FCFA).
  const unit = shop.unit(p);
  const compareAt = shop.compareAt(p);
  const discount = compareAt ? discountOf({ price: unit, compareAt }) : 0;
  const badges = productBadges(p);

  const onToggleFavorite = async () => {
    if (!isAuthenticated) {
      toastMessage("Connectez-vous pour ajouter aux favoris", "error");
      router.push("/compte");
      return;
    }
    try {
      const added = await toggleFavorite(p.id);
      toastMessage(added ? "Ajouté aux favoris" : "Retiré des favoris", "success");
    } catch {
      toastMessage("Une erreur est survenue", "error");
    }
  };

  const onAdd = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 400);
    addToCart({
      productId: p.id, slug: p.slug, name: p.name, subtitle: p.subtitle,
      image: p.image, price: Number(p.price), priceMad: num(p.priceMad), priceEur: num(p.priceEur), quantity: 1, selectedOptions: {},
    });
  };

  return (
    <article onPointerEnter={prefetch} onTouchStart={prefetch} className="group relative flex h-full flex-col overflow-hidden rounded-xl bg-shop-surface ring-1 ring-shop-line transition hover:-translate-y-0.5 hover:shadow-[0_10px_30px_-12px_rgba(0,0,0,0.25)]">
      <Link href={`/produits/${p.slug}`} className="relative block aspect-square overflow-hidden bg-shop-bg">
        <Image
          src={p.image}
          alt={p.name}
          fill
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        />
        {badges.length > 0 && (
          <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
            {badges.map((b) => (
              <span key={b.label} className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide ${b.className}`}>
                {b.label}
              </span>
            ))}
          </div>
        )}
        {discount > 0 && (
          <span className="absolute bottom-2 left-2 rounded-md bg-shop-accent px-1.5 py-0.5 text-[0.7rem] font-extrabold text-white">
            -{discount}%
          </span>
        )}
      </Link>

      <button
        onClick={onToggleFavorite}
        aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-105"
      >
        <Heart size={15} className={isFavorite ? "fill-shop-accent text-shop-accent" : "text-shop-ink-soft"} />
      </button>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <Link href={`/produits/${p.slug}`} className="block">
          <h3 className="line-clamp-2 min-h-[2.6em] text-[0.82rem] font-medium leading-snug text-shop-ink transition-colors group-hover:text-shop-accent">
            {p.name}
          </h3>
        </Link>
        <CardStars slug={p.slug} />

        <div className="mt-auto flex items-end justify-between gap-2">
          <div className="flex flex-col leading-tight">
            <span className={"text-[1rem] font-extrabold " + (discount > 0 ? "text-shop-accent" : "text-shop-ink")}>
              {shop.format(unit)}
            </span>
            {discount > 0 && (
              <span className="text-[0.7rem] text-shop-muted line-through">{shop.format(compareAt ?? 0)}</span>
            )}
          </div>

          {p.hasOptions ? (
            <Link
              href={`/produits/${p.slug}`}
              className="shrink-0 rounded-full border border-shop-ink px-3 py-1.5 text-[0.68rem] font-bold text-shop-ink transition-colors hover:bg-shop-ink hover:text-white"
            >
              Choisir
            </Link>
          ) : (
            <button
              disabled={loading}
              onClick={onAdd}
              aria-label={`Ajouter ${p.name} au panier`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-shop-ink text-white transition-colors hover:bg-shop-accent disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" strokeWidth={2.5} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
