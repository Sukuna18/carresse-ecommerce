"use client";
import { useStorefrontSettings } from "./CurrencySwitcher";
import { PAYMENT_LABELS } from "@/lib/payments";
import { BRAND } from "@/config/brand";
import Link from "next/link";
import { SHOP_WHATSAPP, shopWhatsappUrl } from "@/lib/shop-info";
import { Logo } from "./ShopHeader";
import TrustBar from "./TrustBar";

const COLUMNS = [
  {
    title: "Boutique",
    links: [
      { label: "Tous les produits", href: "/produits" },
      { label: "Nouveautés", href: "/produits?sort=new" },
      { label: "Promos", href: "/produits?promo=1" },
      { label: "Catégories", href: "/collections" },
    ],
  },
  {
    title: "Mon compte",
    links: [
      { label: "Se connecter", href: "/compte" },
      { label: "Mon panier", href: "/panier" },
      { label: "Suivre ma commande", href: "/compte" },
    ],
  },
  {
    title: "Contact",
    links: [{ label: `WhatsApp ${SHOP_WHATSAPP}`, href: shopWhatsappUrl() }],
  },
];

/** Moyens de paiement réellement proposés (réglages de la boutique). */
function FooterPayments() {
  const methods = useStorefrontSettings()?.paymentMethods ?? [];
  if (!methods.length) return null;
  return (
    <div className="mt-6 flex flex-wrap gap-2 text-[0.7rem] font-semibold">
      {methods.map((m) => (
        <span key={m} className="rounded-md bg-white/10 px-2.5 py-1 text-white">{PAYMENT_LABELS[m]}</span>
      ))}
    </div>
  );
}

export default function ShopFooter() {
  return (
    <footer className="mt-16">
      <div className="bg-shop-nude/50 py-10">
        <TrustBar />
      </div>
      <div className="bg-shop-ink text-white/70">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              {BRAND.about}
            </p>
            <FooterPayments />
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="mb-4 text-[0.72rem] font-bold uppercase tracking-[0.16em] text-white">{col.title}</p>
              <ul className="space-y-2.5 text-sm">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.href.startsWith("https://") ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-white">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="transition-colors hover:text-white">{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-4 py-6 text-center text-xs text-white/50 sm:px-6 lg:px-8">
            © {new Date().getFullYear()} {BRAND.name} — Tous droits réservés.
          </p>
        </div>
      </div>
    </footer>
  );
}
