"use client";

import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, EyeOff, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFetch, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { AdminPage, Badge, Btn, Empty, FilterChips, Loading, Panel, shortDate } from "@/common/components/admin/kit";

type Review = {
  id: number;
  productSlug: string;
  prenom: string;
  rating: number;
  body: string;
  photos: unknown;
  approved: boolean;
  createdAt: string;
};

type ProductLite = { id: number; slug: string; name: string; image: string };

type Filter = "pending" | "approved" | "all";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${rating} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("h-4 w-4", i <= rating ? "fill-[#D4A017] text-[#D4A017]" : "fill-[#E7E1DC] text-[#E7E1DC]")} />
      ))}
    </span>
  );
}

export default function AdminReviews() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("pending");
  const [toDelete, setToDelete] = useState<Review | null>(null);

  const { data, isLoading } = useFetch<Review>("reviews", "/reviews");
  const reviews = useMemo(() => data?.results ?? [], [data]);

  // Nom et image du produit, retrouvés par slug.
  const { data: productsData } = useFetch<ProductLite>("storefront-products", "/storefront/products");
  const products = useMemo(() => {
    const map = new Map<string, ProductLite>();
    for (const product of productsData?.results ?? []) map.set(product.slug, product);
    return map;
  }, [productsData]);

  const counts = useMemo(() => {
    const approved = reviews.filter((review) => review.approved).length;
    return { all: reviews.length, approved, pending: reviews.length - approved };
  }, [reviews]);

  const visible = useMemo(
    () => reviews.filter((review) => (filter === "all" ? true : filter === "approved" ? review.approved : !review.approved)),
    [reviews, filter],
  );

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["reviews"] });
    // Les avis approuvés s'affichent sur la fiche produit.
    void queryClient.invalidateQueries({ queryKey: ["storefront-product"] });
    void queryClient.invalidateQueries({ queryKey: ["reviews-summary"] });
  };

  const { mutate: updateReview, isPending: updating, variables: updatingVars } = useMutationApi<Review, { id: number; approved: boolean }>(
    (d) => ({ url: `/reviews/${d.id}`, data: { approved: d.approved } }),
    "PATCH",
    {
      onSuccess: (_data, vars) => {
        refresh();
        toastMessage(vars.approved ? "Avis publié" : "Avis masqué", "success");
      },
    },
  );

  const { mutate: deleteReview, isPending: deleting } = useMutationApi<unknown, { id: number }>((d) => `/reviews/${d.id}`, "DELETE", {
    onSuccess: () => {
      refresh();
      setToDelete(null);
      toastMessage("Avis supprimé", "success");
    },
  });

  const closeDelete = useCallback(() => setToDelete(null), []);

  return (
    <AdminPage
      title="Avis clients"
      subtitle={counts.pending > 0 ? `${counts.pending} en attente de validation` : "Tous les avis sont traités"}
      width="narrow"
    >
      <div className="flex flex-col gap-3">
        <FilterChips
          label="Filtrer les avis"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "pending", label: "En attente", count: counts.pending },
            { value: "approved", label: "Publiés", count: counts.approved },
            { value: "all", label: "Tous", count: counts.all },
          ]}
        />

        {isLoading ? (
          <Loading />
        ) : visible.length === 0 ? (
          <Empty
            title={filter === "pending" ? "Aucun avis en attente" : "Aucun avis"}
            description={filter === "pending" ? "Les nouveaux avis apparaîtront ici avant d'être publiés." : "Les avis de vos clients apparaîtront ici."}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {visible.map((review) => {
              const photos = Array.isArray(review.photos) ? (review.photos as string[]) : [];
              const product = products.get(review.productSlug);
              const busy = updating && updatingVars?.id === review.id;
              return (
                <li key={review.id} className="rounded-[18px] border border-[#ECE7E3] bg-white p-4 md:p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FDECE9] font-[family-name:var(--font-display)] text-[1rem] font-bold text-shop-accent">
                      {review.prenom[0]?.toUpperCase() ?? "?"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-[0.95rem] font-bold text-[#1C1917]">{review.prenom}</span>
                        <Badge tone={review.approved ? "green" : "amber"}>{review.approved ? "Publié" : "En attente"}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] text-[#78716C]">
                        <Stars rating={review.rating} />
                        <span>{shortDate(review.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-[0.92rem] leading-relaxed text-[#292524]">{review.body}</p>

                  {photos.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {photos.map((url, i) => (
                        <a key={i} href={url} target="_blank" rel="noreferrer" className="h-16 w-16 overflow-hidden rounded-xl border border-[#EFE9E5] bg-[#F3EEEB]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  ) : null}

                  <a
                    href={`/produits/${review.productSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 flex items-center gap-2.5 rounded-xl bg-[#F6F4F2] px-3 py-2 hover:bg-[#EFE9E5]"
                  >
                    {product?.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.image} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                    ) : null}
                    <span className="min-w-0 truncate text-[0.82rem] font-semibold text-[#57534E]">{product?.name ?? review.productSlug}</span>
                  </a>

                  <div className="mt-3 flex gap-2 border-t border-[#F1ECE8] pt-3">
                    {review.approved ? (
                      <Btn className="flex-1 min-[520px]:flex-none" loading={busy} onClick={() => updateReview({ id: review.id, approved: false })}>
                        {!busy ? <EyeOff /> : null}
                        Masquer
                      </Btn>
                    ) : (
                      <Btn variant="green" className="flex-1 min-[520px]:flex-none" loading={busy} onClick={() => updateReview({ id: review.id, approved: true })}>
                        {!busy ? <Check /> : null}
                        Publier
                      </Btn>
                    )}
                    <Btn variant="danger" onClick={() => setToDelete(review)} aria-label={`Supprimer l'avis de ${review.prenom}`}>
                      <Trash2 />
                      <span className="hidden min-[400px]:inline">Supprimer</span>
                    </Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Panel
        open={!!toDelete}
        onClose={closeDelete}
        title="Supprimer cet avis ?"
        footer={
          <>
            <Btn className="flex-1" onClick={closeDelete}>
              Annuler
            </Btn>
            <Btn
              variant="dark"
              className="flex-1 bg-[#B91C1C] hover:bg-[#991B1B]"
              loading={deleting}
              onClick={() => toDelete && deleteReview({ id: toDelete.id })}
            >
              Supprimer
            </Btn>
          </>
        }
      >
        <p className="text-[0.95rem] leading-relaxed text-[#44403C]">
          L&apos;avis de <span className="font-bold text-[#1C1917]">{toDelete?.prenom}</span> sera supprimé définitivement.
        </p>
        <p className="mt-2 text-[0.84rem] text-[#78716C]">Pour simplement le retirer du site, utilisez « Masquer ».</p>
      </Panel>
    </AdminPage>
  );
}
