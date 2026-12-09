"use client";
import { MessageCircle, Plane, Ship } from "lucide-react";
import { useStorefrontSettings } from "./CurrencySwitcher";

/** Fiche produit : modes de livraison et délais. Le prix se convient sur WhatsApp. */
export default function ShippingEstimate() {
  const settings = useStorefrontSettings();
  if (!settings) return null;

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
