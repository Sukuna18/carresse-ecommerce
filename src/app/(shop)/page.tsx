import { BRAND } from "@/config/brand";
import type { Metadata } from "next";
import StorefrontHome from "@/common/components/shop/StorefrontHome";

export const metadata: Metadata = {
  title: { absolute: `${BRAND.name} — ${BRAND.tagline}` },
  alternates: { canonical: "/" },
  description: "Nouveautés, promos et catégories : commandez en quelques clics et suivez votre colis.",
};

export default function HomePage() {
  return <StorefrontHome />;
}