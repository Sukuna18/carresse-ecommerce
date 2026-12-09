"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { useFetch, useMutationApi, invalidateStorefront } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import {
  AdminPage,
  Badge,
  Btn,
  BtnLink,
  Empty,
  FilterChips,
  List,
  ListRow,
  Loading,
  Panel,
  SearchField,
  Thumb,
  money,
} from "@/common/components/admin/kit";
import { PRODUCTS_URL, type Product } from "./components/product-shared";

type StatusFilter = "all" | "visible" | "out" | "hidden";

function matchesStatus(product: Product, status: StatusFilter) {
  if (status === "visible") return !product.disabled;
  if (status === "hidden") return product.disabled;
  if (status === "out") return (product.stock ?? 0) <= 0;
  return true;
}

export default function AdminProducts() {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [collection, setCollection] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useFetch<Product>("admin-products", PRODUCTS_URL);
  const products = useMemo(() => data?.results ?? [], [data]);
  const detail = products.find((product) => product.id === detailId) ?? null;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    void invalidateStorefront(queryClient);
    queryClient.invalidateQueries({ queryKey: ["admin-product"] });
  };

  const { mutate: setVisibility, isPending: togglingVisibility } = useMutationApi<unknown, { id: number; disabled: boolean }>(
    (body) => ({ url: `/products/${body.id}`, data: { disabled: body.disabled } }),
    "PATCH",
    {
      onSuccess: (_data, variables) => {
        refresh();
        toastMessage(variables.disabled ? "Produit masqué" : "Produit visible sur le site", "success");
      },
    },
  );

  const { mutate: removeProduct, isPending: removing } = useMutationApi<unknown, { id: number }>(
    (body) => `/products/${body.id}`,
    "DELETE",
    {
      onSuccess: () => {
        refresh();
        setConfirmDelete(false);
        setDetailId(null);
        toastMessage("Produit supprimé", "success");
      },
    },
  );

  function closeDetail() {
    setDetailId(null);
    setConfirmDelete(false);
  }

  // Filtre par collection (équivalent du filtre « boutique » de la référence).
  const collectionOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const product of products) {
      for (const c of product.collections ?? []) {
        const entry = map.get(c.slug) ?? { label: c.name, count: 0 };
        entry.count += 1;
        map.set(c.slug, entry);
      }
    }
    return [
      { value: "all", label: "Toutes les collections", count: products.length },
      ...[...map.entries()].map(([value, { label, count }]) => ({ value, label, count })),
    ];
  }, [products]);

  const inCollection = useMemo(
    () => (collection === "all" ? products : products.filter((p) => p.collections?.some((c) => c.slug === collection))),
    [products, collection],
  );

  const statusCounts = useMemo(
    () => ({
      all: inCollection.length,
      visible: inCollection.filter((product) => matchesStatus(product, "visible")).length,
      out: inCollection.filter((product) => matchesStatus(product, "out")).length,
      hidden: inCollection.filter((product) => matchesStatus(product, "hidden")).length,
    }),
    [inCollection],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return inCollection.filter((product) => {
      if (!matchesStatus(product, status)) return false;
      if (!query) return true;
      return [product.name, product.slug, product.category].join(" ").toLowerCase().includes(query);
    });
  }, [inCollection, status, search]);

  const filtering = Boolean(search.trim()) || status !== "all" || collection !== "all";

  return (
    <AdminPage
      title="Produits"
      subtitle={`${products.length} produit${products.length > 1 ? "s" : ""}`}
      actions={
        <BtnLink href="/admin/produits/new" variant="primary">
          <Plus />
          <span className="sr-only sm:not-sr-only">Ajouter un produit</span>
        </BtnLink>
      }
    >
      <div className="flex flex-col gap-3">
        {collectionOptions.length > 1 ? (
          <FilterChips
            label="Filtrer par collection"
            value={collection}
            onChange={setCollection}
            options={collectionOptions}
            variant="brand"
          />
        ) : null}
        <FilterChips
          label="Filtrer les produits"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: "Tous", count: statusCounts.all },
            { value: "visible", label: "Visibles", count: statusCounts.visible },
            { value: "out", label: "En rupture", count: statusCounts.out },
            { value: "hidden", label: "Masqués", count: statusCounts.hidden },
          ]}
        />
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un produit" />

        {isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty
            title={filtering ? "Aucun produit ici" : "Aucun produit pour le moment"}
            description={filtering ? "Essaie un autre filtre ou une autre recherche." : "Ajoute ton premier produit pour l'afficher sur le site."}
            action={
              filtering ? null : (
                <BtnLink href="/admin/produits/new" variant="primary">
                  <Plus />
                  Ajouter un produit
                </BtnLink>
              )
            }
          />
        ) : (
          <List>
            {filtered.map((product) => {
              const stock = product.stock ?? 0;
              return (
                <ListRow
                  key={product.id}
                  onClick={() => setDetailId(product.id)}
                  leading={<Thumb src={product.image || product.images?.[0]} alt={product.name} />}
                  title={product.name}
                  meta={
                    <span className="min-w-0 truncate">
                      {product.category} · {money(product.price)} ·{" "}
                      {stock > 0 ? `${stock} en stock` : <span className="font-semibold text-[#B91C1C]">Rupture</span>}
                    </span>
                  }
                  trailing={<Badge tone={product.disabled ? "gray" : "green"}>{product.disabled ? "Masqué" : "Visible"}</Badge>}
                />
              );
            })}
          </List>
        )}
      </div>

      <Panel
        open={Boolean(detail)}
        onClose={closeDetail}
        title={confirmDelete ? "Supprimer ce produit ?" : "Détails du produit"}
        footer={
          detail ? (
            confirmDelete ? (
              <>
                <Btn block onClick={() => setConfirmDelete(false)}>
                  Retour
                </Btn>
                <Btn
                  block
                  variant="primary"
                  className="bg-[#B91C1C] hover:bg-[#991B1B] hover:shadow-none"
                  loading={removing}
                  onClick={() => removeProduct({ id: detail.id })}
                >
                  Oui, supprimer
                </Btn>
              </>
            ) : (
              <BtnLink href={`/admin/produits/${detail.id}`} variant="primary" block>
                <Pencil />
                Modifier
              </BtnLink>
            )
          ) : null
        }
      >
        {detail ? (
          confirmDelete ? (
            <p className="text-[0.95rem] text-[#57534E]">
              « {detail.name} » sera définitivement supprimé du site et de l&apos;admin. Les anciennes commandes restent intactes.
              Cette action est irréversible.
            </p>
          ) : (
            <ProductDetail
              product={detail}
              togglingVisibility={togglingVisibility}
              onToggleVisibility={() => setVisibility({ id: detail.id, disabled: !detail.disabled })}
              onDelete={() => setConfirmDelete(true)}
            />
          )
        ) : null}
      </Panel>
    </AdminPage>
  );
}

