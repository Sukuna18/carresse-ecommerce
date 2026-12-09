"use client";

/**
 * Small editing helpers shared by the Collections, Bannières and Réductions pages, drawn in
 * the same visual language as `kit.tsx`: an image picker (upload or paste a
 * link), a panel footer with a two-step delete, and zod error mapping.
 */

import { useRef, useState, type DragEvent } from "react";
import { ImagePlus, Link2, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { ZodType } from "zod";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { Btn, TextInput } from "@/common/components/admin/kit";

/* ─── Image picker ────────────────────────────────────────────────────────── */

export function ImageField({
  value,
  onChange,
  aspect = "aspect-[4/3]",
  objectPosition,
  error,
}: {
  value: string;
  onChange: (url: string) => void;
  /** Tailwind aspect class of the preview box. */
  aspect?: string;
  objectPosition?: string;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [showUrl, setShowUrl] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Même endpoint que l'ancien ImageUploader : POST /api/upload → { urls: string[] } (Vercel Blob).
  async function handleFile(file: File | undefined) {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    setUploading(true);
    try {
      const { data } = await myAxios.post<{ urls: string[] }>("/upload", body);
      if (data.urls?.[0]) onChange(data.urls[0]);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(msg ?? "Échec de l'envoi de l'image", "error");
    } finally {
      setUploading(false);
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif"
        className="sr-only"
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "relative w-full overflow-hidden rounded-[18px] border bg-[#F3EEEB]",
          aspect,
          value ? "border-[#ECE7E3]" : "border-dashed border-[#D6CCC6]",
          dragging && "border-shop-accent ring-2 ring-shop-accent/20",
          error && "border-[#B91C1C]",
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-full w-full object-cover" style={{ objectPosition }} />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#78716C] transition hover:bg-[#EFE9E5]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-shop-accent shadow-sm">
              <ImagePlus className="h-5 w-5" />
            </span>
            <span className="text-[0.9rem] font-bold text-[#1C1917]">Ajouter une image</span>
            <span className="text-[0.78rem]">Touchez pour choisir une photo</span>
          </button>
        )}
        {uploading ? (
          <div className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="h-6 w-6 animate-spin text-shop-accent" />
          </div>
        ) : null}
      </div>

      {value ? (
        <div className="flex gap-2">
          <Btn size="sm" block onClick={() => inputRef.current?.click()} disabled={uploading}>
            <RefreshCw />
            Remplacer
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => setShowUrl((open) => !open)} aria-label="Coller un lien d'image">
            <Link2 />
          </Btn>
          <Btn size="sm" variant="danger" onClick={() => onChange("")} aria-label="Retirer l'image">
            <Trash2 />
          </Btn>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowUrl((open) => !open)}
          className="min-h-11 self-start text-[0.84rem] font-semibold text-shop-accent underline-offset-2 hover:underline"
        >
          {showUrl ? "Masquer le lien" : "Ou coller le lien d'une image"}
        </button>
      )}

      {showUrl ? (
        <TextInput
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          placeholder="https://…"
          inputMode="url"
          aria-label="Lien de l'image"
        />
      ) : null}
      {error ? <span className="text-[0.78rem] font-semibold text-[#B91C1C]">{error}</span> : null}
    </div>
  );
}

/* ─── Panel footer: save + two-step delete ────────────────────────────────── */

export function EditorFooter({
  isNew,
  saving,
  deleting,
  onSave,
  onCancel,
  onDelete,
  deleteLabel = "Supprimer",
}: {
  isNew: boolean;
  saving: boolean;
  deleting: boolean;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
  deleteLabel?: string;
}) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="flex w-full flex-col gap-2">
        <p className="text-[0.86rem] font-semibold text-[#991B1B]">{deleteLabel} définitivement ? Cette action est irréversible.</p>
        <div className="flex gap-2">
          <Btn block onClick={() => setConfirming(false)} disabled={deleting}>
            Non, garder
          </Btn>
          <Btn block className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" loading={deleting} onClick={onDelete}>
            Oui, supprimer
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <>
      {isNew ? (
        <Btn onClick={onCancel}>Annuler</Btn>
      ) : (
        <Btn variant="danger" onClick={() => setConfirming(true)} aria-label={deleteLabel}>
          <Trash2 />
          <span className="hidden min-[400px]:inline">Supprimer</span>
        </Btn>
      )}
      <Btn variant="primary" block loading={saving} onClick={onSave}>
        {isNew ? "Créer" : "Enregistrer"}
      </Btn>
    </>
  );
}

/* ─── Validation helpers ──────────────────────────────────────────────────── */

export type FieldErrors = Partial<Record<string, string>>;

/** Validates `values` against `schema`; returns the parsed data or per-field errors. */
export function validate<T>(schema: ZodType<T>, values: unknown): { data: T; errors: null } | { data: null; errors: FieldErrors } {
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data, errors: null };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (!errors[key]) errors[key] = issue.message;
  }
  return { data: null, errors };
}

/** Turns "Soins été" into "soins-ete". */
export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
