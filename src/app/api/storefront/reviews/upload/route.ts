import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { detectImage, stripImageMetadata } from "@/lib/image-upload";
import { storeFile } from "@/lib/storage";
import { clientIp, memoryLimit } from "@/lib/reviews";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * POST /api/storefront/reviews/upload — photo jointe à un avis (sans compte) :
 * limitée par visiteur, vraie image seulement (JPG, PNG, WebP), 5 Mo maximum,
 * position GPS et autres métadonnées retirées avant publication.
 */
export async function POST(req: NextRequest) {
  if (!memoryLimit(`review-photo:${clientIp(req)}`, 300, 60 * 60 * 1000)) {
    return NextResponse.json({ message: "Trop d'envois pour le moment, réessayez plus tard." }, { status: 429 });
  }
  try {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return NextResponse.json({ message: "Aucune photo" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ message: "Photo trop lourde (5 Mo maximum)" }, { status: 413 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const image = detectImage(bytes);
    // L'AVIF ne peut pas être nettoyé de sa position ici : refusé.
    if (!image || image.ext === "avif") return NextResponse.json({ message: "Format non supporté (JPG, PNG ou WebP)" }, { status: 400 });

    const key = `uploads/review-${Date.now()}-${randomBytes(6).toString("hex")}.${image.ext}`;
    const url = await storeFile(key, stripImageMetadata(bytes, image.type), image.type, "public");
    return NextResponse.json({ url }, { status: 201 });
  } catch (err) {
    console.error("[storefront/reviews/upload]", err);
    return NextResponse.json({ message: "Envoi de la photo impossible" }, { status: 500 });
  }
}
