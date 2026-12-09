"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus, Star } from "lucide-react";
import { useFetch, useMutationApi, invalidateStorefront } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { collectionSchema } from "@/validations/adminSchema";
import {
  AdminPage,
  Badge,
  Btn,
  Empty,
  Field,
  FilterChips,
  Loading,
  Panel,
  SearchField,
  Section,
  Stepper,
  SwitchRow,
  TextArea,
  TextInput,
  Thumb,
} from "@/common/components/admin/kit";
import { EditorFooter, ImageField, slugify, validate, type FieldErrors } from "./editor-parts";

type Collection = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  image: string;
  productCategory: string | null;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
};

type ProductLite = {
  id: number;
  name: string;
  image: string;
  disabled: boolean;
  category: string;
  collections: { id: number }[];
};

type Draft = {
  name: string;
  slug: string;
  description: string;
  image: string;
  productCategory: string;
  featured: boolean;
  sortOrder: number;
};

type Tab = "all" | "featured" | "empty";

/** Même clé que l'ancienne page : les autres écrans qui invalident "collections" restent synchronisés. */
const QUERY_KEY = "collections";

function toDraft(collection: Collection): Draft {
  return {
    name: collection.name,
    slug: collection.slug,
    description: collection.description ?? "",
    image: collection.image,
    productCategory: collection.productCategory ?? "",
    featured: collection.featured,
    sortOrder: collection.sortOrder,
  };
}

