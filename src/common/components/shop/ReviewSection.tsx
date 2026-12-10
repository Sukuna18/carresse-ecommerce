"use client";

/**
 * Avis clients de la fiche produit (repris de nadirbeauty) : note moyenne, liste des avis
 * publiés avec leurs photos, et formulaire « Laisser un avis » (note, prénom, texte,
 * jusqu'à 4 photos). Un nouvel avis attend la validation dans Admin → Avis.
 * CardStars : la note moyenne sur les cartes produit (une seule requête pour tout le site).
 */
import { useState } from "react";
import { Camera, Loader2, Star, X } from "lucide-react";
import { useFetchOne, useMutationApi } from "@/hooks/useApi";
import { useSampleName } from "@/lib/sample-name";
import { cn } from "@/lib/utils";

export type ProductReview = { id: number; prenom: string; rating: number; body: string; photos?: unknown; createdAt: string };

const MAX_PHOTOS = 4;
const MAX_BODY = 600;
const RATING_LABELS = ["", "Mauvais", "Moyen", "Bien", "Très bien", "Excellent !"];

type Summary = Record<string, { avg: number; total: number }>;

/** Note moyenne et nombre d'avis publiés de chaque produit. */
export function useReviewSummary() {
  return useFetchOne<Summary>("reviews-summary", "/storefront/reviews/summary");
}

function photosOf(review: ProductReview) {
  return Array.isArray(review.photos) ? (review.photos.filter((p) => typeof p === "string") as string[]) : [];
}

export function Stars({
  value,
  onChange,
  size = "md",
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const [hovered, setHovered] = useState(0);
  const sizes = { xs: "h-2.5 w-2.5", sm: "h-3.5 w-3.5", md: "h-5 w-5", lg: "h-8 w-8" };
  const shown = hovered || value;
  const icon = (i: number) => (
    <Star className={cn(sizes[size], i <= shown ? "fill-shop-deal text-shop-deal" : "fill-shop-line text-shop-line")} strokeWidth={1.5} />
  );

  if (!onChange) {
    return (
      <span className="flex gap-[1px]" role="img" aria-label={`${value} sur 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i}>{icon(i)}</span>
        ))}
      </span>
    );
  }
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Votre note">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} étoile${i > 1 ? "s" : ""}`}
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(0)}
          onClick={() => onChange(i)}
          className="transition-transform hover:scale-110"
        >
          {icon(i)}
        </button>
      ))}
    </div>
  );
}

/** Étoiles et note moyenne sous le nom d'un produit (rien s'il n'a pas encore d'avis). */
export function CardStars({ slug }: { slug: string }) {
  const { data } = useReviewSummary();
  const info = data?.[slug];
  if (!info || info.total === 0) return null;
  return (
    <div className="flex items-center gap-1">
      <Stars value={Math.round(info.avg)} size="xs" />
      <span className="text-[0.62rem] font-semibold tabular-nums text-shop-muted">
        {info.avg.toFixed(1)} <span className="font-normal">({info.total})</span>
      </span>
    </div>
  );
}

function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4" onClick={onClose} role="dialog" aria-modal="true">
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer"
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+1rem)] flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
      >
        <X className="h-5 w-5" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Photo de l'avis" className="max-h-[85vh] max-w-full rounded-lg object-contain" />
    </div>
  );
}

