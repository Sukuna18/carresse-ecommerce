"use client";

import { useState } from "react";
import customerAxios from "@/lib/axios/customerAxios";
import { paypalEurFor } from "@/lib/paypal-rate";
import { useCurrency } from "@/store/useCurrencyStore";

/** Logo PayPal (le « P »), au format des autres logos de paiement. */
export function PayPalMark({ size = 40 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[22%] bg-white ring-1 ring-shop-line" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/payments/paypal.svg" alt="PayPal" style={{ width: size * 0.6, height: size * 0.6 }} />
    </span>
  );
}

/** Montant payé chez PayPal, en euros (« 167,70 € »), depuis un total dans la devise de la commande. */
export function paypalEuros(total: number, currency: string | null = "XOF", xofRate = 1) {
  return `${paypalEurFor(total, currency, xofRate).replace(".", ",")} €`;
}

/** Démarre le paiement PayPal d'une commande : le client part sur la page PayPal, puis revient. */
export async function goToPayPal(reference: string, token: string | null) {
  const query = token ? `?t=${encodeURIComponent(token)}` : "";
  try {
    const { data } = await customerAxios.post<{ approveUrl?: string }>(`/storefront/orders/${encodeURIComponent(reference)}/paypal${query}`);
    if (!data.approveUrl) throw new Error();
    window.location.href = data.approveUrl;
  } catch (error) {
    const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
    throw new Error(message ?? "PayPal ne répond pas. Réessayez dans un instant.");
  }
}

/** « Payer avec PayPal » pour une commande pas encore payée (page de la commande). */
export function PayPalButton({
  reference,
  token,
  total,
  currency: orderCurrency = "XOF",
  xofRate = 1,
  cancelled = false,
}: {
  reference: string;
  token: string | null;
  /** Total dans la devise de la commande. */
  total: number;
  currency?: string | null;
  xofRate?: number;
  cancelled?: boolean;
}) {
  const visitor = useCurrency();
  const currency = orderCurrency === "XOF" || !orderCurrency ? visitor : orderCurrency;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      {cancelled ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Paiement PayPal interrompu : vous n&apos;avez pas été débité. Vous pouvez réessayer.</p>
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await goToPayPal(reference, token);
          } catch (err) {
            setError(err instanceof Error ? err.message : "PayPal ne répond pas.");
            setBusy(false);
          }
        }}
        // Couleurs officielles du bouton PayPal.
        className="flex min-h-12 w-full items-center justify-center rounded-full px-5 text-[0.92rem] font-extrabold disabled:opacity-60"
        style={{ backgroundColor: "#FFC439", color: "#003087" }}
      >
        {busy ? (
          "Ouverture de PayPal…"
        ) : (
          <span className="flex items-center gap-2">
            Payer avec
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/payments/paypal-logo.svg" alt="PayPal" className="h-[18px] w-auto" />
            <span>· {paypalEuros(total, orderCurrency, xofRate)}</span>
          </span>
        )}
      </button>
      <p className="text-center text-[0.74rem] text-shop-muted">
        {currency !== "XOF" ? "Payé en euros sur PayPal." : "Payé en euros au taux fixe (1 € = 655,957 FCFA)."}
      </p>
      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-[0.8rem] text-red-700">{error}</p> : null}
    </div>
  );
}
