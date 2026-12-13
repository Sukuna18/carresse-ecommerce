import { BRAND } from "@/config/brand";
import type { Metadata } from "next";
import StorefrontHome from "@/common/components/shop/StorefrontHome";

export const metadata: Metadata = {
  title: { absolute: `${BRAND.name} — ${BRAND.tagline}` },
  alternates: { canonical: "/" },
  description: BRAND.description,
};

export default function HomePage() {
  return <StorefrontHome />;
}