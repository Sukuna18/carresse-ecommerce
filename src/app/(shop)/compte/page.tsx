import type { Metadata } from "next";
import CompteContent from "@/common/components/shop/CompteContent";

export const metadata: Metadata = {
  title: "Mon compte",
  robots: { index: false, follow: false },
};

export default function ComptePage() {
  return <CompteContent />;
}
