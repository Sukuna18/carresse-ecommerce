import { readPublicUpload } from "@/lib/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif" };

/** Photos envoyées depuis l'admin et stockées sur le serveur (voir src/lib/storage.ts). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const key = (await params).path.join("/");
  const type = TYPES[key.split(".").pop()?.toLowerCase() ?? ""];
  const data = type ? await readPublicUpload(key) : null;
  if (!data) return new Response("Introuvable", { status: 404 });
  return new Response(new Uint8Array(data), {
    // Noms de fichiers uniques : mis en cache un an.
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
