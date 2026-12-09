"use client";
import ShippingEstimate from "./ShippingEstimate";
import StickyBuyBar from "./StickyBuyBar";
import ProductGallery from "./ProductGallery";
import { usePrice } from "@/store/useCurrencyStore";
import { useState } from "react";
import Link from "next/link";
import { useFetch } from "@/hooks/useApi";
// Variante de useRouter qui affiche la barre de chargement pendant router.push/replace.
import { useRouter } from "nextjs-toploader/app";
import { Heart } from "lucide-react";
import { useCartStore } from "@/store/useCartStore";
import { useCustomerStore } from "@/store/useCustomerStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { toastMessage } from "@/utils/helper";
import { ContentLoader } from "@/common/components/ui/content-loader";
import NikeAddToCartButton from "./NikeAddToCartButton";

interface ProductOptionValue { id?: number; value: string; image?: string | null; }
interface ProductOption { id?: number; name: string; values: ProductOptionValue[]; }
interface ProductDetail {
  id: number; slug: string; name: string; subtitle: string; description: string;
  price: string; compareAt: string | null; badge: string | null; image: string; images: string[];
  category: string; stock: number; weight?: string | null; isNew: boolean; isBestSeller: boolean; isPreorder: boolean; options: ProductOption[];
}
interface Review { id: number; prenom: string; rating: number; body: string; createdAt: string; }

