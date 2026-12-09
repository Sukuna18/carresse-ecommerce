import { BRAND } from "@/config/brand";
import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/site";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/common/components/ui/sonner";
import NextTopLoader from "nextjs-toploader";
import PwaRegister from "@/common/components/layout/PwaRegister";
import StoreHydration from "@/common/components/layout/StoreHydration";
import QueryProvider from "@/common/components/query-provider/QueryProvider";
import PullToRefresh from "@/common/components/layout/PullToRefresh";
import { startupImages } from "@/lib/splash";

// Titres : serif élégante, dans l'esprit du logo CARESSE.
// Polices dans le projet (plus téléchargées chez Google au build : une panne réseau bloquait la mise en ligne).
const display = localFont({
  src: "./fonts/cormorant-latin.woff2",
  variable: "--font-display",
  weight: "500 700",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-body",
  weight: "300 700",
  display: "swap",
});

export const metadata: Metadata = {
  // Adresse publique : liens absolus des images de partage, canonical, sitemap.
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND.name} — ${BRAND.tagline}`, template: `%s — ${BRAND.name}` },
  description: BRAND.description,
  // La boutique est indexée ; l'admin, le paiement, le compte et le suivi sont exclus (robots.txt + noindex).
  robots: { index: true, follow: true },
  openGraph: { type: "website", siteName: BRAND.name, locale: BRAND.locale },
  icons: {
    icon: [
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/icon-apple-touch.png",
  },
  // Ajoutée à l'écran d'accueil iOS : s'ouvre comme une app, nom de la boutique, écran de lancement.
  appleWebApp: { capable: true, title: BRAND.shortName, statusBarStyle: "default", startupImage: startupImages("shop") },
  formatDetection: { telephone: false },
  // Next ne pose que « mobile-web-app-capable » ; iOS a encore besoin de la balise Apple
  // pour utiliser les écrans de lancement (apple-touch-startup-image).
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: BRAND.colors.background,
  width: "device-width",
  initialScale: 1,
  // Comme nadirbeauty : l'app installée sur iOS gère elle-même la zone de la barre d'état
  // (sinon iOS 26 dessine la page dessous, avec un fondu flou).
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      // Couleurs de la marque (src/config/brand.ts) → jetons de la boutique (globals.css).
      style={
        {
          "--shop-accent": BRAND.colors.accent,
          "--shop-accent-dark": BRAND.colors.accentDark,
          "--shop-accent-soft": BRAND.colors.accentSoft,
          "--shop-ink": BRAND.colors.ink,
          "--shop-bg": BRAND.colors.background,
          "--shop-gold": BRAND.colors.gold,
          "--shop-nude": BRAND.colors.nude,
        } as React.CSSProperties
      }
    >
      <body
        className={`${display.variable} ${inter.variable} antialiased`}
        suppressHydrationWarning
      >
        <Toaster />
        <PwaRegister />
        <StoreHydration />
        {/* Barre de chargement : sans elle, l'app ajoutée à l'écran d'accueil iOS n'affiche aucun chargement. */}
        <NextTopLoader color={BRAND.colors.accent} height={3} showSpinner={false} shadow={`0 0 10px ${BRAND.colors.accent},0 0 5px ${BRAND.colors.accent}`} zIndex={9999} />
        <QueryProvider>
          {children}
          {/* Tirer pour recharger dans l'app installée (comme nadirbeauty). */}
          <PullToRefresh />
        </QueryProvider>
      </body>
    </html>
  );
}