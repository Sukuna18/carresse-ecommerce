import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { verifyAuth } from "@/lib/auth";
import { storeFile } from "@/lib/storage";
import { VIDEO_MAX_BYTES, VIDEO_PATHNAME, VIDEO_TYPES } from "@/lib/banner-video";

const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** GET /api/upload/video — comment envoyer : "blob" (navigateur → Vercel Blob) ou "direct" (vers ce serveur). */
export async function GET(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  return NextResponse.json({ mode: blobEnabled() ? "blob" : "direct", maxBytes: VIDEO_MAX_BYTES });
}

/**
 * POST /api/upload/video — vidéo de bannière (admin).
 *  - JSON (Vercel Blob) : délivre le jeton qui permet au navigateur d'envoyer la vidéo
 *    directement dans le store, sans passer par nos fonctions (limitées à 4,5 Mo).
 *  - Vidéo brute (Content-Type = son type) : stockée sur le disque (serveur sans Blob).
 */
export async function POST(req: NextRequest) {
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();

  if (type === "application/json") {
    if (!blobEnabled()) return NextResponse.json({ message: "Stockage Vercel Blob non configuré" }, { status: 400 });
    try {
      const body = (await req.json()) as HandleUploadBody;
      const result = await handleUpload({
        request: req,
        body,
        onBeforeGenerateToken: async (pathname) => {
          if (!VIDEO_PATHNAME.test(pathname)) throw new Error("Nom de vidéo invalide");
          return { allowedContentTypes: Object.keys(VIDEO_TYPES), maximumSizeInBytes: VIDEO_MAX_BYTES, addRandomSuffix: true };
        },
      });
      return NextResponse.json(result);
    } catch (err) {
      return NextResponse.json({ message: err instanceof Error ? err.message : "Envoi refusé" }, { status: 400 });
    }
  }

  const ext = VIDEO_TYPES[type];
  if (!ext) return NextResponse.json({ message: "Format non supporté (MP4, MOV ou WebM)" }, { status: 415 });
  if (Number(req.headers.get("content-length") || 0) > VIDEO_MAX_BYTES) {
    return NextResponse.json({ message: "Vidéo trop lourde (80 Mo maximum)" }, { status: 413 });
  }
  const data = new Uint8Array(await req.arrayBuffer());
  if (!data.length) return NextResponse.json({ message: "Aucune vidéo" }, { status: 400 });
  if (data.length > VIDEO_MAX_BYTES) return NextResponse.json({ message: "Vidéo trop lourde (80 Mo maximum)" }, { status: 413 });
  const video = await storeFile(`videos/banner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`, data, type, "public");
  return NextResponse.json({ video });
}