function ProductDetail({
  product,
  togglingVisibility,
  onToggleVisibility,
  onDelete,
}: {
  product: Product;
  togglingVisibility: boolean;
  onToggleVisibility: () => void;
  onDelete: () => void;
}) {
  const stock = product.stock ?? 0;
  const photos = [product.image, ...(product.images ?? [])].filter(Boolean);
  const options = (product.options ?? []).filter((option) => option.values.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {photos.length > 0 ? (
        <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {photos.map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${src}-${index}`}
              src={src}
              alt={index === 0 ? product.name : ""}
              className="aspect-square w-[70%] max-w-[260px] shrink-0 snap-start rounded-2xl border border-[#EFE9E5] bg-[#F3EEEB] object-cover"
            />
          ))}
        </div>
      ) : null}

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={product.disabled ? "gray" : "green"}>{product.disabled ? "Masqué" : "Visible"}</Badge>
          {product.isNew ? <Badge tone="brand">Nouveau</Badge> : null}
          {product.isBestSeller ? <Badge tone="brand">Best-seller</Badge> : null}
          {product.isPreorder ? <Badge tone="blue">Précommande</Badge> : null}
        </div>
        <h3 className="mt-2 font-[family-name:var(--font-display)] text-[1.35rem] font-semibold leading-tight text-[#1C1917]">
          {product.name}
        </h3>
        {product.subtitle ? <p className="mt-1 text-[0.95rem] font-semibold text-[#57534E]">{product.subtitle}</p> : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-[#ECE7E3] bg-white p-3">
          <p className="text-[0.74rem] font-bold text-[#78716C]">Prix</p>
          <p className="mt-1 text-[0.95rem] font-extrabold">{money(product.price)}</p>
          {product.compareAt ? <p className="text-[0.76rem] text-[#A8A29E] line-through">{money(product.compareAt)}</p> : null}
        </div>
        <div className="rounded-2xl border border-[#ECE7E3] bg-white p-3">
          <p className="text-[0.74rem] font-bold text-[#78716C]">Stock</p>
          <p className={stock > 0 ? "mt-1 text-[0.95rem] font-extrabold" : "mt-1 text-[0.95rem] font-extrabold text-[#B91C1C]"}>
            {stock > 0 ? stock : "Rupture"}
          </p>
        </div>
        <div className="rounded-2xl border border-[#ECE7E3] bg-white p-3">
          <p className="text-[0.74rem] font-bold text-[#78716C]">Catégorie</p>
          <p className="mt-1 truncate text-[0.86rem] font-bold">{product.category}</p>
        </div>
      </div>

      {product.collections && product.collections.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {product.collections.map((c) => (
            <Badge key={c.id} tone="gray">
              {c.name}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="rounded-2xl border border-[#ECE7E3] bg-white p-4">
        <p className="mb-1.5 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Description</p>
        {product.description ? (
          <p className="whitespace-pre-line text-[0.92rem] leading-relaxed text-[#44403C]">{product.description}</p>
        ) : (
          <p className="text-[0.88rem] italic text-[#A8A29E]">Pas encore de description.</p>
        )}
      </div>

      {options.length > 0 ? (
        <div className="rounded-2xl border border-[#ECE7E3] bg-white p-4">
          {options.map((option) => (
            <div key={option.id ?? option.name} className="mb-3 last:mb-0">
              <p className="mb-2 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">{option.name}</p>
              <div className="flex flex-wrap gap-2">
                {option.values.map((value) => (
                  <span
                    key={value.id ?? value.value}
                    className="inline-flex items-center gap-2 rounded-full border border-[#EFE9E5] bg-[#FCFAF9] py-1 pl-1 pr-3 text-[0.84rem] font-semibold"
                  >
                    {value.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={value.image} alt="" className="h-7 w-7 rounded-full object-cover" />
                    ) : (
                      <span className="h-7 w-7 rounded-full bg-[#EFE9E5]" />
                    )}
                    {value.value}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Btn loading={togglingVisibility} onClick={onToggleVisibility}>
          {product.disabled ? <Eye /> : <EyeOff />}
          {product.disabled ? "Rendre visible sur le site" : "Masquer du site"}
        </Btn>
        <Btn variant="danger" onClick={onDelete}>
          <Trash2 />
          Supprimer le produit
        </Btn>
      </div>
    </div>
  );
}
