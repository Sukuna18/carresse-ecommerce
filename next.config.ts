import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Ne pas annoncer la technologie du serveur (X-Powered-By: Next.js).
  poweredByHeader: false,
  // Le build vérifie le code de l'appli seulement : tests et e2e ne sont pas copiés dans l'image Docker.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  // Build autonome (image Docker construite par GitHub Actions) : server.js + le
  // strict nécessaire de node_modules, sans pnpm ni code source sur le serveur.
  // Pas sur Vercel : il empaquette lui-même les fonctions, et le build autonome
  // (liens symboliques pnpm) y produit un paquet refusé.
  output: process.env.VERCEL ? undefined : "standalone",
  // Racine du projet explicite (un autre package-lock.json existe plus haut sur le WSL).
  outputFileTracingRoot: root,
  turbopack: { root },
  // pdfkit lit ses polices (.afm) sur le disque à l'exécution : hors bundle,
  // et ses fichiers de polices sont ajoutés au build autonome.
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    // + logo officiel de la facture PDF (lu sur le disque).
    "/api/**/*": ["./node_modules/pdfkit/js/data/**/*", "./public/brand/**/*"],
  },
  // Ancienne page « Suivre ma commande » (référence + e-mail) : le suivi passe par
  // le lien signé ou par « Mon compte » (commandes de ce téléphone / du compte).
  // Suivi de commande et factures : jamais d'adresse complète (avec le jeton ?t=) envoyée à un
  // autre site, jamais d'indexation ni de copie en cache partagé.
  async headers() {
    const privatePage = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    // Politique de contenu (comme jamal_nadir), en production seulement (`next dev` a besoin d'eval).
    // Scripts et connexions restent sur ce site : un script injecté ne peut ni charger du code
    // d'ailleurs ni envoyer des données dehors. Stripe (carte) est la seule exception ; PayPal et Wave
    // sont des redirections, pas des scripts. Les scripts « inline » restent nécessaires à Next.js.
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.js.stripe.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://images.unsplash.com https://*.stripe.com",
      "font-src 'self' data:",
      "connect-src 'self' https://api.stripe.com",
      "media-src 'self' blob:",
      "frame-src 'self' https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; ");
    const strict = process.env.NODE_ENV === "production";
    // Partout : HTTPS imposé, pas d'affichage dans la page d'un autre site (clickjacking de l'admin),
    // types de fichiers respectés, adresse des pages non transmise aux autres sites.
    const everywhere = [
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: strict ? csp : "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
    ];
    return [
      // En premier : les règles suivantes (pages privées) remplacent la même clé.
      { source: "/:path*", headers: everywhere },
      { source: "/commande/:path*", headers: privatePage },
      { source: "/api/invoice/:path*", headers: privatePage },
      { source: "/api/storefront/orders/:path*", headers: privatePage },
      { source: "/paypal/:path*", headers: privatePage },
    ];
  },
  async redirects() {
    return [{ source: "/suivi", destination: "/compte", permanent: false }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "*.private.blob.vercel-storage.com" },
    ],
  },
};

export default nextConfig;