export default function ProductDetailContent({ slug }: { slug: string }) {
  const formatPrice = usePrice();
  const { data, isLoading } = useFetch<{ product: ProductDetail; reviews: Review[] }>("storefront-product", `/storefront/products/${slug}`);
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [activeImage, setActiveImage] = useState(0);
  const addToCart = useCartStore((s) => s.addToCart);
  const isAuthenticated = useCustomerStore((s) => !!s.customer);
  const toggleFavorite = useFavoritesStore((s) => s.toggle);

  const raw = data?.results?.[0] as unknown as { product: ProductDetail; reviews: Review[] } | undefined;
  const product = raw?.product;
  const reviews = raw?.reviews ?? [];

  const productId = product?.id;
  const isFavorite = useFavoritesStore((s) => (productId ? s.ids.includes(productId) : false));

  const onToggleFavorite = async () => {
    if (!productId) return;
    if (!isAuthenticated) {
      toastMessage("Connectez-vous pour ajouter aux favoris", "error");
      router.push("/compte");
      return;
    }
    try {
      const added = await toggleFavorite(productId);
      toastMessage(added ? "Ajouté aux favoris" : "Retiré des favoris", "success");
    } catch {
      toastMessage("Une erreur est survenue", "error");
    }
  };

  if (isLoading) return <ContentLoader />;

  if (!product) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-shop-muted">
        <div className="text-center">
          <p className="font-display font-extrabold tracking-tight text-xl">Produit introuvable</p>
          <Link href="/produits" className="mt-4 inline-block text-sm underline">← Retour</Link>
        </div>
      </div>
    );
  }

  const hasPromo = product.compareAt && Number(product.price) < Number(product.compareAt);
  const avgRating = reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  // Toutes les photos (principale, galerie, puis celles des couleurs), sans doublon.
  const gallery = [
    ...new Set([product.image, ...product.images, ...product.options.flatMap((o) => o.values.map((v) => v.image ?? ""))].filter(Boolean)),
  ];
  // Chaque choix (couleur, taille…) a toujours une valeur : la première par défaut,
  // pour qu'on ne puisse jamais ajouter au panier un produit sans choix.
  const chosen: Record<string, string> = Object.fromEntries(
    product.options
      .filter((o) => o.values.length > 0)
      .map((o) => [o.name, selectedOptions[o.name] ?? o.values[0].value]),
  );
  // Photo de la valeur choisie (ex. la couleur), pour la ligne du panier.
  const chosenImage =
    product.options.flatMap((o) => o.values.filter((v) => chosen[o.name] === v.value && v.image).map((v) => v.image!))[0] ?? product.image;
  const addChosen = () =>
    addToCart({ productId: product.id, slug: product.slug, name: product.name, subtitle: product.subtitle, image: chosenImage, price: Number(product.price), quantity, selectedOptions: chosen });
  const chooseOption = (name: string, value: string, image?: string | null) => {
    setSelectedOptions((prev) => ({ ...prev, [name]: value }));
    // La couleur choisie a sa photo : on l'affiche.
    const at = image ? gallery.indexOf(image) : -1;
    if (at >= 0) setActiveImage(at);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-12">
      <Link href="/produits" className="mb-6 inline-block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-shop-muted hover:text-shop-accent">← Retour aux produits</Link>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
        <ProductGallery images={gallery} alt={product.name} index={activeImage} onIndexChange={setActiveImage} badge={product.badge} />

        <div className="flex flex-col lg:py-8">
          {/* 1. Prix (comme nadirbeauty : prix puis achat, tout en haut) */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[1.7rem] font-extrabold text-shop-ink sm:text-[2rem]">{formatPrice(product.price)}</span>
              {hasPromo && <span className="text-[1.05rem] text-shop-muted line-through">{formatPrice(product.compareAt!)}</span>}
              {hasPromo && (
                <span className="self-center rounded-full bg-shop-accent px-2 py-0.5 text-[0.72rem] font-extrabold text-white">
                  -{Math.round((1 - Number(product.price) / Number(product.compareAt!)) * 100)} %
                </span>
              )}
            </div>
            <button
              onClick={onToggleFavorite}
              aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-shop-line transition-colors hover:border-shop-accent"
            >
              <Heart size={18} className={isFavorite ? "fill-shop-accent text-shop-accent" : "text-[#555]"} />
            </button>
          </div>

          {/* 2. Quantité + Ajouter au panier */}
          <div id="buy-row" className="mt-4 flex items-center gap-3">
            <div className="inline-flex shrink-0 items-center overflow-hidden rounded-full border border-shop-line bg-white">
              <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Diminuer" className="grid h-12 w-11 place-items-center text-shop-ink disabled:opacity-30" disabled={quantity <= 1}>
                −
              </button>
              <span className="w-8 text-center text-[0.95rem] font-bold tabular-nums">{quantity}</span>
              <button onClick={() => setQuantity((q) => q + 1)} aria-label="Augmenter" className="grid h-12 w-11 place-items-center text-shop-ink">
                +
              </button>
            </div>
            <NikeAddToCartButton label="Ajouter au panier" className="flex-1" onClick={addChosen} />
          </div>

          {product.stock > 0 ? (
            <p className="mt-3 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-green-700">En stock</p>
          ) : product.isPreorder ? (
            <p className="mt-3 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-shop-ink-soft">Disponible en précommande</p>
          ) : (
            <p className="mt-3 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-shop-accent">Rupture de stock</p>
          )}

          {/* 3. Nom, sous-titre, avis */}
          <span className="mt-6 text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-shop-muted">{product.category}</span>
          <h1 className="mt-2 font-display text-[1.8rem] font-extrabold leading-tight tracking-tight text-shop-ink sm:text-[2.2rem]">
            {product.name}
          </h1>
          {product.subtitle ? <p className="mt-1.5 text-[0.85rem] text-shop-muted">{product.subtitle}</p> : null}

          {reviews.length > 0 && (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-shop-deal">{"★".repeat(Math.round(avgRating))}<span className="text-shop-line">{"★".repeat(5 - Math.round(avgRating))}</span></span>
              <span className="text-[0.68rem] text-shop-muted">({reviews.length} avis)</span>
            </div>
          )}

          {/* 4. Choix (couleur, taille…) — le premier est présélectionné */}
          {product.options.map((opt) => (
            <div key={opt.name} className="mt-6">
              <p className="mb-3 text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-shop-ink">
                {opt.name}
                {chosen[opt.name] ? <span className="ml-1 normal-case tracking-normal text-shop-muted">: {chosen[opt.name]}</span> : null}
              </p>
              <div className="flex flex-wrap gap-2">
                {opt.values.map((val) => {
                  const selected = chosen[opt.name] === val.value;
                  return (
                    <button key={val.value} onClick={() => chooseOption(opt.name, val.value, val.image)} className={`rounded-full border px-4 py-2 text-[0.72rem] font-medium transition-all ${selected ? "border-shop-ink bg-shop-ink text-white" : "border-shop-line text-shop-ink-soft hover:border-shop-ink"}`}>
                      {val.value}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* 5. Description */}
          <p className="mt-7 whitespace-pre-line text-[0.9rem] leading-[1.8] text-shop-ink-soft">{product.description}</p>

          <ShippingEstimate />
        </div>
      </div>

      {reviews.length > 0 && (
        <section className="mt-20 border-t border-shop-line pt-14">
          <h2 className="font-display font-extrabold tracking-tight text-[1.7rem] text-shop-ink sm:text-[2rem]">
            Avis clients ({reviews.length})
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-lg border border-shop-line p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-shop-ink">{r.prenom}</span>
                  <span className="text-shop-deal text-sm">{"★".repeat(r.rating)}<span className="text-shop-line">{"★".repeat(5 - r.rating)}</span></span>
                </div>
                <p className="mt-3 text-[0.82rem] leading-relaxed text-shop-ink-soft">{r.body}</p>
                <p className="mt-3 text-[0.6rem] text-shop-muted">{new Date(r.createdAt).toLocaleDateString("fr-FR")}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <StickyBuyBar
        targetId="buy-row"
        quantity={quantity}
        onQuantity={setQuantity}
        total={formatPrice(Number(product.price) * quantity)}
        onAdd={addChosen}
      />
    </div>
  );
}