export default function CollectionsAdmin() {
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Collection | "new" | null>(null);

  const { data, isLoading } = useFetch<Collection>(QUERY_KEY, "/collections");
  const collections = useMemo(() => data?.results ?? [], [data]);
  const { data: productsData } = useFetch<ProductLite>("admin-products-lite", "/products?limit=1000");
  const products = useMemo(() => productsData?.results ?? [], [productsData]);

  const productsByCollection = useMemo(() => {
    const map = new Map<number, ProductLite[]>();
    for (const product of products) {
      for (const c of product.collections ?? []) {
        const list = map.get(c.id) ?? [];
        list.push(product);
        map.set(c.id, list);
      }
    }
    return map;
  }, [products]);

  const countOf = (collection: Collection) => productsByCollection.get(collection.id)?.length ?? 0;

  const counts = useMemo(
    () => ({
      all: collections.length,
      featured: collections.filter((c) => c.featured).length,
      empty: collections.filter((c) => !(productsByCollection.get(c.id)?.length ?? 0)).length,
    }),
    [collections, productsByCollection],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return collections
      .filter((c) => (tab === "featured" ? c.featured : tab === "empty" ? !(productsByCollection.get(c.id)?.length ?? 0) : true))
      .filter((c) =>
        !query ? true : [c.name, c.slug, c.productCategory ?? "", c.description ?? ""].join(" ").toLowerCase().includes(query),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  }, [collections, tab, search, productsByCollection]);

  return (
    <AdminPage
      title="Collections"
      subtitle={`${collections.length} collection${collections.length > 1 ? "s" : ""}`}
      actions={
        <Btn variant="primary" onClick={() => setEditing("new")}>
          <Plus />
          Ajouter
        </Btn>
      }
    >
      <div className="flex flex-col gap-3">
        <FilterChips
          label="Filtrer les collections"
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: "Toutes", count: counts.all },
            { value: "featured", label: "À la une", count: counts.featured },
            { value: "empty", label: "Sans produit", count: counts.empty },
          ]}
        />
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher une collection" />

        {isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty
            title={search || tab !== "all" ? "Aucune collection ici" : "Aucune collection pour le moment"}
            description={
              search || tab !== "all"
                ? "Essayez un autre filtre ou une autre recherche."
                : "Les collections regroupent vos produits par thème dans la boutique."
            }
            action={
              <Btn variant="primary" onClick={() => setEditing("new")}>
                <Plus />
                Ajouter une collection
              </Btn>
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((collection) => {
              const count = countOf(collection);
              return (
                <li key={collection.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(collection)}
                    className="group flex h-full w-full flex-col overflow-hidden rounded-[18px] border border-[#ECE7E3] bg-white text-left transition hover:border-[#D6CCC6] hover:shadow-[0_10px_28px_rgba(28,25,23,0.08)] active:scale-[0.99]"
                  >
                    <span className="relative block aspect-[4/3] w-full overflow-hidden bg-[#F3EEEB]">
                      {collection.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={collection.image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      ) : null}
                      {collection.featured ? (
                        <Badge tone="amber" className="absolute left-2 top-2 gap-1 shadow-sm">
                          <Star className="h-3 w-3 fill-current" />À la une
                        </Badge>
                      ) : null}
                    </span>
                    <span className="flex flex-1 flex-col gap-0.5 p-3">
                      <span className="line-clamp-2 text-[0.95rem] font-bold leading-snug text-[#1C1917]">{collection.name}</span>
                      <span className="truncate font-mono text-[0.74rem] text-[#78716C]">/{collection.slug}</span>
                      <span className="mt-auto pt-1.5 text-[0.78rem] font-semibold text-[#57534E]">
                        {count} produit{count > 1 ? "s" : ""}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editing ? (
        <CollectionEditor
          key={editing === "new" ? "new" : editing.id}
          collection={editing === "new" ? null : editing}
          nextSortOrder={collections.reduce((max, c) => Math.max(max, c.sortOrder + 1), 0)}
          linkedProducts={editing === "new" ? [] : productsByCollection.get(editing.id) ?? []}
          categories={[...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"))}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </AdminPage>
  );
}

/* ─── Éditeur ─────────────────────────────────────────────────────────────── */

function CollectionEditor({
  collection,
  nextSortOrder,
  linkedProducts,
  categories,
  onClose,
}: {
  collection: Collection | null;
  nextSortOrder: number;
  linkedProducts: ProductLite[];
  categories: string[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isNew = collection === null;
  const [draft, setDraft] = useState<Draft>(() =>
    collection
      ? toDraft(collection)
      : { name: "", slug: "", description: "", image: "", productCategory: "", featured: false, sortOrder: nextSortOrder },
  );
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
    // Vitrine (accueil, listes, fiches) à jour tout de suite dans la même session.
    void invalidateStorefront(queryClient);
  };

  const { mutate: save, isPending: saving } = useMutationApi<Collection, Record<string, unknown>>(
    (data) => (isNew ? { url: "/collections", data } : { url: `/collections/${collection.id}`, data }),
    isNew ? "POST" : "PATCH",
    {
      onSuccess: () => {
        invalidate();
        toastMessage(isNew ? "Collection créée" : "Collection enregistrée", "success");
        onClose();
      },
    },
  );

  const { mutate: remove, isPending: deleting } = useMutationApi<unknown, void>(
    () => ({ url: `/collections/${collection?.id}` }),
    "DELETE",
    {
      onSuccess: () => {
        invalidate();
        toastMessage("Collection supprimée", "success");
        onClose();
      },
    },
  );

  function submit() {
    const values = {
      ...draft,
      name: draft.name.trim(),
      slug: draft.slug.trim().replace(/^-+|-+$/g, "") || slugify(draft.name),
      description: draft.description.trim() || null,
      productCategory: draft.productCategory.trim() || null,
    };
    const result = validate(collectionSchema, values);
    if (result.errors) {
      setErrors(result.errors);
      if (result.errors.slug || result.errors.productCategory) setAdvancedOpen(true);
      return;
    }
    save(result.data as Record<string, unknown>);
  }

  return (
    <Panel
      open
      onClose={onClose}
      title={isNew ? "Nouvelle collection" : draft.name || "Collection"}
      footer={
        <EditorFooter
          isNew={isNew}
          saving={saving}
          deleting={deleting}
          onSave={submit}
          onCancel={onClose}
          onDelete={() => remove()}
          deleteLabel="Supprimer la collection"
        />
      }
    >
      <div className="flex flex-col gap-4">
        <ImageField value={draft.image} onChange={(url) => set("image", url)} error={errors.image} />

        <Section>
          <div className="flex flex-col gap-4">
            <Field label="Nom" error={errors.name}>
              <TextInput
                value={draft.name}
                onChange={(event) => {
                  const name = event.target.value;
                  setDraft((current) => ({ ...current, name, ...(slugTouched ? {} : { slug: slugify(name) }) }));
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                }}
                placeholder="Ex. Soins visage"
                autoFocus={isNew}
              />
            </Field>
            <Field label="Description" hint="Facultatif — affichée sur la page de la collection.">
              <TextArea
                value={draft.description}
                onChange={(event) => set("description", event.target.value)}
                placeholder="Quelques mots pour présenter la collection"
              />
            </Field>
          </div>
        </Section>

        <Section
          title={`Produits · ${linkedProducts.length}`}
          action={
            <Link href="/admin/produits" className="text-[0.82rem] font-semibold text-shop-accent hover:underline">
              Gérer
            </Link>
          }
        >
          {linkedProducts.length === 0 ? (
            <p className="text-[0.86rem] text-[#78716C]">
              {isNew
                ? "Créez la collection, puis ajoutez-la à vos produits depuis leur fiche."
                : "Aucun produit pour l'instant. Ajoutez cette collection depuis la fiche d'un produit."}
            </p>
          ) : (
            <ul className="-mx-1 flex flex-col">
              {linkedProducts.slice(0, 8).map((product) => (
                <li key={product.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                  <Thumb src={product.image} />
                  <span className="min-w-0 flex-1 truncate text-[0.9rem] font-semibold text-[#1C1917]">{product.name}</span>
                  {product.disabled ? <Badge>Masqué</Badge> : null}
                </li>
              ))}
              {linkedProducts.length > 8 ? (
                <li className="px-1 pt-1 text-[0.8rem] text-[#78716C]">+ {linkedProducts.length - 8} autre(s)</li>
              ) : null}
            </ul>
          )}
        </Section>

        <Section title="Affichage">
          <SwitchRow
            label="À la une"
            hint="Mise en avant sur la page d'accueil de la boutique."
            checked={draft.featured}
            onChange={(checked) => set("featured", checked)}
          />
          <div className="mt-2 flex min-h-12 items-center justify-between gap-3 border-t border-[#F1ECE8] pt-3">
            <span className="min-w-0">
              <span className="block text-[0.92rem] font-semibold text-[#1C1917]">Position</span>
              <span className="block text-[0.78rem] text-[#78716C]">Plus petit = affichée en premier</span>
            </span>
            <Stepper value={draft.sortOrder} onChange={(value) => set("sortOrder", value)} />
          </div>
        </Section>

        <div className="rounded-[18px] border border-[#ECE7E3] bg-white">
          <button
            type="button"
            onClick={() => setAdvancedOpen((open) => !open)}
            aria-expanded={advancedOpen}
            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-[0.88rem] font-bold text-[#57534E]"
          >
            Options avancées
            <ChevronDown className={advancedOpen ? "h-4 w-4 rotate-180 transition" : "h-4 w-4 transition"} />
          </button>
          {advancedOpen ? (
            <div className="flex flex-col gap-4 border-t border-[#F1ECE8] p-4">
              <Field label="Identifiant (slug)" error={errors.slug} hint="Utilisé dans l'adresse /collections/… Lettres, chiffres et tirets.">
                <TextInput
                  value={draft.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    set("slug", event.target.value.replace(/\s+/g, "-").replace(/[^A-Za-z0-9À-ÿ-]/g, ""));
                  }}
                  placeholder="soins-visage"
                  autoCapitalize="none"
                  className="font-mono text-[0.88rem]"
                />
              </Field>
              <Field label="Catégorie produit" hint="Facultatif — libellé de catégorie associé à la collection.">
                <TextInput
                  value={draft.productCategory}
                  onChange={(event) => set("productCategory", event.target.value)}
                  placeholder="ex. Nouveautés"
                  list="collection-categories"
                />
              </Field>
              <datalist id="collection-categories">
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
