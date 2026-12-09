import { BRAND } from "@/config/brand";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import AdminShell from "./AdminShell";
import { startupImages } from "@/lib/splash";

/**
 * L'admin s'installe comme une app à part (« <Boutique> Admin ») sur l'écran
 * d'accueil : nécessaire sur iPhone pour recevoir les alertes de commande.
 */
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
  manifest: "/admin.webmanifest",
  // Icône et écran de lancement propres à l'admin (rouge, « ADMIN »), distincts de la boutique.
  icons: {
    icon: [{ url: "/icons/admin-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/icons/admin-apple-touch.png",
  },
  appleWebApp: { capable: true, title: `${BRAND.shortName} Admin`, statusBarStyle: "default", startupImage: startupImages("admin") },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
