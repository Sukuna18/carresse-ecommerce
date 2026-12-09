import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import CollectionDetailContent from "@/common/components/shop/CollectionDetailContent";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = decodeURIComponent((await params).slug);
  const collection = await prisma.collection.findUnique({ where: { slug }, select: { name: true, description: true, image: true } });
  if (!collection) notFound();
  const description = (collection.description || `Découvrez la collection ${collection.name}.`).replace(/\s+/g, " ").slice(0, 155);
  const url = `${SITE_URL}/collections/${encodeURIComponent(slug)}`;
  return {
    title: collection.name,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title: collection.name, description, images: collection.image ? [collection.image] : undefined },
  };
}

export default async function CollectionDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const exists = await prisma.collection.findUnique({ where: { slug: decodeURIComponent(slug) }, select: { id: true } });
  if (!exists) notFound();
  return <CollectionDetailContent slug={slug} />;
}
