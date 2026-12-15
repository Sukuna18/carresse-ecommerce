"use client";
import { useCartStore } from "@/store/useCartStore";
import { useShopPrices } from "@/store/useCurrencyStore";

export default function CheckoutSummary({
  discount,
  livraisonLabel = "Livraison",
  livraisonFee = null,
  livraisonNote = "sur WhatsApp",
  total,
  payNote,
  paymentFee = 0,
  paymentFeeLabel = "Frais de paiement",
}: {
  discount: number;
  livraisonLabel?: string;
  /** Frais payés avec la commande ; null : réglés à part sur WhatsApp. */
  livraisonFee?: number | null;
  /** Ce qui s'affiche à la place du prix quand la livraison n'est pas encaissée. */
  livraisonNote?: string;
  total: number;
  /** Rappel sous le total (ex. montant payé chez PayPal). */
  payNote?: string | null;
  /** Frais du moyen de paiement choisi (PayPal), compris dans le total. */
  paymentFee?: number;
  paymentFeeLabel?: string;
}) {
  // Montants reçus déjà dans la devise du client (commande passée et payée dans cette devise).
  const shop = useShopPrices();
  const formatPrice = shop.format;
  const items = useCartStore((s) => s.items);
  const subtotal = shop.subtotal(items);

  return (
    <div className="lg:col-span-1">
      <div className="sticky top-24 rounded-lg border border-stone-200 p-6">
        <h2 className="mb-4 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-shop-ink">Récapitulatif</h2>
        <div className="space-y-3">
          {items.map((it) => (
            <div key={it.key} className="flex justify-between text-[0.82rem]">
              <span className="text-stone-600">{it.name} × {it.quantity}</span>
              <span className="font-medium">{formatPrice(shop.unit(it) * it.quantity)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2 border-t border-stone-200 pt-4">
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">Sous-total</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-green-700">Remise</span>
              <span className="text-green-700">−{formatPrice(discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">{livraisonLabel}</span>
            {livraisonFee == null ? (
              <span className="text-stone-500">{livraisonNote}</span>
            ) : (
              <span>{livraisonFee > 0 ? formatPrice(livraisonFee) : "Offerte"}</span>
            )}
          </div>
          {paymentFee > 0 ? (
            <div className="flex justify-between text-sm">
              <span className="text-stone-500">{paymentFeeLabel}</span>
              <span>{formatPrice(paymentFee)}</span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-stone-200 pt-3">
            <span className="font-medium">Total</span>
            <span className="font-display font-extrabold tracking-tight text-[1.3rem] text-shop-ink">{formatPrice(total)}</span>
          </div>
          {payNote ? <p className="text-right text-[0.72rem] text-stone-500">{payNote}</p> : null}
        </div>
      </div>
    </div>
  );
}