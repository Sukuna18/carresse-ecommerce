"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { Loader2 } from "lucide-react";
import myAxios from "@/lib/axios/myAxios";
import { useCartStore } from "@/store/useCartStore";
import { savePrefill, type CheckoutPrefill } from "@/lib/checkout-draft";
import type { CartItem } from "@/store/useCartStore";

type Draft = { items: Omit<CartItem, "key">[]; contact: CheckoutPrefill; recovered: boolean };

/**
 * Lien de récupération envoyé sur WhatsApp (« Votre panier vous attend ici ») :
 * remet le panier sur ce téléphone (prix du catalogue), pré-remplit le contact
 * et ouvre le checkout.
 */
export default function RecoverCart({ id, token }: { id: string; token: string }) {
  const router = useRouter();
  const replaceItems = useCartStore((s) => s.replaceItems);
  const [problem, setProblem] = useState<"invalid" | "empty" | null>(null);

  useEffect(() => {
    let cancelled = false;
    myAxios
      .get<Draft>(`/storefront/checkout-draft/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}`)
      .then(({ data }) => {
        if (cancelled) return;
        if (data.items.length === 0) return setProblem("empty");
        replaceItems(data.items);
        savePrefill(data.contact);
        router.replace("/checkout");
      })
      .catch(() => !cancelled && setProblem("invalid"));
    return () => {
      cancelled = true;
    };
  }, [id, token, replaceItems, router]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      {problem ? (
        <>
          <p className="max-w-sm text-base font-semibold text-shop-ink">
            {problem === "empty"
              ? "Les articles de ce panier ne sont plus disponibles."
              : "Ce lien a expiré ou n'est pas valide."}
          </p>
          <Link href="/produits" className="rounded-full bg-shop-ink px-6 py-3 text-sm font-bold text-white hover:bg-shop-accent">
            Voir les produits
          </Link>
        </>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-shop-accent" />
          <p className="text-sm text-shop-muted">Nous retrouvons votre panier…</p>
        </>
      )}
    </main>
  );
}
