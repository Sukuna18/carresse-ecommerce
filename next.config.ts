import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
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
    "/api/**/*": ["./node_modules/pdfkit/js/data/**/*"],
  },
  // Ancienne page « Suivre ma commande » (référence + e-mail) : le suivi passe par
  // le lien signé ou par « Mon compte » (commandes de ce téléphone / du compte).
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