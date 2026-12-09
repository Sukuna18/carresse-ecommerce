import { BRAND } from "@/config/brand";

/** App « <Boutique> Admin », installée à part de la boutique (icône rouge « ADMIN »). */
export function GET() {
  const manifest = {
    id: "/admin",
    name: `${BRAND.name} — Admin`,
    short_name: `${BRAND.shortName} Admin`,
    description: "Espace boutique : commandes, alertes, produits.",
    lang: "fr",
    start_url: "/admin/commandes",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BRAND.colors.ink,
    theme_color: "#F6F4F2",
    icons: [
      { src: "/icons/admin-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/admin-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/admin-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
