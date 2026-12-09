import { BRAND } from "@/config/brand";
import type { Metadata } from "next";
import { startupImages } from "@/lib/splash";

/**
 * Connexion admin : jamais indexée, et installée depuis ici elle donne l'app
 * « <Boutique> Admin » (même icône et écran de lancement que l'admin).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  manifest: "/admin.webmanifest",
  icons: {
    icon: [{ url: "/icons/admin-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/icons/admin-apple-touch.png",
  },
  appleWebApp: { capable: true, title: `${BRAND.shortName} Admin`, statusBarStyle: "default", startupImage: startupImages("admin") },
};

export default function FullScreenLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
