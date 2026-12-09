"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Sparkles } from "lucide-react";
import myAxios from "@/lib/axios/myAxios";
import { cn } from "@/lib/utils";
import { useFetch, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { heroSlideSchema, spotlightSchema } from "@/validations/adminSchema";
import {
  AdminPage,
  Badge,
  Btn,
  Card,
  Field,
  Loading,
  Panel,
  Section,
  Stepper,
  SwitchRow,
  TextArea,
  TextInput,
} from "@/common/components/admin/kit";
import { EditorFooter, ImageField, validate, type FieldErrors } from "../../collections/components/editor-parts";
import { MediaKindPicker, VideoField } from "@/common/components/admin/VideoField";

/* ─── Types ───────────────────────────────────────────────────────────────── */

type HeroSlide = {
  id: number;
  badge: string | null;
  eyebrow: string | null;
  title: string;
  copy: string;
  image: string;
  imagePosition: string;
  video: string;
  primaryCtaLabel: string | null;
  primaryCtaHref: string | null;
  secondaryCtaLabel: string | null;
  secondaryCtaHref: string | null;
  active: boolean;
  sortOrder: number;
};

type Spotlight = {
  id: number;
  badge: string | null;
  title: string;
  copy: string;
  image: string;
  primaryCtaLabel: string | null;
  primaryCtaHref: string | null;
  secondaryCtaLabel: string | null;
  secondaryCtaHref: string | null;
  active: boolean;
};

type SlideDraft = {
  badge: string;
  eyebrow: string;
  title: string;
  copy: string;
  image: string;
  imagePosition: string;
  video: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  active: boolean;
  sortOrder: number;
};

type SpotlightDraft = Omit<SlideDraft, "eyebrow" | "imagePosition" | "sortOrder" | "video">;

type Editing = { kind: "slide"; item: HeroSlide | null; video?: boolean } | { kind: "spotlight"; item: Spotlight | null };

const SLIDES_KEY = "hero-slides";
const SLIDES_URL = "/hero-slides";
const SPOTLIGHT_KEY = "spotlight";
const SPOTLIGHT_URL = "/spotlight";

const str = (value: string | null | undefined) => value ?? "";

/* ─── Page ────────────────────────────────────────────────────────────────── */

export default function BannersAdmin() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: slidesData, isLoading: slidesLoading } = useFetch<HeroSlide>(SLIDES_KEY, SLIDES_URL);
  const slides = useMemo(
    () => [...(slidesData?.results ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [slidesData],
  );
  const { data: spotsData, isLoading: spotsLoading } = useFetch<Spotlight>(SPOTLIGHT_KEY, SPOTLIGHT_URL);
  const spots = spotsData?.results ?? [];

  // Haut de l'accueil : des photos qui défilent, ou une vidéo (comme nadirbeauty).
  const { data: settings } = useFetch<{ heroMode?: "carousel" | "video" }>("shop-settings", "/settings");
  const videoMode = settings?.results[0]?.heroMode === "video";
  const shown = slides.filter((slide) => Boolean(slide.video) === videoMode);
  const visibleSlides = shown.filter((slide) => slide.active).length;

  async function setHeroMode(video: boolean) {
    try {
      await myAxios.patch("/settings", { heroMode: video ? "video" : "carousel" });
      toastMessage(video ? "Le haut de l'accueil affiche maintenant la vidéo" : "Le haut de l'accueil fait défiler les photos", "success");
    } catch {
      toastMessage("Le changement n'a pas pu être enregistré", "error");
    } finally {
      void queryClient.invalidateQueries({ queryKey: ["shop-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["storefront-home"] });
    }
  }

  /** Écrit les changements dans le cache tout de suite, avant la réponse du serveur. */
  function patchCachedSlides(changes: Record<number, Partial<HeroSlide>>) {
    queryClient.setQueryData<{ results: HeroSlide[] }>([SLIDES_KEY, { url: SLIDES_URL }], (current) =>
      current ? { ...current, results: current.results.map((s) => (changes[s.id] ? { ...s, ...changes[s.id] } : s)) } : current,
    );
  }

  async function persist(changes: Record<number, Partial<HeroSlide>>, success?: string) {
    patchCachedSlides(changes);
    try {
      await Promise.all(Object.entries(changes).map(([id, data]) => myAxios.patch(`${SLIDES_URL}/${id}`, data)));
      if (success) toastMessage(success, "success");
    } catch {
      toastMessage("La modification n'a pas pu être enregistrée", "error");
    } finally {
      void queryClient.invalidateQueries({ queryKey: [SLIDES_KEY] });
      void queryClient.invalidateQueries({ queryKey: ["storefront-home"] });
    }
  }

  function toggleActive(slide: HeroSlide) {
    void persist({ [slide.id]: { active: !slide.active } }, slide.active ? "Image masquée" : "Image visible");
  }

  async function move(index: number, direction: -1 | 1) {
    const list = [...shown];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    // Renumérote tout le carrousel : des doublons (tous à 0) deviennent 0, 1, 2…
    const changes: Record<number, Partial<HeroSlide>> = {};
    list.forEach((slide, position) => {
      if (slide.sortOrder !== position) changes[slide.id] = { sortOrder: position };
    });
    setBusy(true);
    await persist(changes);
    setBusy(false);
  }

  return (
    <AdminPage
      title="Bannières"
      subtitle="Images de la page d'accueil"
      actions={
        <Btn variant="primary" onClick={() => setEditing({ kind: "slide", item: null, video: videoMode })}>
          <Plus />
          Ajouter
        </Btn>
      }
    >
      <div className="flex flex-col gap-6">
        {/* ── Carrousel ── */}
        <div className="flex flex-col gap-3">
          <SectionHeading
            title="Haut de l'accueil"
            hint={videoMode ? "Une vidéo en grand, lue en boucle sans le son." : "Les grandes images qui défilent en haut de la page d'accueil."}
          />
          <div className="max-w-xs">
            <MediaKindPicker value={videoMode ? "video" : "photo"} onChange={(kind) => void setHeroMode(kind === "video")} labels={{ photo: "Photos qui défilent", video: "Vidéo" }} />
          </div>
          {videoMode && !shown.some((slide) => slide.active) ? (
            <p className="rounded-[14px] bg-[#FDECE9] px-4 py-3 text-[0.84rem] font-semibold text-[#9A3412]">
              Aucune vidéo visible : en attendant, l&apos;accueil affiche les photos. Ajoutez une vidéo ci-dessous.
            </p>
          ) : null}
          {slidesLoading ? (
            <Loading />
          ) : (
            <Section
              title={videoMode ? (visibleSlides ? "Vidéo affichée : la première visible" : "Aucune vidéo visible") : `${visibleSlides} visible${visibleSlides > 1 ? "s" : ""} sur ${shown.length}`}
              action={
                <Btn size="sm" variant="ghost" onClick={() => setEditing({ kind: "slide", item: null, video: videoMode })}>
                  <Plus />
                  {videoMode ? "Vidéo" : "Image"}
                </Btn>
              }
            >
              {shown.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setEditing({ kind: "slide", item: null, video: videoMode })}
                  className="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-[14px] border border-dashed border-[#D6CCC6] px-4 py-5 text-center text-[0.86rem] text-[#78716C] transition hover:bg-[#FBF9F8]"
                >
                  <span className="font-bold text-[#1C1917]">{videoMode ? "Aucune vidéo" : "Aucune image dans le carrousel"}</span>
                  Touchez pour ajouter la première.
                </button>
              ) : (
                <ul className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", busy && "pointer-events-none opacity-60")}>
                  {shown.map((slide, index) => (
                    <SlideCard
                      key={slide.id}
                      slide={slide}
                      position={index + 1}
                      isFirst={index === 0}
                      isLast={index === shown.length - 1}
                      onEdit={() => setEditing({ kind: "slide", item: slide })}
                      onToggle={() => toggleActive(slide)}
                      onMove={(direction) => void move(index, direction)}
                    />
                  ))}
                </ul>
              )}
            </Section>
          )}
        </div>

        {/* ── Mises en avant ── */}
        <div className="flex flex-col gap-3">
          <SectionHeading
            title="Mises en avant"
            hint="Blocs éditoriaux plus bas sur l'accueil : une image, un titre et un bouton. Plusieurs blocs actifs défilent."
          />
          {spotsLoading ? (
            <Loading />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {spots.map((spot) => (
                <SpotlightCard key={spot.id} spot={spot} onEdit={() => setEditing({ kind: "spotlight", item: spot })} />
              ))}
              <button
                type="button"
                onClick={() => setEditing({ kind: "spotlight", item: null })}
                className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[#D6CCC6] bg-white/60 px-4 py-6 text-center transition hover:bg-white"
              >
                <span className="grid h-11 w-11 place-items-center rounded-full bg-[#FDECE9] text-shop-accent">
                  <Sparkles className="h-5 w-5" />
                </span>
                <span className="text-[0.92rem] font-bold text-[#1C1917]">Nouvelle mise en avant</span>
                <span className="text-[0.82rem] text-[#78716C]">Un produit, une promo, une collection…</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {editing?.kind === "slide" ? (
        <SlideEditor
          key={editing.item?.id ?? "new-slide"}
          slide={editing.item}
          startAsVideo={editing.video ?? false}
          nextSortOrder={slides.reduce((max, slide) => Math.max(max, slide.sortOrder + 1), 0)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {editing?.kind === "spotlight" ? (
        <SpotlightEditor key={editing.item?.id ?? "new-spotlight"} spot={editing.item} onClose={() => setEditing(null)} />
      ) : null}
    </AdminPage>
  );
}

function SectionHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="px-1 pt-1">
      <h2 className="font-[family-name:var(--font-display)] text-[1.15rem] font-semibold text-[#1C1917]">{title}</h2>
      <p className="text-[0.82rem] text-[#78716C]">{hint}</p>
    </div>
  );
}

/* ─── Cartes ──────────────────────────────────────────────────────────────── */

function MiniSwitch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className="flex min-h-11 items-center gap-2 rounded-xl px-1 text-[0.84rem] font-semibold text-[#57534E]"
    >
      <span className={cn("relative h-[26px] w-11 shrink-0 rounded-full transition-colors", checked ? "bg-shop-accent" : "bg-[#D6D3D1]")}>
        <span className={cn("absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[21px]" : "left-[3px]")} />
      </span>
      {checked ? "Visible" : "Masquée"}
    </button>
  );
}

function SlideCard({
  slide,
  position,
  isFirst,
  isLast,
  onEdit,
  onToggle,
  onMove,
}: {
  slide: HeroSlide;
  position: number;
  isFirst: boolean;
  isLast: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  return (
    <li className="overflow-hidden rounded-[16px] border border-[#ECE7E3] bg-white">
      <button type="button" onClick={onEdit} className="group relative block aspect-[16/9] w-full overflow-hidden bg-[#F3EEEB] text-left">
        {slide.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={slide.image}
            alt=""
            loading="lazy"
            className={cn("h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]", !slide.active && "opacity-50 grayscale")}
            style={{ objectPosition: slide.imagePosition || "center center" }}
          />
        ) : slide.video ? (
          <video src={`${slide.video}#t=0.1`} muted playsInline preload="metadata" className={cn("h-full w-full object-cover", !slide.active && "opacity-50 grayscale")} />
        ) : null}
        <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
        <span className="absolute left-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-white/90 px-2 text-[0.78rem] font-extrabold text-[#1C1917]">
          {position}
        </span>
        {!slide.active ? <Badge className="absolute right-2 top-2">Masquée</Badge> : slide.video ? <Badge className="absolute right-2 top-2">Vidéo</Badge> : null}
        <span className="absolute inset-x-3 bottom-2.5">
          {slide.eyebrow ? (
            <span className="block truncate text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-white/80">{slide.eyebrow}</span>
          ) : null}
          <span className="line-clamp-2 text-[0.95rem] font-bold leading-tight text-white">{slide.title}</span>
        </span>
      </button>
      <div className="flex items-center justify-between gap-1 px-2 py-1">
        <MiniSwitch checked={slide.active} onChange={onToggle} label={`Afficher « ${slide.title} »`} />
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={isFirst}
            aria-label="Monter"
            className="grid h-11 w-11 place-items-center rounded-xl text-[#57534E] transition hover:bg-[#F3EFEC] disabled:opacity-30"
          >
            <ArrowUp className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={isLast}
            aria-label="Descendre"
            className="grid h-11 w-11 place-items-center rounded-xl text-[#57534E] transition hover:bg-[#F3EFEC] disabled:opacity-30"
          >
            <ArrowDown className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </li>
  );
}

function SpotlightCard({ spot, onEdit }: { spot: Spotlight; onEdit: () => void }) {
  return (
    <Card className="overflow-hidden">
      <button type="button" onClick={onEdit} className="group block w-full text-left">
        <span className="relative block aspect-[16/10] overflow-hidden bg-[#F3EEEB]">
          {spot.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={spot.image}
              alt=""
              loading="lazy"
              className={cn("h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]", !spot.active && "opacity-50 grayscale")}
            />
          ) : null}
          {!spot.active ? <Badge className="absolute right-2 top-2">Masquée</Badge> : null}
        </span>
        <span className="block p-3">
          {spot.badge ? (
            <span className="block truncate text-[0.72rem] font-bold uppercase tracking-[0.08em] text-shop-accent">{spot.badge}</span>
          ) : null}
          <span className="line-clamp-2 text-[0.95rem] font-bold leading-snug text-[#1C1917]">{spot.title}</span>
          {spot.copy ? <span className="mt-0.5 line-clamp-2 text-[0.82rem] text-[#78716C]">{spot.copy}</span> : null}
        </span>
      </button>
    </Card>
  );
}

/* ─── Éléments d'éditeur partagés ─────────────────────────────────────────── */

const FOCUS_POINTS = [
  ["top left", "top center", "top right"],
  ["center left", "center center", "center right"],
  ["bottom left", "bottom center", "bottom right"],
] as const;

const FOCUS_ALIASES: Record<string, string> = {
  center: "center center",
  top: "top center",
  bottom: "bottom center",
  left: "center left",
  right: "center right",
  "center top": "top center",
  "center bottom": "bottom center",
  "left center": "center left",
  "right center": "center right",
  "left top": "top left",
  "right top": "top right",
  "left bottom": "bottom left",
  "right bottom": "bottom right",
};

function normaliseFocus(value: string) {
  const clean = value.trim().toLowerCase().replace(/\s+/g, " ");
  return FOCUS_ALIASES[clean] ?? clean;
}

/** Grille 3×3 : quelle partie de la photo reste visible quand elle est recadrée. */
function FocusPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const current = normaliseFocus(value);
  const isPreset = FOCUS_POINTS.some((row) => row.some((point) => point === current));
  return (
    <div className="flex flex-col gap-2">
      <div className="grid w-[156px] grid-cols-3 gap-1.5 rounded-[14px] bg-[#F3EFEC] p-1.5" role="radiogroup" aria-label="Cadrage de l'image">
        {FOCUS_POINTS.flat().map((point) => {
          const active = point === current;
          return (
            <button
              key={point}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={point}
              onClick={() => onChange(point)}
              className={cn("grid h-11 w-11 place-items-center rounded-[10px] transition", active ? "bg-[#1C1917]" : "bg-white hover:bg-[#FBF9F8]")}
            >
              <span className={cn("h-2 w-2 rounded-full", active ? "bg-white" : "bg-[#D6CCC6]")} />
            </button>
          );
        })}
      </div>
      {!isPreset && value ? <span className="text-[0.78rem] text-[#78716C]">Cadrage personnalisé : {value}</span> : null}
    </div>
  );
}

type CtaKey = "primaryCtaLabel" | "primaryCtaHref" | "secondaryCtaLabel" | "secondaryCtaHref";

function CtaFields({ draft, set }: { draft: Pick<SlideDraft, CtaKey>; set: (key: CtaKey, value: string) => void }) {
  return (
    <Section title="Boutons">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <Field label="Bouton principal">
            <TextInput value={draft.primaryCtaLabel} onChange={(event) => set("primaryCtaLabel", event.target.value)} placeholder="Découvrir" />
          </Field>
          <Field label="Lien">
            <TextInput
              value={draft.primaryCtaHref}
              onChange={(event) => set("primaryCtaHref", event.target.value)}
              placeholder="/produits"
              autoCapitalize="none"
              inputMode="url"
            />
          </Field>
        </div>
        <div className="grid gap-3 border-t border-[#F1ECE8] pt-4 min-[480px]:grid-cols-2">
          <Field label="Bouton secondaire" hint="Facultatif">
            <TextInput value={draft.secondaryCtaLabel} onChange={(event) => set("secondaryCtaLabel", event.target.value)} placeholder="Voir les promos" />
          </Field>
          <Field label="Lien">
            <TextInput
              value={draft.secondaryCtaHref}
              onChange={(event) => set("secondaryCtaHref", event.target.value)}
              placeholder="/produits?promo=1"
              autoCapitalize="none"
              inputMode="url"
            />
          </Field>
        </div>
      </div>
    </Section>
  );
}

/** Aperçu en direct : la photo avec les textes par-dessus, comme sur la boutique. */
function BannerPreview({
  image,
  imagePosition,
  eyebrow,
  badge,
  title,
  primary,
  secondary,
}: {
  image: string;
  imagePosition?: string;
  eyebrow?: string;
  badge?: string;
  title: string;
  primary?: string;
  secondary?: string;
}) {
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-[#1C1917]">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="h-full w-full object-cover" style={{ objectPosition: imagePosition || "center center" }} />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
      {badge ? (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[0.68rem] font-bold text-[#1C1917]">{badge}</span>
      ) : null}
      <div className="absolute inset-x-3 bottom-3">
        {eyebrow ? <p className="truncate text-[0.66rem] font-semibold uppercase tracking-[0.1em] text-white/80">{eyebrow}</p> : null}
        <p className="line-clamp-2 font-[family-name:var(--font-display)] text-[1.15rem] font-bold leading-tight text-white">
          {title || "Votre titre ici"}
        </p>
        {primary || secondary ? (
          <div className="mt-2 flex gap-1.5">
            {primary ? <span className="rounded-full bg-shop-accent px-3 py-1 text-[0.7rem] font-bold text-white">{primary}</span> : null}
            {secondary ? <span className="rounded-full bg-white px-3 py-1 text-[0.7rem] font-bold text-[#1C1917]">{secondary}</span> : null}
          </div>
        ) : null}
      </div>
      <span className="absolute right-3 top-3 rounded-full bg-black/40 px-2 py-0.5 text-[0.62rem] font-semibold text-white/90">Aperçu</span>
    </div>
  );
}

function useDraft<T extends object>(initial: () => T) {
  const [draft, setDraft] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  function set<K extends keyof T>(key: K, value: T[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key as string] ? { ...current, [key as string]: undefined } : current));
  }
  return { draft, set, errors, setErrors };
}

/** Les champs texte facultatifs vides sont envoyés à `null`, comme l'API les stocke. */
function emptyToNull<T extends Record<string, unknown>>(values: T, keys: (keyof T)[]) {
  const out: Record<string, unknown> = { ...values };
  for (const key of keys) {
    const v = out[key as string];
    out[key as string] = typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim() : v;
  }
  return out;
}

/* ─── Éditeur d'image du carrousel ───────────────────────────────────────── */

function SlideEditor({
  slide,
  startAsVideo,
  nextSortOrder,
  onClose,
}: {
  slide: HeroSlide | null;
  startAsVideo: boolean;
  nextSortOrder: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isNew = slide === null;
  const [moreOpen, setMoreOpen] = useState(false);
  const isVideo = slide ? Boolean(slide.video) : startAsVideo;
  const noun = isVideo ? "vidéo" : "image";
  const { draft, set, errors, setErrors } = useDraft<SlideDraft>(() =>
    slide
      ? {
          badge: str(slide.badge),
          eyebrow: str(slide.eyebrow),
          title: slide.title,
          copy: str(slide.copy),
          image: slide.image,
          imagePosition: slide.imagePosition || "center center",
          video: slide.video ?? "",
          primaryCtaLabel: str(slide.primaryCtaLabel),
          primaryCtaHref: str(slide.primaryCtaHref),
          secondaryCtaLabel: str(slide.secondaryCtaLabel),
          secondaryCtaHref: str(slide.secondaryCtaHref),
          active: slide.active,
          sortOrder: slide.sortOrder,
        }
      : {
          badge: "",
          eyebrow: "",
          title: "",
          copy: "",
          image: "",
          imagePosition: "center center",
          video: "",
          primaryCtaLabel: "",
          primaryCtaHref: "",
          secondaryCtaLabel: "",
          secondaryCtaHref: "",
          active: true,
          sortOrder: nextSortOrder,
        },
  );

  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: [SLIDES_KEY] });
    void queryClient.invalidateQueries({ queryKey: ["storefront-home"] });
    toastMessage(message, "success");
    onClose();
  };

  const { mutate: save, isPending: saving } = useMutationApi<HeroSlide, Record<string, unknown>>(
    (data) => (slide ? { url: `${SLIDES_URL}/${slide.id}`, data } : { url: SLIDES_URL, data }),
    isNew ? "POST" : "PATCH",
    { onSuccess: () => done(isNew ? (isVideo ? "Vidéo ajoutée" : "Image ajoutée au carrousel") : isVideo ? "Vidéo enregistrée" : "Image enregistrée") },
  );
  const { mutate: remove, isPending: deleting } = useMutationApi<unknown, void>(
    () => ({ url: `${SLIDES_URL}/${slide?.id}` }),
    "DELETE",
    { onSuccess: () => done(isVideo ? "Vidéo supprimée" : "Image supprimée") },
  );

  function submit() {
    if (isVideo && !draft.video) return setErrors({ video: "Ajoutez la vidéo" });
    const result = validate(heroSlideSchema, { ...draft, title: draft.title.trim(), video: isVideo ? draft.video : "" });
    if (result.errors) return setErrors(result.errors);
    save(
      emptyToNull(result.data as Record<string, unknown>, [
        "badge",
        "eyebrow",
        "primaryCtaLabel",
        "primaryCtaHref",
        "secondaryCtaLabel",
        "secondaryCtaHref",
      ]),
    );
  }

  return (
    <Panel
      open
      onClose={onClose}
      title={isNew ? `Nouvelle ${noun}` : `Modifier la ${noun}`}
      footer={
        <EditorFooter
          isNew={isNew}
          saving={saving}
          deleting={deleting}
          onSave={submit}
          onCancel={onClose}
          onDelete={() => remove()}
          deleteLabel={`Supprimer la ${noun}`}
        />
      }
    >
      <div className="flex flex-col gap-4">
        {draft.image && !isVideo ? (
          <BannerPreview
            image={draft.image}
            imagePosition={draft.imagePosition}
            eyebrow={draft.eyebrow}
            badge={draft.badge}
            title={draft.title}
            primary={draft.primaryCtaLabel}
            secondary={draft.secondaryCtaLabel}
          />
        ) : null}

        {isVideo ? (
          <Section title="Vidéo">
            <div className="flex flex-col gap-4">
              <VideoField
                value={draft.video}
                onChange={(url) => set("video", url)}
                onCover={(url) => set("image", url)}
                error={errors.video}
              />
              <p className="text-[0.78rem] text-[#78716C]">
                Lue en boucle et sans le son, comme sur Instagram. Pour qu&apos;elle démarre vite en 4G, préférez une vidéo courte (moins de 30 s) en 1080p.
              </p>
            </div>
          </Section>
        ) : null}

        <Section title={isVideo ? "Image de couverture" : "Image"}>
          <div className="flex flex-col gap-4">
            {isVideo ? (
              <p className="text-[0.78rem] text-[#78716C]">Affichée le temps que la vidéo charge. Prise automatiquement dans la vidéo, remplaçable.</p>
            ) : null}
            <ImageField
              value={draft.image}
              onChange={(url) => set("image", url)}
              aspect="aspect-[16/9]"
              objectPosition={draft.imagePosition}
              error={errors.image}
            />
            {draft.image ? (
              <div className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="block text-[0.92rem] font-semibold text-[#1C1917]">Cadrage</span>
                  <span className="block text-[0.78rem] text-[#78716C]">La partie de la photo à garder visible.</span>
                </span>
                <FocusPicker value={draft.imagePosition} onChange={(value) => set("imagePosition", value)} />
              </div>
            ) : null}
          </div>
        </Section>

        <Section title="Textes">
          <div className="flex flex-col gap-4">
            <Field label="Titre" hint={isVideo ? "Facultatif : sans aucun texte, la vidéo s'affiche seule, en entier." : undefined} error={errors.title}>
              <TextInput value={draft.title} onChange={(event) => set("title", event.target.value)} placeholder="Ex. La nouvelle collection est là" />
            </Field>
            <Field label="Texte" hint="Facultatif — une phrase sous le titre.">
              <TextArea value={draft.copy} onChange={(event) => set("copy", event.target.value)} className="min-h-[88px]" />
            </Field>
            <div className="grid gap-3 min-[480px]:grid-cols-2">
              <Field label="Petit titre" hint="Au-dessus du titre">
                <TextInput value={draft.eyebrow} onChange={(event) => set("eyebrow", event.target.value)} placeholder="Nouveautés" />
              </Field>
              <Field label="Étiquette" hint="Ex. « Nouvelle collection »">
                <TextInput value={draft.badge} onChange={(event) => set("badge", event.target.value)} placeholder="Nouvelle collection" />
              </Field>
            </div>
          </div>
        </Section>

        <CtaFields draft={draft} set={set} />

        <Section title="Affichage">
          <SwitchRow
            label={isVideo ? "Visible sur l'accueil" : "Visible dans le carrousel"}
            hint={draft.active ? "Affichée sur la boutique" : "Masquée, conservée pour plus tard"}
            checked={draft.active}
            onChange={(checked) => set("active", checked)}
          />
        </Section>

        <div className="rounded-[18px] border border-[#ECE7E3] bg-white">
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-[0.88rem] font-bold text-[#57534E]"
          >
            Options avancées
            <ChevronDown className={cn("h-4 w-4 transition", moreOpen && "rotate-180")} />
          </button>
          {moreOpen ? (
            <div className="flex flex-col gap-4 border-t border-[#F1ECE8] p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-[0.92rem] font-semibold text-[#1C1917]">Position</span>
                  <span className="block text-[0.78rem] text-[#78716C]">Plus petit = affichée en premier</span>
                </span>
                <Stepper value={draft.sortOrder} onChange={(value) => set("sortOrder", value)} />
              </div>
              <Field label="Cadrage (valeur CSS)" hint="Ex. « center top » ou « 50% 30% ».">
                <TextInput
                  value={draft.imagePosition}
                  onChange={(event) => set("imagePosition", event.target.value)}
                  autoCapitalize="none"
                  className="font-mono text-[0.88rem]"
                />
              </Field>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}

/* ─── Éditeur de mise en avant ───────────────────────────────────────────── */

function SpotlightEditor({ spot, onClose }: { spot: Spotlight | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const isNew = spot === null;
  const { draft, set, errors, setErrors } = useDraft<SpotlightDraft>(() =>
    spot
      ? {
          badge: str(spot.badge),
          title: spot.title,
          copy: str(spot.copy),
          image: spot.image,
          primaryCtaLabel: str(spot.primaryCtaLabel),
          primaryCtaHref: str(spot.primaryCtaHref),
          secondaryCtaLabel: str(spot.secondaryCtaLabel),
          secondaryCtaHref: str(spot.secondaryCtaHref),
          active: spot.active,
        }
      : {
          badge: "",
          title: "",
          copy: "",
          image: "",
          primaryCtaLabel: "",
          primaryCtaHref: "",
          secondaryCtaLabel: "",
          secondaryCtaHref: "",
          active: true,
        },
  );

  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: [SPOTLIGHT_KEY] });
    void queryClient.invalidateQueries({ queryKey: ["storefront-home"] });
    toastMessage(message, "success");
    onClose();
  };

  const { mutate: save, isPending: saving } = useMutationApi<Spotlight, Record<string, unknown>>(
    (data) => (spot ? { url: `${SPOTLIGHT_URL}/${spot.id}`, data } : { url: SPOTLIGHT_URL, data }),
    isNew ? "POST" : "PATCH",
    { onSuccess: () => done(isNew ? "Mise en avant créée" : "Mise en avant enregistrée") },
  );
  const { mutate: remove, isPending: deleting } = useMutationApi<unknown, void>(
    () => ({ url: `${SPOTLIGHT_URL}/${spot?.id}` }),
    "DELETE",
    { onSuccess: () => done("Mise en avant supprimée") },
  );

  function submit() {
    const result = validate(spotlightSchema, { ...draft, title: draft.title.trim() });
    if (result.errors) return setErrors(result.errors);
    save(
      emptyToNull(result.data as Record<string, unknown>, [
        "badge",
        "primaryCtaLabel",
        "primaryCtaHref",
        "secondaryCtaLabel",
        "secondaryCtaHref",
      ]),
    );
  }

  return (
    <Panel
      open
      onClose={onClose}
      title={isNew ? "Nouvelle mise en avant" : "Mise en avant"}
      footer={
        <EditorFooter
          isNew={isNew}
          saving={saving}
          deleting={deleting}
          onSave={submit}
          onCancel={onClose}
          onDelete={() => remove()}
          deleteLabel="Supprimer la mise en avant"
        />
      }
    >
      <div className="flex flex-col gap-4">
        {draft.image ? (
          <BannerPreview image={draft.image} badge={draft.badge} title={draft.title} primary={draft.primaryCtaLabel} secondary={draft.secondaryCtaLabel} />
        ) : null}

        <Section title="Image">
          <ImageField value={draft.image} onChange={(url) => set("image", url)} aspect="aspect-[16/10]" error={errors.image} />
        </Section>

        <Section title="Textes">
          <div className="flex flex-col gap-4">
            <Field label="Titre" error={errors.title}>
              <TextInput value={draft.title} onChange={(event) => set("title", event.target.value)} placeholder="Ex. Le sérum best-seller" />
            </Field>
            <Field label="Texte" hint="Facultatif">
              <TextArea value={draft.copy} onChange={(event) => set("copy", event.target.value)} className="min-h-[88px]" />
            </Field>
            <Field label="Étiquette" hint="Ex. « Coup de projecteur »">
              <TextInput value={draft.badge} onChange={(event) => set("badge", event.target.value)} placeholder="Coup de projecteur" />
            </Field>
          </div>
        </Section>

        <CtaFields draft={draft} set={set} />

        <Section title="Affichage">
          <SwitchRow
            label="Visible"
            hint={draft.active ? "Affichée sur la boutique" : "Masquée, conservée pour plus tard"}
            checked={draft.active}
            onChange={(checked) => set("active", checked)}
          />
        </Section>
      </div>
    </Panel>
  );
}