function ReviewCard({ review }: { review: ProductReview }) {
  const [open, setOpen] = useState<string | null>(null);
  const photos = photosOf(review);
  return (
    <div className="rounded-lg border border-shop-line p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-shop-accent-soft text-[0.75rem] font-bold text-shop-accent">
            {review.prenom[0]?.toUpperCase() ?? "?"}
          </span>
          <span className="truncate text-sm font-medium text-shop-ink">{review.prenom}</span>
        </div>
        <Stars value={review.rating} size="sm" />
      </div>
      <p className="mt-3 whitespace-pre-line text-[0.82rem] leading-relaxed text-shop-ink-soft">{review.body}</p>
      {photos.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {photos.map((url) => (
            <button
              key={url}
              type="button"
              onClick={() => setOpen(url)}
              aria-label="Agrandir la photo"
              className="h-16 w-16 overflow-hidden rounded-md bg-shop-bg transition-opacity hover:opacity-90"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-[0.6rem] text-shop-muted">
        {new Date(review.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
      </p>
      {open && <Lightbox url={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

const fieldClass =
  "w-full rounded-md border border-shop-line bg-white px-3.5 text-[0.88rem] text-shop-ink placeholder:text-shop-muted/60 focus:border-shop-ink focus:outline-none";

function ReviewForm({ productSlug, onClose }: { productSlug: string; onClose: () => void }) {
  const sample = useSampleName();
  const [prenom, setPrenom] = useState("");
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [sent, setSent] = useState(false);

  const { mutateAsync: uploadPhoto, isPending: uploading } = useMutationApi<{ url: string }, FormData>("/storefront/reviews/upload", "POST");
  const { mutate: send, isPending: sending } = useMutationApi<{ ok: boolean }, unknown>("/storefront/reviews", "POST", {
    onSuccess: () => setSent(true),
  });

  const addPhoto = async (file: File) => {
    if (photos.length >= MAX_PHOTOS) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const { url } = await uploadPhoto(form);
      if (url) setPhotos((list) => [...list, url].slice(0, MAX_PHOTOS));
    } catch {
      // message d'erreur déjà affiché
    }
  };

  const ready = rating > 0 && prenom.trim() !== "" && body.trim() !== "";
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || sending || uploading) return;
    send({ productSlug, prenom, rating, body, photos });
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-lg border border-shop-line bg-shop-bg p-6 text-center">
        <span className="text-[2rem]" aria-hidden>🙏</span>
        <p className="text-[0.95rem] font-bold text-shop-ink">Merci pour votre avis !</p>
        <p className="text-[0.8rem] text-shop-muted">Il sera visible après validation.</p>
        <button type="button" onClick={onClose} className="mt-2 text-[0.8rem] font-semibold text-shop-ink underline underline-offset-4">
          Fermer
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-shop-line p-5">
      <div>
        <p className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-shop-ink">Votre note *</p>
        <Stars value={rating} onChange={setRating} size="lg" />
        <p className="mt-1 min-h-[1.1em] text-[0.72rem] text-shop-muted">{RATING_LABELS[rating]}</p>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-shop-ink">Prénom *</span>
        <input
          value={prenom}
          onChange={(e) => setPrenom(e.target.value)}
          placeholder={sample.prenom}
          maxLength={40}
          autoComplete="given-name"
          className={cn(fieldClass, "h-11")}
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-shop-ink">Votre avis *</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Partagez votre expérience avec ce produit…"
          maxLength={MAX_BODY}
          rows={4}
          className={cn(fieldClass, "resize-none py-3")}
        />
        <span className="mt-0.5 block text-right text-[0.68rem] text-shop-muted">
          {body.length}/{MAX_BODY}
        </span>
      </label>

      <div>
        <p className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-shop-ink">
          Photos <span className="font-normal normal-case tracking-normal text-shop-muted">(facultatif, {MAX_PHOTOS} maximum)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {photos.map((url, i) => (
            <div key={url} className="relative h-16 w-16 overflow-hidden rounded-md bg-shop-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((list) => list.filter((p) => p !== url))}
                aria-label={`Retirer la photo ${i + 1}`}
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label
              className={cn(
                "flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed text-shop-muted transition-colors",
                uploading ? "border-shop-line bg-shop-bg" : "border-shop-line hover:border-shop-ink hover:text-shop-ink",
              )}
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void addPhoto(file);
                  e.target.value = "";
                }}
              />
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  <span className="mt-0.5 text-[0.56rem] font-semibold">Ajouter</span>
                </>
              )}
            </label>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={!ready || sending || uploading}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-shop-ink text-[0.8rem] font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-shop-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        {sending && <Loader2 className="h-4 w-4 animate-spin" />}
        {sending ? "Envoi…" : "Publier mon avis"}
      </button>
    </form>
  );
}

/** Section « Avis clients » de la fiche produit. */
export default function ReviewSection({ productSlug, reviews }: { productSlug: string; reviews: ProductReview[] }) {
  const [showForm, setShowForm] = useState(false);
  const total = reviews.length;
  const avg = total > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : null;

  return (
    <section id="avis" className="mt-20 scroll-mt-24 border-t border-shop-line pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[1.7rem] font-extrabold tracking-tight text-shop-ink sm:text-[2rem]">
            Avis clients{total > 0 ? ` (${total})` : ""}
          </h2>
          {avg !== null && (
            <div className="mt-2 flex items-center gap-2">
              <Stars value={Math.round(avg)} size="sm" />
              <span className="text-[0.8rem] font-semibold text-shop-ink-soft">{avg.toFixed(1)} / 5</span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-full border border-shop-ink px-5 py-2.5 text-[0.72rem] font-bold uppercase tracking-[0.08em] text-shop-ink transition-colors hover:bg-shop-ink hover:text-white"
        >
          {showForm ? "Annuler" : "Laisser un avis"}
        </button>
      </div>

      {showForm && (
        <div className="mt-6 max-w-xl">
          <ReviewForm productSlug={productSlug} onClose={() => setShowForm(false)} />
        </div>
      )}

      {total === 0 ? (
        !showForm && (
          <div className="mt-6 text-[0.85rem] text-shop-muted">
            Aucun avis pour l&apos;instant.{" "}
            <button type="button" onClick={() => setShowForm(true)} className="font-semibold text-shop-ink underline underline-offset-4">
              Soyez la première à donner le vôtre
            </button>
          </div>
        )
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {reviews.map((r) => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </div>
      )}
    </section>
  );
}
