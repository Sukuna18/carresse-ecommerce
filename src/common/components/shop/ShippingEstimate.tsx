"use client";
import { Bike, MessageCircle, Plane, Ship, Store } from "lucide-react";
import { COURIER_GP, COURIER_OWN, COURIER_SHOP } from "@/lib/delivery";
import { useStorefrontSettings } from "./CurrencySwitcher";

/** Fiche produit : modes de livraison et délais. Le prix se convient sur WhatsApp. */
export default function ShippingEstimate() {
  const settings = useStorefrontSettings();
  if (!settings) return null;

  // Livraison hors site (Caresse) : la boutique ou le client choisit le livreur, prix vu avec lui.
  if (settings.deliveryMode === "courier") {
    return (
      <div className="mt-6 rounded-xl border border-shop-line p-4">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-shop-muted">Livraison</p>
        <ul className="mt-3 space-y-2.5">
          {[
            { icon: Bike, label: COURIER_SHOP.name },
            { icon: Store, label: COURIER_OWN.name },
            { icon: Plane, label: COURIER_GP.name },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 text-sm">
              <Icon size={18} className="shrink-0 text-shop-ink-soft" />
              <span className="font-semibold text-shop-ink">{label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-start gap-1.5 text-[0.72rem] leading-relaxed text-shop-muted">
          <MessageCircle size={14} className="mt-0.5 shrink-0" />
          Vous choisissez à la commande. Le prix de la livraison se convient directement avec le livreur (ou le GP pour l&apos;étranger), il n&apos;est pas payé sur le site.
        </p>
      </div>
    );
  }

  const modes = [
    { icon: Plane, label: "Express", delay: settings.expressDelay },
    { icon: Ship, label: "Fret", delay: settings.fretDelay },
  ];

  return (
    <div className="mt-6 rounded-xl border border-shop-line p-4">
      <p className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-shop-muted">Livraison</p>
      <ul className="mt-3 space-y-2.5">
        {modes.map(({ icon: Icon, label, delay }) => (
          <li key={label} className="flex items-center gap-3 text-sm">
            <Icon size={18} className="shrink-0 text-shop-ink-soft" />
            <span className="font-semibold text-shop-ink">{label}</span>
            <span className="text-shop-muted">· {delay}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-start gap-1.5 text-[0.72rem] leading-relaxed text-shop-muted">
        <MessageCircle size={14} className="mt-0.5 shrink-0" />
        Vous choisissez le mode à la commande ; les frais de livraison se règlent ensuite sur WhatsApp avec la boutique.
      </p>
    </div>
  );
}
