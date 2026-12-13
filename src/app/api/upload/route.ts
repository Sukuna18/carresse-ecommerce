import { NextRequest, NextResponse } from "next/server";
import { storeFile } from "@/lib/storage";
import { verifyAuth } from "@/lib/auth";

const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp", "avif", "gif"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 Mo

async function uploadOne(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
  if (!ALLOWED_EXT.includes(ext)) {
    throw new Error(`Format non supporté : .${ext}`);
  }
  if (file.size > MAX_SIZE) {
    throw new Error("Fichier trop volumineux (max 5 Mo)");
  }

  const filename = `uploads/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  return storeFile(filename, new Uint8Array(await file.arrayBuffer()), file.type || "image/jpeg", "public");
}

export async function POST(req: NextRequest) {
  // Garde du proxy (proxy.ts) doublée ici : un envoi de fichier n'est jamais public.
  if (!(await verifyAuth(req))) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
  try {
    const formData = await req.formData();
    const files = formData.getAll("file").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ message: "Aucun fichier reçu" }, { status: 400 });
    }

    const urls: string[] = [];
    for (const file of files) {
      urls.push(await uploadOne(file));
    }

    return NextResponse.json({ urls, url: urls[0] }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors de l'upload";
    return NextResponse.json({ message }, { status: 400 });
  }
}
