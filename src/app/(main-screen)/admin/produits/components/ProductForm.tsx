"use client";
import { BRAND } from "@/config/brand";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Check, ChevronDown, ImagePlus, Loader2, Plus, Star, Trash2, X } from "lucide-react";
import { useFetch, useFetchOne, useMutationApi, invalidateStorefront } from "@/hooks/useApi";
import { productPriceIn } from "@/lib/currency";
import { toastMessage } from "@/utils/helper";
import { PRODUCT_CATEGORIES } from "@/common/constants";
import { productSchema } from "@/validations/adminSchema";
import { cn } from "@/lib/utils";
import {
  AdminPage,
  Badge,
  Btn,
  Field,
  Panel,
  SaveBar,
  Section,
  Segmented,
  Select,
  Stepper,
  SwitchRow,
  TextArea,
  TextInput,
  TwoColumns,
} from "@/common/components/admin/kit";
import type { Product } from "./product-shared";

/* ─── Constants & helpers ─────────────────────────────────────────────────── */

const OPTION_SUGGESTIONS = ["Couleur", "Taille", "Teinte", "Pointure", "Matière"];

interface CollectionLite {
  id: number;
  name: string;
  slug: string;
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Garde chiffres et un séparateur décimal (virgule acceptée). */
function cleanAmount(value: string) {
  const normalized = value.replace(",", ".").replace(/[^\d.]/g, "");
  const [int, ...rest] = normalized.split(".");
  return rest.length ? `${int}.${rest.join("").slice(0, 2)}` : int;
}

let keySeed = 0;
const newKey = () => `k${++keySeed}`;

/* ─── Draft (controlled form state) ───────────────────────────────────────── */

type ValueDraft = { key: string; value: string; image: string };
type OptionDraft = { key: string; name: string; values: ValueDraft[] };

type Draft = {
  name: string;
  subtitle: string;
  description: string;
  slug: string;
  badge: string;
  price: string;
  compareAt: string;
  /** Prix en dirhams et en euros (vides : calculés depuis le FCFA). */
  priceMad: string;
  priceEur: string;
  compareAtMad: string;
  compareAtEur: string;
  image: string;
  images: string[];
  category: string;
  collectionIds: number[];
  stock: number;
  /** Saisie dans l'unité choisie ; envoyé en kg. */
  weight: string;
  weightUnit: "g" | "kg";
  disabled: boolean;
  isNew: boolean;
  isBestSeller: boolean;
  isPreorder: boolean;
  options: OptionDraft[];
};

type ErrorKey =
  | "name"
  | "slug"
  | "subtitle"
  | "description"
  | "price"
  | "compareAt"
  | "compareAtMad"
  | "compareAtEur"
  | "badge"
  | "image"
  | "category"
  | "stock"
  | "weight"
  | "options";

type Errors = Partial<Record<ErrorKey, string>>;

const ERROR_ORDER: ErrorKey[] = [
  "name",
  "subtitle",
  "description",
  "image",
  "price",
  "compareAt",
  "compareAtMad",
  "compareAtEur",
  "stock",
  "weight",
  "options",
  "category",
  "badge",
  "slug",
];

/** Poids stocké en kg → saisie en g sous 1 kg, sinon en kg. */
function weightDraft(kg: number | string | null | undefined): Pick<Draft, "weight" | "weightUnit"> {
  const n = Number(kg);
  if (!(n > 0)) return { weight: "", weightUnit: "g" };
  if (n < 1) return { weight: String(Math.round(n * 1000)), weightUnit: "g" };
  return { weight: String(Number(n.toFixed(3))), weightUnit: "kg" };
}

function weightKg(draft: Pick<Draft, "weight" | "weightUnit">): number | null {
  const n = Number(draft.weight.replace(",", "."));
  if (!draft.weight.trim() || !(n > 0)) return null;
  return Math.round((draft.weightUnit === "g" ? n / 1000 : n) * 1000) / 1000;
}

function toDraft(product?: Product): Draft {
  return {
    name: product?.name ?? "",
    subtitle: product?.subtitle ?? "",
    description: product?.description ?? "",
    slug: product?.slug ?? "",
    badge: product?.badge ?? "",
    price: product ? String(Number(product.price ?? 0)) : "",
    compareAt: product?.compareAt ? String(Number(product.compareAt)) : "",
    priceMad: product?.priceMad ? String(Number(product.priceMad)) : "",
    priceEur: product?.priceEur ? String(Number(product.priceEur)) : "",
    compareAtMad: product?.compareAtMad ? String(Number(product.compareAtMad)) : "",
    compareAtEur: product?.compareAtEur ? String(Number(product.compareAtEur)) : "",
    image: product?.image ?? "",
    images: product?.images ?? [],
    category: product?.category ?? "Autre",
    collectionIds: (product?.collections ?? []).map((c) => c.id),
    stock: product?.stock ?? 0,
    ...weightDraft(product?.weight),
    disabled: product?.disabled ?? false,
    isNew: product?.isNew ?? false,
    isBestSeller: product?.isBestSeller ?? false,
    isPreorder: product?.isPreorder ?? false,
    options: (product?.options ?? []).map((option) => ({
      key: newKey(),
      name: option.name,
      values: (option.values ?? []).map((value) => ({ key: newKey(), value: value.value, image: value.image ?? "" })),
    })),
  };
}

/** Draft sans les clés client, pour détecter les modifications. */
function comparable(draft: Draft) {
  return JSON.stringify({
    ...draft,
    collectionIds: [...draft.collectionIds].sort((a, b) => a - b),
    options: draft.options.map((option) => ({
      name: option.name,
      values: option.values.map((value) => [value.value, value.image]),
    })),
  });
}

/** Corps envoyé à l'API `/api/products`. */
function toPayload(draft: Draft) {
  const options = draft.options
    .map((option, optionIndex) => {
      const seen = new Set<string>();
      const values = option.values
        .map((value) => ({ value: value.value.trim(), image: value.image || null }))
        .filter((value) => {
          if (!value.value) return false;
          const id = `${value.value.toLowerCase()}|${value.image ?? ""}`;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .map((value, sortOrder) => ({ ...value, sortOrder }));
      return { name: option.name.trim(), sortOrder: optionIndex, values };
    })
    .filter((option) => option.name && option.values.length > 0);

  return {
    name: draft.name.trim(),
    slug: draft.slug.trim(),
    subtitle: draft.subtitle.trim(),
    description: draft.description.trim(),
    price: draft.price === "" ? 0 : Number(draft.price),
    compareAt: draft.compareAt === "" ? null : Number(draft.compareAt),
    priceMad: draft.priceMad === "" ? null : Number(draft.priceMad),
    priceEur: draft.priceEur === "" ? null : Number(draft.priceEur),
    compareAtMad: draft.compareAtMad === "" ? null : Number(draft.compareAtMad),
    compareAtEur: draft.compareAtEur === "" ? null : Number(draft.compareAtEur),
    badge: draft.badge.trim(),
    image: draft.image.trim(),
    images: draft.images,
    category: draft.category,
    stock: draft.stock,
    weight: weightKg(draft),
    disabled: draft.disabled,
    isNew: draft.isNew,
    isBestSeller: draft.isBestSeller,
    isPreorder: draft.isPreorder,
    collectionIds: draft.collectionIds,
    options,
  };
}

function validate(draft: Draft, payload: ReturnType<typeof toPayload>, madRate = 0): Errors {
  const errors: Errors = {};
  if (draft.weight.trim() && weightKg(draft) === null) errors.weight = "Poids invalide.";
  else if ((weightKg(draft) ?? 0) > 1000) errors.weight = "Poids trop élevé (1 000 kg maximum).";

  for (const option of draft.options) {
    const filled = option.values.filter((value) => value.value.trim() || value.image);
    if (filled.length > 0 && !option.name.trim()) {
      errors.options = "Donne un nom à chaque option (ex. Couleur, Taille).";
      break;
    }
    if (filled.some((value) => value.image && !value.value.trim())) {
      errors.options = "Chaque photo de variante doit avoir un nom.";
      break;
    }
  }

  if (payload.compareAt !== null && payload.compareAt <= payload.price) {
    errors.compareAt = "Le prix barré doit être supérieur au prix.";
  }
  // Prix barré en DH / € : au-dessus du prix de la même devise (saisi, sinon calculé).
  for (const [key, currency] of [["compareAtMad", "MAD"], ["compareAtEur", "EUR"]] as const) {
    const value = payload[key];
    const own = currency === "MAD" ? payload.priceMad : payload.priceEur;
    const unit = own ?? (madRate ? productPriceIn({ price: payload.price }, currency, madRate).price : 0);
    if (value != null && value <= unit) errors[key] = "Le prix barré doit être supérieur au prix de cette devise.";
  }

  const result = productSchema.safeParse(payload);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path[0] as ErrorKey;
      if (!errors[key]) errors[key] = issue.message;
    }
  }
  return errors;
}

/* ─── Photo targets ───────────────────────────────────────────────────────── */

type PhotoTarget =
  | { kind: "add" }
  | { kind: "main" }
  | { kind: "gallery"; index: number }
  | { kind: "value"; optionKey: string; valueKey: string };

function targetId(target: PhotoTarget) {
  if (target.kind === "gallery") return `gallery-${target.index}`;
  if (target.kind === "value") return `value-${target.valueKey}`;
  return target.kind;
}

function mapValue(draft: Draft, optionKey: string, valueKey: string, update: (value: ValueDraft) => ValueDraft): Draft {
  return {
    ...draft,
    options: draft.options.map((option) =>
      option.key === optionKey
        ? { ...option, values: option.values.map((value) => (value.key === valueKey ? update(value) : value)) }
        : option,
    ),
  };
}

function applyPhoto(draft: Draft, target: PhotoTarget, url: string): Draft {
  switch (target.kind) {
    case "add":
      return draft.image ? { ...draft, images: [...draft.images, url] } : { ...draft, image: url };
    case "main":
      return { ...draft, image: url };
    case "gallery":
      return { ...draft, images: draft.images.map((image, index) => (index === target.index ? url : image)) };
    case "value":
      return mapValue(draft, target.optionKey, target.valueKey, (value) => ({ ...value, image: url }));
  }
}

function photoOf(draft: Draft, target: PhotoTarget): string {
  if (target.kind === "main") return draft.image;
  if (target.kind === "gallery") return draft.images[target.index] ?? "";
  if (target.kind === "value") {
    const option = draft.options.find((entry) => entry.key === target.optionKey);
    return option?.values.find((value) => value.key === target.valueKey)?.image ?? "";
  }
  return "";
}

/* ─── Form ────────────────────────────────────────────────────────────────── */

export function ProductForm({ product }: { product?: Product }) {
  const isNew = !product;
  const router = useRouter();
  const queryClient = useQueryClient();

  const [baseline, setBaseline] = useState<Draft>(() => toDraft(product));
  const [draft, setDraft] = useState<Draft>(baseline);
  const [errors, setErrors] = useState<Errors>({});
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [photoMenu, setPhotoMenu] = useState<PhotoTarget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<PhotoTarget | null>(null);

  const dirty = useMemo(() => comparable(draft) !== comparable(baseline), [draft, baseline]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* API */

  const { data: collectionsData } = useFetch<CollectionLite>("collections", "/collections");
  // Taux du dirham (Réglages) : prix en DH calculé, montré quand le champ est vide.
  const { data: settingsData } = useFetchOne<{ madRate?: number }>("shop-settings", "/settings");
  const madRate = Number(settingsData?.madRate) || 60.7;
  /** Prix barré DH / € proposé quand le champ est vide : même remise que le prix barré en FCFA. */
  const compareHint = (currency: "MAD" | "EUR") => {
    const own = Number(currency === "MAD" ? draft.priceMad : draft.priceEur) || null;
    const { compareAt } = productPriceIn(
      { price: draft.price || 0, compareAt: draft.compareAt || null, priceMad: own, priceEur: own },
      currency,
      madRate,
    );
    return compareAt ? `Calculé : ${compareAt} ${currency === "MAD" ? "DH" : "€"}` : "Facultatif";
  };
  const collections = collectionsData?.results ?? [];

  const { mutateAsync: uploadFile } = useMutationApi<{ url: string }, FormData>("/upload", "POST");
  const { mutateAsync: createProduct } = useMutationApi<Product, Record<string, unknown>>("/products", "POST");
  const { mutateAsync: patchProduct } = useMutationApi<Product, { id: number; body: Record<string, unknown> }>(
    ({ id, body }) => ({ url: `/products/${id}`, data: body }),
    "PATCH",
  );
  const { mutate: deleteProduct, isPending: deleting } = useMutationApi<{ message: string }, number>(
    (id) => `/products/${id}`,
    "DELETE",
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["admin-products"] });
        void invalidateStorefront(queryClient);
        toastMessage("Produit supprimé", "success");
        router.push("/admin/produits");
      },
    },
  );

  /* Draft updates */

  function update(patch: Partial<Draft>, clear?: ErrorKey[]) {
    setDraft((current) => ({ ...current, ...patch }));
    if (clear?.length) {
      setErrors((current) => {
        const next = { ...current };
        for (const key of clear) delete next[key];
        return next;
      });
    }
  }

  function clearError(key: ErrorKey) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function changeName(name: string) {
    update(slugTouched ? { name } : { name, slug: slugify(name) }, ["name", "slug"]);
  }

  function toggleCollection(id: number) {
    setDraft((current) => ({
      ...current,
      collectionIds: current.collectionIds.includes(id)
        ? current.collectionIds.filter((c) => c !== id)
        : [...current.collectionIds, id],
    }));
  }

  /* Photos */

  function pick(target: PhotoTarget) {
    const input = fileRef.current;
    if (!input) return;
    pickTarget.current = target;
    input.multiple = target.kind === "add";
    input.click();
  }

  async function handleFiles(files: File[]) {
    const target = pickTarget.current;
    if (!target || files.length === 0) return;
    setUploading(targetId(target));
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const data = await uploadFile(fd);
        if (data?.url) {
          setDraft((current) => applyPhoto(current, target, data.url));
          if (target.kind !== "value") clearError("image");
          else clearError("options");
        }
      }
    } catch {
      // useMutationApi affiche déjà le toast d'erreur.
    } finally {
      setUploading(null);
    }
  }

  function removePhoto(target: PhotoTarget) {
    setDraft((current) => {
      if (target.kind === "main") {
        const [promoted = "", ...rest] = current.images;
        return { ...current, image: promoted, images: rest };
      }
      if (target.kind === "gallery") {
        return { ...current, images: current.images.filter((_, index) => index !== target.index) };
      }
      if (target.kind === "value") {
        return mapValue(current, target.optionKey, target.valueKey, (value) => ({ ...value, image: "" }));
      }
      return current;
    });
    setPhotoMenu(null);
  }

  function makeMain(index: number) {
    setDraft((current) => {
      const chosen = current.images[index];
      if (!chosen) return current;
      const images = current.images.filter((_, i) => i !== index);
      return { ...current, image: chosen, images: current.image ? [current.image, ...images] : images };
    });
    setPhotoMenu(null);
  }

  /* Options */

  function addOption(name = "") {
    const valueKey = newKey();
    setDraft((current) => ({
      ...current,
      options: [...current.options, { key: newKey(), name, values: [{ key: valueKey, value: "", image: "" }] }],
    }));
    setFocusKey(valueKey);
  }

  function updateOption(optionKey: string, name: string) {
    setDraft((current) => ({
      ...current,
      options: current.options.map((option) => (option.key === optionKey ? { ...option, name } : option)),
    }));
    clearError("options");
  }

  function removeOption(optionKey: string) {
    setDraft((current) => ({ ...current, options: current.options.filter((option) => option.key !== optionKey) }));
    clearError("options");
  }

  function addValue(optionKey: string) {
    const valueKey = newKey();
    setDraft((current) => ({
      ...current,
      options: current.options.map((option) =>
        option.key === optionKey ? { ...option, values: [...option.values, { key: valueKey, value: "", image: "" }] } : option,
      ),
    }));
    setFocusKey(valueKey);
  }

  function updateValue(optionKey: string, valueKey: string, text: string) {
    setDraft((current) => mapValue(current, optionKey, valueKey, (value) => ({ ...value, value: text })));
    clearError("options");
  }

  function removeValue(optionKey: string, valueKey: string) {
    setDraft((current) => ({
      ...current,
      options: current.options.map((option) =>
        option.key === optionKey ? { ...option, values: option.values.filter((value) => value.key !== valueKey) } : option,
      ),
    }));
  }

  /* Save */

  function discard() {
    setDraft(baseline);
    setErrors({});
    if (isNew) setSlugTouched(false);
  }

  async function save() {
    const payload = toPayload(draft);
    const nextErrors = validate(draft, payload, madRate);
    setErrors(nextErrors);
    const first = ERROR_ORDER.find((key) => nextErrors[key]);
    if (first) {
      if (first === "slug") setAdvancedOpen(true);
      toastMessage("Vérifie les champs indiqués en rouge.", "error");
      window.setTimeout(() => {
        document.getElementById(`product-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
      return;
    }

    setSaving(true);
    try {
      if (isNew) {
        const created = await createProduct(payload);
        // Le POST ignore `disabled` : on applique le statut juste après la création.
        if (draft.disabled) await patchProduct({ id: created.id, body: { disabled: true } });
        queryClient.invalidateQueries({ queryKey: ["admin-products"] });
        void invalidateStorefront(queryClient);
        setBaseline(draft);
        toastMessage("Produit créé", "success");
        router.replace(`/admin/produits/${created.id}`);
      } else {
        const saved = await patchProduct({ id: product.id, body: payload });
        queryClient.invalidateQueries({ queryKey: ["admin-products"] });
        void invalidateStorefront(queryClient);
        queryClient.invalidateQueries({ queryKey: ["admin-product"] });
        const next = { ...toDraft(saved), options: draft.options };
        setBaseline(next);
        setDraft(next);
        toastMessage("Produit enregistré", "success");
      }
    } catch {
      // useMutationApi affiche déjà le toast d'erreur.
    } finally {
      setSaving(false);
    }
  }

  /* Render */

  const categories = Array.from(new Set<string>([...PRODUCT_CATEGORIES, draft.category]));
  const photoCount = (draft.image ? 1 : 0) + draft.images.length;
  const menuPhoto = photoMenu ? photoOf(draft, photoMenu) : "";

  return (
    <AdminPage
      title={isNew ? "Nouveau produit" : baseline.name || "Produit"}
      subtitle={isNew ? undefined : baseline.category}
      back="/admin/produits"
      actions={
        isNew ? null : <Badge tone={baseline.disabled ? "gray" : "green"}>{baseline.disabled ? "Masqué" : "Visible"}</Badge>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void handleFiles(files);
        }}
      />

      <TwoColumns
        main={
          <>
            <Section>
              <div className="flex flex-col gap-4">
                <div id="product-name">
                  <Field label="Nom du produit" error={errors.name}>
                    <TextInput
                      value={draft.name}
                      onChange={(event) => changeName(event.target.value)}
                      placeholder="Ex. Brosse soufflante 5 en 1"
                    />
                  </Field>
                </div>
                <div id="product-subtitle">
                  <Field label="Sous-titre" hint="Courte phrase affichée sous le nom du produit." error={errors.subtitle}>
                    <TextInput
                      value={draft.subtitle}
                      onChange={(event) => update({ subtitle: event.target.value }, ["subtitle"])}
                      placeholder="Ex. Coiffage rapide et sans chaleur excessive"
                    />
                  </Field>
                </div>
                <div id="product-description">
                  <Field label="Description" error={errors.description}>
                    <TextArea
                      value={draft.description}
                      onChange={(event) => update({ description: event.target.value }, ["description"])}
                      placeholder="Décris le produit en quelques phrases"
                      rows={5}
                    />
                  </Field>
                </div>
              </div>
            </Section>

            <div id="product-image">
              <Section
                title="Photos"
                action={
                  photoCount > 0 ? (
                    <span className="text-[0.78rem] text-[#78716C]">
                      {photoCount} photo{photoCount > 1 ? "s" : ""}
                    </span>
                  ) : null
                }
              >
                <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4">
                  {draft.image ? (
                    <PhotoTile
                      src={draft.image}
                      main
                      loading={uploading === "main"}
                      onClick={() => setPhotoMenu({ kind: "main" })}
                    />
                  ) : null}
                  {draft.images.map((src, index) => (
                    <PhotoTile
                      key={`${src}-${index}`}
                      src={src}
                      loading={uploading === `gallery-${index}`}
                      onClick={() => setPhotoMenu({ kind: "gallery", index })}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => pick({ kind: "add" })}
                    disabled={uploading === "add"}
                    className={cn(
                      "flex aspect-square flex-col items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-dashed bg-[#FCFAF9] text-[0.8rem] font-bold text-[#78716C] transition-colors hover:border-shop-accent hover:text-shop-accent",
                      errors.image ? "border-[#FCA5A5]" : "border-[#D6CCC6]",
                      !draft.image && "col-span-2 row-span-2",
                    )}
                  >
                    {uploading === "add" ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        {draft.image ? <Plus className="h-5 w-5" /> : <ImagePlus className="h-7 w-7" />}
                        {draft.image ? "Ajouter" : "Ajouter des photos"}
                      </>
                    )}
                  </button>
                </div>
                {errors.image ? (
                  <p className="mt-2 text-[0.78rem] font-semibold text-[#B91C1C]">Ajoute au moins une photo.</p>
                ) : (
                  <p className="mt-2.5 text-[0.78rem] text-[#78716C]">
                    La grande photo est la photo principale. Touche une photo pour la changer ou la supprimer.
                  </p>
                )}
              </Section>
            </div>

            <div id="product-price">
              <Section title="Prix">
                <div id="product-compareAt" className="grid gap-3 sm:grid-cols-2">
                  <Field label="Prix (FCFA)" error={errors.price}>
                    <TextInput
                      inputMode="numeric"
                      value={draft.price}
                      onChange={(event) => update({ price: cleanAmount(event.target.value) }, ["price"])}
                      placeholder="Ex. 15000"
                    />
                  </Field>
                  <Field label="Prix barré (optionnel)" hint="Ancien prix affiché barré." error={errors.compareAt}>
                    <TextInput
                      inputMode="numeric"
                      value={draft.compareAt}
                      onChange={(event) => update({ compareAt: cleanAmount(event.target.value) }, ["compareAt"])}
                      placeholder="Ex. 20000"
                    />
                  </Field>
                </div>
                {BRAND.modules.currencySwitcher ? (
                  <div className="mt-4 border-t border-[#F1ECE8] pt-4">
                    <p className="text-[0.84rem] font-bold text-[#44403C]">Prix pour le Maroc et l&apos;Europe</p>
                    <p className="mt-1 text-[0.78rem] text-[#78716C]">
                      Laisser vide : calculé depuis le FCFA (arrondi) ; le prix barré garde la même remise qu&apos;en FCFA. Le
                      client commande et paie dans cette devise.
                    </p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Prix en dirhams (DH)">
                        <TextInput
                          inputMode="decimal"
                          value={draft.priceMad}
                          onChange={(event) => update({ priceMad: cleanAmount(event.target.value) })}
                          placeholder={draft.price ? `Calculé : ${productPriceIn({ price: draft.price }, "MAD", madRate).price} DH` : "Ex. 250"}
                        />
                      </Field>
                      <Field label="Prix en euros (€)">
                        <TextInput
                          inputMode="decimal"
                          value={draft.priceEur}
                          onChange={(event) => update({ priceEur: cleanAmount(event.target.value) })}
                          placeholder={draft.price ? `Calculé : ${productPriceIn({ price: draft.price }, "EUR", madRate).price} €` : "Ex. 25"}
                        />
                      </Field>
                      <Field label="Prix barré en dirhams (DH)" error={errors.compareAtMad}>
                        <TextInput
                          inputMode="decimal"
                          value={draft.compareAtMad}
                          onChange={(event) => update({ compareAtMad: cleanAmount(event.target.value) }, ["compareAtMad"])}
                          placeholder={compareHint("MAD")}
                        />
                      </Field>
                      <Field label="Prix barré en euros (€)" error={errors.compareAtEur}>
                        <TextInput
                          inputMode="decimal"
                          value={draft.compareAtEur}
                          onChange={(event) => update({ compareAtEur: cleanAmount(event.target.value) }, ["compareAtEur"])}
                          placeholder={compareHint("EUR")}
                        />
                      </Field>
                    </div>
                  </div>
                ) : null}
              </Section>
            </div>

            <div id="product-stock">
              <Section title="Stock">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[0.92rem] font-semibold text-[#1C1917]">Quantité disponible</span>
                  <Stepper value={draft.stock} onChange={(stock) => update({ stock }, ["stock"])} />
                </div>
                <p className={cn("mt-2.5 text-[0.8rem]", errors.stock ? "font-semibold text-[#B91C1C]" : "text-[#78716C]")}>
                  {errors.stock ?? "À 0, le produit s'affiche « Rupture » sur le site."}
                </p>
                <div className="mt-3 border-t border-[#F1ECE8] pt-1">
                  <SwitchRow
                    label="Précommande"
                    hint="Affiche le produit comme disponible en précommande."
                    checked={draft.isPreorder}
                    onChange={(isPreorder) => update({ isPreorder })}
                  />
                </div>
              </Section>
            </div>

            {/* Poids : transport au kilo et lots d'import (module importLogistics). */}
            {BRAND.modules.importLogistics ? (
            <div id="product-weight">
              <Section title="Poids & transport">
                <Field
                  label="Poids du produit"
                  hint="Sert à calculer le transport au kilo. Laissé vide : poids par défaut (Admin → Réglages)."
                  error={errors.weight}
                >
                  <div className="flex gap-2">
                    <TextInput
                      inputMode="decimal"
                      value={draft.weight}
                      onChange={(event) => update({ weight: event.target.value.replace(/[^\d.,]/g, "") }, ["weight"])}
                      placeholder={draft.weightUnit === "g" ? "Ex. 350" : "Ex. 1,2"}
                    />
                    <div className="w-[120px] shrink-0">
                      <Segmented
                        options={[
                          { value: "g", label: "g" },
                          { value: "kg", label: "kg" },
                        ]}
                        value={draft.weightUnit}
                        onChange={(weightUnit) => update({ weightUnit }, ["weight"])}
                      />
                    </div>
                  </div>
                </Field>
              </Section>
            </div>
            ) : null}

            <div id="product-options">
              <Section
                title="Variantes / options"
                action={<span className="text-[0.78rem] text-[#78716C]">une photo par variante</span>}
              >
                <datalist id="product-option-names">
                  {OPTION_SUGGESTIONS.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>

                {draft.options.length === 0 ? (
                  <div className="rounded-[14px] border border-dashed border-[#E2DBD6] bg-[#FCFAF9] p-4 text-center">
                    <p className="text-[0.88rem] text-[#57534E]">
                      Pas de couleurs ni de tailles. Ajoute une option si le produit existe en plusieurs versions.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      {["Couleur", "Taille", "Teinte"].map((name) => (
                        <Btn key={name} size="sm" onClick={() => addOption(name)}>
                          <Plus />
                          {name}
                        </Btn>
                      ))}
                      <Btn size="sm" variant="ghost" onClick={() => addOption()}>
                        Autre
                      </Btn>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {draft.options.map((option) => (
                      <OptionGroup
                        key={option.key}
                        option={option}
                        uploading={uploading}
                        focusKey={focusKey}
                        onRename={(name) => updateOption(option.key, name)}
                        onRemove={() => removeOption(option.key)}
                        onAddValue={() => addValue(option.key)}
                        onChangeValue={(valueKey, text) => updateValue(option.key, valueKey, text)}
                        onRemoveValue={(valueKey) => removeValue(option.key, valueKey)}
                        onPhoto={(value) => {
                          const target: PhotoTarget = { kind: "value", optionKey: option.key, valueKey: value.key };
                          if (value.image) setPhotoMenu(target);
                          else pick(target);
                        }}
                      />
                    ))}
                    <Btn variant="ghost" className="justify-start border border-dashed border-[#D6CCC6]" onClick={() => addOption()}>
                      <Plus />
                      Ajouter une autre option
                    </Btn>
                  </div>
                )}
                {errors.options ? (
                  <p className="mt-2 text-[0.78rem] font-semibold text-[#B91C1C]">{errors.options}</p>
                ) : draft.options.length > 0 ? (
                  <p className="mt-2.5 text-[0.78rem] text-[#78716C]">
                    Touche le rond pour ajouter la photo d&apos;une variante : elle devient la pastille sur le site.
                  </p>
                ) : null}
              </Section>
            </div>
          </>
        }
        side={
          <>
            <Section title="Statut">
              <Segmented
                options={[
                  { value: "visible", label: "Visible" },
                  { value: "hidden", label: "Masqué" },
                ]}
                value={draft.disabled ? "hidden" : "visible"}
                onChange={(value) => update({ disabled: value === "hidden" })}
              />
              <p className="mt-2.5 text-[0.8rem] text-[#78716C]">
                {draft.disabled
                  ? "Le produit n'apparaît pas sur le site."
                  : "Le produit est en vente sur le site."}
              </p>
            </Section>

            <div id="product-category">
              <Section title="Organisation">
                <div className="flex flex-col gap-3">
                  <Field label="Catégorie" error={errors.category}>
                    <Select value={draft.category} onChange={(event) => update({ category: event.target.value }, ["category"])}>
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div>
                    <span className="text-[0.84rem] font-bold text-[#44403C]">Collections</span>
                    {collections.length === 0 ? (
                      <p className="mt-1.5 text-[0.78rem] text-[#78716C]">
                        Aucune collection. Crée-en dans l&apos;onglet Collections.
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {collections.map((c) => {
                          const checked = draft.collectionIds.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              aria-pressed={checked}
                              onClick={() => toggleCollection(c.id)}
                              className={cn(
                                "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[0.84rem] font-semibold transition-colors",
                                checked
                                  ? "border-[#1C1917] bg-[#1C1917] text-white"
                                  : "border-[#E7E1DC] bg-white text-[#57534E] hover:border-[#D6CCC6] hover:text-[#1C1917]",
                              )}
                            >
                              {checked ? <Check className="h-4 w-4" /> : null}
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <p className="mt-2 text-[0.78rem] text-[#78716C]">
                      Le produit apparaît dans chaque collection cochée.
                    </p>
                  </div>
                </div>
              </Section>
            </div>

            <div id="product-badge">
              <Section title="Mise en avant">
                <SwitchRow label="Badge « Nouveau »" checked={draft.isNew} onChange={(isNew) => update({ isNew })} />
                <div className="border-t border-[#F1ECE8]">
                  <SwitchRow
                    label="Best-seller"
                    checked={draft.isBestSeller}
                    onChange={(isBestSeller) => update({ isBestSeller })}
                  />
                </div>
                <div className="mt-2 border-t border-[#F1ECE8] pt-3">
                  <Field label="Texte du badge" hint="Petit texte affiché sur la carte produit." error={errors.badge}>
                    <TextInput
                      value={draft.badge}
                      onChange={(event) => update({ badge: event.target.value }, ["badge"])}
                      placeholder="Ex. Premium, Édition limitée"
                    />
                  </Field>
                </div>
              </Section>
            </div>

            <div id="product-slug" className="rounded-[18px] border border-[#ECE7E3] bg-white">
              <button
                type="button"
                onClick={() => setAdvancedOpen((open) => !open)}
                aria-expanded={advancedOpen}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left md:px-5"
              >
                <span className="text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Avancé</span>
                <ChevronDown className={cn("h-4 w-4 text-[#A8A29E] transition-transform", advancedOpen && "rotate-180")} />
              </button>
              {advancedOpen ? (
                <div className="flex flex-col gap-3 px-4 pb-4 md:px-5 md:pb-5">
                  <Field label="Adresse de la page (slug)" hint="Utilisé dans le lien du produit." error={errors.slug}>
                    <TextInput
                      value={draft.slug}
                      onChange={(event) => {
                        setSlugTouched(true);
                        update({ slug: event.target.value }, ["slug"]);
                      }}
                      placeholder="brosse-soufflante-5-en-1"
                      className="font-mono text-[0.86rem]"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                  </Field>
                  <Field label="Lien de la photo principale" hint="Ou colle l'adresse d'une image déjà en ligne.">
                    <TextInput
                      value={draft.image}
                      onChange={(event) => update({ image: event.target.value }, ["image"])}
                      placeholder="https://…"
                      className="text-[0.86rem]"
                      inputMode="url"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </Field>
                </div>
              ) : null}
            </div>

            {!isNew ? (
              <div>
                <Btn variant="danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 />
                  Supprimer le produit
                </Btn>
              </div>
            ) : null}
          </>
        }
      />

      {dirty || isNew ? <div aria-hidden="true" className="h-20" /> : null}

      <SaveBar
        visible={dirty || isNew}
        saving={saving}
        label={isNew ? "Nouveau produit non enregistré" : "Modifications non enregistrées"}
        saveLabel={isNew ? "Créer" : "Enregistrer"}
        onDiscard={isNew && !dirty ? () => router.push("/admin/produits") : discard}
        onSave={() => void save()}
      />

      <Panel
        open={photoMenu !== null}
        onClose={() => setPhotoMenu(null)}
        title={photoMenu?.kind === "value" ? "Photo de la variante" : photoMenu?.kind === "main" ? "Photo principale" : "Photo"}
      >
        {menuPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={menuPhoto}
            alt=""
            className="mx-auto max-h-[38svh] w-full rounded-[18px] border border-[#ECE7E3] bg-white object-contain"
          />
        ) : null}
        <div className="mt-4 flex flex-col gap-2">
          {photoMenu?.kind === "gallery" ? (
            <Btn block onClick={() => makeMain(photoMenu.index)}>
              <Star />
              Mettre en photo principale
            </Btn>
          ) : null}
          <Btn
            block
            onClick={() => {
              const target = photoMenu;
              setPhotoMenu(null);
              if (target) pick(target);
            }}
          >
            <Camera />
            Remplacer la photo
          </Btn>
          <Btn block variant="danger" onClick={() => photoMenu && removePhoto(photoMenu)}>
            <Trash2 />
            {photoMenu?.kind === "value" ? "Retirer la photo" : "Supprimer la photo"}
          </Btn>
        </div>
      </Panel>

      {!isNew ? (
        <Panel
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title="Supprimer le produit ?"
          footer={
            <>
              <Btn block onClick={() => setConfirmDelete(false)}>
                Retour
              </Btn>
              <Btn
                block
                variant="primary"
                className="bg-[#B91C1C] hover:bg-[#991B1B] hover:shadow-none"
                loading={deleting}
                onClick={() => deleteProduct(product.id)}
              >
                Supprimer
              </Btn>
            </>
          }
        >
          <p className="text-[0.95rem] leading-relaxed text-[#57534E]">
            « {baseline.name} » sera supprimé définitivement, ainsi que sa présence dans les favoris des clients.
            Les anciennes commandes restent intactes. Pour le retirer temporairement du site, choisis plutôt « Masqué ».
          </p>
        </Panel>
      ) : null}
    </AdminPage>
  );
}

/* ─── Pieces ──────────────────────────────────────────────────────────────── */

function PhotoTile({
  src,
  main,
  loading,
  onClick,
}: {
  src: string;
  main?: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={main ? "Photo principale" : "Photo"}
      className={cn(
        "relative aspect-square overflow-hidden rounded-[14px] border border-[#EFE9E5] bg-[#F3EEEB] transition hover:opacity-90",
        main && "col-span-2 row-span-2",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-full w-full object-cover" />
      {main ? (
        <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2.5 py-1 text-[0.72rem] font-bold text-[#1C1917] shadow-sm">
          Principale
        </span>
      ) : null}
      {loading ? (
        <span className="absolute inset-0 grid place-items-center bg-white/60">
          <Loader2 className="h-5 w-5 animate-spin text-shop-accent" />
        </span>
      ) : null}
    </button>
  );
}

function OptionGroup({
  option,
  uploading,
  focusKey,
  onRename,
  onRemove,
  onAddValue,
  onChangeValue,
  onRemoveValue,
  onPhoto,
}: {
  option: OptionDraft;
  uploading: string | null;
  focusKey: string | null;
  onRename: (name: string) => void;
  onRemove: () => void;
  onAddValue: () => void;
  onChangeValue: (valueKey: string, text: string) => void;
  onRemoveValue: (valueKey: string) => void;
  onPhoto: (value: ValueDraft) => void;
}) {
  const noun = /teinte/i.test(option.name) ? "une teinte" : /taille/i.test(option.name) ? "une taille" : /couleur/i.test(option.name) ? "une couleur" : "une valeur";

  return (
    <div className="rounded-[16px] border border-[#ECE7E3] bg-[#FCFAF9] p-3">
      <div className="flex items-center gap-2">
        <TextInput
          value={option.name}
          onChange={(event) => onRename(event.target.value)}
          list="product-option-names"
          placeholder="Nom de l'option (ex. Teinte)"
          aria-label="Nom de l'option"
          className="font-bold"
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Supprimer l'option ${option.name}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#A8A29E] transition hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
        >
          <Trash2 className="h-[18px] w-[18px]" />
        </button>
      </div>

      <ul className="mt-2.5 flex flex-col gap-2">
        {option.values.map((value, index) => {
          const busy = uploading === `value-${value.key}`;
          return (
            <li key={value.key} className="flex items-center gap-2 rounded-[14px] border border-[#EFE9E5] bg-white p-1.5">
              <button
                type="button"
                onClick={() => onPhoto(value)}
                disabled={busy}
                aria-label={value.image ? `Photo de ${value.value || "la valeur"}` : `Ajouter une photo pour ${value.value || "la valeur"}`}
                className={cn(
                  "relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full transition",
                  value.image
                    ? "border border-[#EFE9E5]"
                    : "border-[1.5px] border-dashed border-[#D6CCC6] bg-[#FCFAF9] text-[#A8A29E] hover:border-shop-accent hover:text-shop-accent",
                )}
              >
                {value.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={value.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-[18px] w-[18px]" />
                )}
                {busy ? (
                  <span className="absolute inset-0 grid place-items-center bg-white/70">
                    <Loader2 className="h-4 w-4 animate-spin text-shop-accent" />
                  </span>
                ) : null}
              </button>
              <input
                value={value.value}
                onChange={(event) => onChangeValue(value.key, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onAddValue();
                  }
                }}
                autoFocus={value.key === focusKey}
                placeholder={`${option.name || "Valeur"} ${index + 1}`}
                aria-label={`${option.name || "Valeur"} ${index + 1}`}
                className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[0.95rem] font-semibold text-[#1C1917] outline-none placeholder:font-normal placeholder:text-[#A8A29E]"
              />
              <button
                type="button"
                onClick={() => onRemoveValue(value.key)}
                aria-label={`Supprimer ${value.value || "cette valeur"}`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-[#A8A29E] transition hover:bg-[#F6F1EF] hover:text-[#1C1917]"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onAddValue}
        className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-[12px] px-2 text-[0.88rem] font-bold text-shop-accent transition hover:bg-[#FDECE9]"
      >
        <Plus className="h-[18px] w-[18px]" />
        Ajouter {noun}
      </button>
    </div>
  );
}
