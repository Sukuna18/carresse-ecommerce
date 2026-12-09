"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Film, RefreshCw, Trash2 } from "lucide-react";
import { Btn } from "@/common/components/admin/kit";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { VIDEO_MAX_BYTES as MAX_BYTES, VIDEO_TYPES } from "@/lib/banner-video";

const TYPES = Object.keys(VIDEO_TYPES);

/** Première image de la vidéo (lue dans le fichier, sur l'appareil), en JPEG. null si impossible. */
async function coverFromFile(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("lecture impossible"));
    });
    // Un dixième de seconde : évite une première image noire.
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = Math.min(0.1, (video.duration || 1) / 2);
    });
    const scale = Math.min(1, 1280 / (video.videoWidth || 1280));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || 1280) * scale);
    canvas.height = Math.round((video.videoHeight || 720) * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envoi direct à notre serveur (sans Vercel Blob), avec progression. */
function sendDirect(file: File, onProgress: (percent: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload/video");
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: { video?: string; message?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // réponse vide
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.video) resolve(body.video);
      else reject(new Error(body.message || "Envoi de la vidéo impossible"));
    };
    xhr.onerror = () => reject(new Error("Pas de connexion internet. Vérifiez votre connexion puis réessayez."));
    xhr.send(file);
  });
}

/**
 * Choix d'une vidéo de bannière (repris du starter). Sur Vercel, envoyée directement du
 * navigateur vers Vercel Blob (nos fonctions sont limitées à 4,5 Mo) ; sinon, à notre serveur.
 * La couverture est tirée de la première image, sur l'appareil.
 */
export function VideoField({
  value,
  onChange,
  onCover,
  aspect = "aspect-[16/9]",
  error,
}: {
  value: string;
  onChange: (url: string) => void;
  /** Couverture tirée de la première image de la vidéo. */
  onCover?: (url: string) => void;
  aspect?: string;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      toastMessage("Format non supporté (MP4, MOV ou WebM)", "error");
      return;
    }
    if (file.size > MAX_BYTES) {
      toastMessage("Vidéo trop lourde (80 Mo maximum). Raccourcissez-la ou exportez-la en qualité moindre.", "error");
      return;
    }
    setProgress(0);
    try {
      const { data: how } = await myAxios.get<{ mode: "blob" | "direct" }>("/upload/video");
      const ext = VIDEO_TYPES[file.type];
      const video =
        how.mode === "blob"
          ? (
              await upload(`videos/banner-${Date.now()}.${ext}`, file, {
                access: "public",
                handleUploadUrl: "/api/upload/video",
                contentType: file.type,
                multipart: file.size > 10 * 1024 * 1024,
                onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
              })
            ).url
          : await sendDirect(file, setProgress);

      // Couverture : première image de la vidéo, envoyée comme une photo.
      setProgress(null);
      setOptimizing(true);
      const cover = onCover ? await coverFromFile(file) : null;
      if (cover) {
        const body = new FormData();
        body.append("file", new File([cover], "couverture.jpg", { type: "image/jpeg" }));
        const { data } = await myAxios.post<{ urls: string[] }>("/upload", body);
        if (data.urls?.[0]) onCover?.(data.urls[0]);
      }
      onChange(video);
      toastMessage("Vidéo envoyée", "success");
    } catch (err) {
      console.error("[video upload]", err);
      toastMessage(err instanceof Error ? err.message : "Envoi de la vidéo impossible. Vérifiez votre connexion puis réessayez.", "error");
    } finally {
      setProgress(null);
      setOptimizing(false);
    }
  }

  const uploading = progress !== null || optimizing;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm"
        className="sr-only"
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-[18px] border bg-[#F3EEEB]",
          aspect,
          value ? "border-[#ECE7E3]" : "border-dashed border-[#D6CCC6]",
          error && "border-[#B91C1C]",
        )}
      >
        {value ? (
          <video src={value} muted loop autoPlay playsInline controls className="h-full w-full bg-black object-cover" />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#78716C] transition hover:bg-[#EFE9E5]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-shop-accent shadow-sm">
              <Film className="h-5 w-5" />
            </span>
            <span className="text-[0.9rem] font-bold text-[#1C1917]">Ajouter une vidéo</span>
            <span className="text-[0.78rem]">MP4 ou MOV, 80 Mo maximum, jouée sans le son</span>
          </button>
        )}
        {uploading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 px-6">
            <span className="text-[0.86rem] font-bold text-shop-accent">{optimizing ? "Préparation de la couverture…" : `Envoi… ${progress} %`}</span>
            <span className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[#EFE9E5]">
              <span className={cn("block h-full rounded-full bg-shop-accent transition-all", optimizing && "animate-pulse")} style={{ width: optimizing ? "100%" : `${progress}%` }} />
            </span>
            
          </div>
        ) : null}
      </div>
      {error ? <p className="text-[0.8rem] font-semibold text-[#B91C1C]">{error}</p> : null}
      {value ? (
        <div className="flex gap-2">
          <Btn size="sm" block onClick={() => inputRef.current?.click()} disabled={uploading}>
            <RefreshCw />
            Remplacer
          </Btn>
          <Btn size="sm" variant="danger" onClick={() => onChange("")} aria-label="Retirer la vidéo" disabled={uploading}>
            <Trash2 />
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

/** Photo ou vidéo, pour une bannière. */
export function MediaKindPicker({
  value,
  onChange,
  labels = { photo: "Photo", video: "Vidéo" },
}: {
  value: "photo" | "video";
  onChange: (value: "photo" | "video") => void;
  labels?: { photo: string; video: string };
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5 rounded-[14px] bg-[#F3EFEC] p-1.5" role="radiogroup" aria-label="Type de média">
      {(
        [
          { value: "photo", label: labels.photo },
          { value: "video", label: labels.video },
        ] as const
      ).map((item) => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={value === item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            "min-h-10 rounded-[10px] text-[0.86rem] font-semibold transition",
            value === item.value ? "bg-white text-shop-accent shadow-sm" : "text-[#57534E]",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
