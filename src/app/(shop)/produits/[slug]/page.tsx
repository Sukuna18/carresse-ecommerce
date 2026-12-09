import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SITE_URL, absoluteUrl } from "@/lib/site";
import ProductDetailContent from "@/common/components/shop/ProductDetailContent";

// Une seule lecture en base pour les métadonnées et les données structurées.
const getProduct = cache((slug: string) =>
  prisma.product.findUnique({
    where: { slug },
    select: { name: true, subtitle: true, description: true, image: true, images: true, price: true, stock: true, isPreorder: true, disabled: true, category: true },
  }),
);

function summary(text: string, max = 155) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = decodeURIComponent((await params).slug);
  const product = await getProduct(slug);
  // Décidé dès les métadonnées : la page 404 part avec le code HTTP 404.
  if (!product || product.disabled) notFound();
  const description = summary(product.description || product.subtitle || product.name);
  const url = `${SITE_URL}/produits/${encodeURIComponent(slug)}`;
  const images = [product.image, ...product.images].filter(Boolean).slice(0, 4);
  return {
    title: product.name,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title: product.name, description, images },
    twitter: { card: "summary_large_image", title: product.name, description, images },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(decodeURIComponent(slug));
  // Produit inexistant ou masqué : vraie page 404 (code HTTP 404, utile pour Google).
  if (!product || product.disabled) notFound();

  // Données structurées « Product » : Google peut afficher le prix et la disponibilité.
  const jsonLd =
    product
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: summary(product.description || product.subtitle || product.name, 500),
          image: [product.image, ...product.images].filter(Boolean).map(absoluteUrl),
          category: product.category,
          offers: {
            "@type": "Offer",
            url: `${SITE_URL}/produits/${encodeURIComponent(decodeURIComponent(slug))}`,
            priceCurrency: "XOF",
            price: Math.round(Number(product.price)),
            availability:
              product.stock > 0 ? "https://schema.org/InStock" : product.isPreorder ? "https://schema.org/PreOrder" : "https://schema.org/OutOfStock",
          },
        }
      : null;

  return (
    <>
      {jsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      ) : null}
      <ProductDetailContent slug={slug} />
    </>
  );
}
