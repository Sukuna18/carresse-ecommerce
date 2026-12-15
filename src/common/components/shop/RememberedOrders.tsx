"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Package, PackageSearch } from "lucide-react";
import { readRememberedOrders, rememberedOrderHref, type RememberedOrder } from "@/lib/my-orders";
import { formatAmount, orderCurrency } from "@/lib/currency";
import { orderLabel } from "@/lib/order-label";

/**
 * Commandes passées depuis cet appareil, avec leur lien de suivi signé.
 * « account » : sur « Mon compte » sans être connecté (avec un rappel que
 * créer un compte les y rattache).
 */
export default function RememberedOrders({ variant = "tracking" }: { variant?: "tracking" | "account" }) {
  const [orders, setOrders] = useState<RememberedOrder[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // localStorage n'est lisible qu'après le montage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrders(readRememberedOrders());
    setReady(true);
  }, []);

  if (!ready) return null;
  if (orders.length === 0) {
    return variant === "account" ? (
      <div className="mb-6 flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-shop-line">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-shop-accent-soft text-shop-accent">
          <PackageSearch size={20} />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-bold text-shop-ink">Suivre une commande</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-shop-muted">
            Les commandes passées sur ce téléphone apparaissent ici. Sinon, ouvrez le lien de suivi reçu après votre commande
            (e-mail ou WhatsApp), ou connectez-vous si vous avez commandé avec votre compte.
          </span>
        </span>
      </div>
    ) : null;
  }

  return (
    <div className="mb-6 rounded-2xl bg-white p-4 ring-1 ring-shop-line sm:p-5">
      <div className="mb-1 flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-shop-accent-soft text-shop-accent">
          <Package size={20} />
        </span>
        <div>
          <p className="text-sm font-bold text-shop-ink">Mes commandes sur cet appareil</p>
          <p className="text-xs text-shop-muted">
            {orders.length} commande{orders.length > 1 ? "s" : ""} passée{orders.length > 1 ? "s" : ""} sans compte
          </p>
        </div>
      </div>
      <ul className="divide-y divide-shop-line">
        {orders.map((o) => (
          <li key={o.reference}>
            <Link href={rememberedOrderHref(o)} className="flex items-center gap-3 py-3 hover:text-shop-accent">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-sm font-bold text-shop-ink">{orderLabel(o)}</span>
                <span className="text-xs text-shop-muted">
                  {new Date(o.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                </span>
              </span>
              <span className="text-sm font-bold text-shop-ink">{formatAmount(o.total, orderCurrency(o))}</span>
              <span className="rounded-full bg-shop-ink px-3 py-1 text-[0.7rem] font-bold text-white">Suivre</span>
            </Link>
          </li>
        ))}
      </ul>
      {variant === "account" ? (
        <p className="mt-2 rounded-xl bg-shop-bg px-3 py-2 text-xs text-shop-ink-soft">
          💡 Créez un compte ou connectez-vous ci-dessous : ces commandes y seront rattachées automatiquement.
        </p>
      ) : null}
    </div>
  );
}
