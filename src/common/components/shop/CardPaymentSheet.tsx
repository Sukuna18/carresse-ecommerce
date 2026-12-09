"use client";
import { useEffect, useState } from "react";
import { BRAND } from "@/config/brand";
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Loader2, Lock, X } from "lucide-react";
import myAxios from "@/lib/axios/myAxios";
import { formatMoney } from "@/lib/money";
import { useStorefrontSettings } from "./CurrencySwitcher";
import { CardBrands, PoweredByStripe, StripeMark } from "./PaymentLogos";
import { orderLabel } from "@/lib/order-label";

// Un seul chargement de Stripe.js par clé publique.
const stripeByKey = new Map<string, Promise<StripeJs | null>>();
function getStripe(key: string) {
  if (!stripeByKey.has(key)) stripeByKey.set(key, loadStripe(key, { locale: "fr" }));
  return stripeByKey.get(key)!;
}

function PayForm({ amount, returnUrl, onPaid }: { amount: number; returnUrl: string; onPaid: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const { error: payError, paymentIntent } = await stripe.confirmPayment({
      elements,
      // Validation 3-D Secure de la banque : retour sur le suivi de la commande.
      confirmParams: { return_url: returnUrl },
      redirect: "if_required",
    });
    if (payError) {
      setError(payError.message ?? "Le paiement n'a pas abouti. Vérifiez votre carte et réessayez.");
      setBusy(false);
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      onPaid();
      return;
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PaymentElement onReady={() => setReady(true)} options={{ layout: "tabs", wallets: { applePay: "auto", googlePay: "auto" } }} />
      {!ready ? (
        <div className="flex items-center justify-center py-6 text-sm text-shop-muted">
          <Loader2 size={18} className="mr-2 animate-spin" /> Chargement du paiement sécurisé…
        </div>
      ) : null}
      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={!stripe || !ready || busy}
        className="flex min-h-[3.4rem] items-center justify-center gap-2 rounded-2xl bg-shop-ink text-base font-extrabold text-white transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
        {busy ? "Paiement en cours…" : `Payer ${formatMoney(amount)}`}
      </button>
    </form>
  );
}

/**
 * Paiement par carte dans une fenêtre du site (bottom sheet sur mobile) :
 * formulaire Stripe intégré (Payment Element). Les champs de carte restent dans
 * des cadres sécurisés de Stripe : aucune donnée de carte ne passe par notre serveur.
 */
export default function CardPaymentSheet({
  reference,
  number,
  token,
  total,
  onPaid,
  onClose,
}: {
  reference: string;
  /** Numéro lisible (#27), affiché à la place de la référence. */
  number?: number | null;
  token: string | null;
  /** Total de la commande en FCFA (affichage). */
  total: number;
  onPaid: () => void;
  onClose: () => void;
}) {
  const settings = useStorefrontSettings();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // La page derrière ne défile pas pendant que la fenêtre est ouverte.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    myAxios
      .post<{ clientSecret: string }>(`/storefront/orders/${encodeURIComponent(reference)}/card-intent${token ? `?t=${encodeURIComponent(token)}` : ""}`)
      .then(({ data }) => !cancelled && setClientSecret(data.clientSecret))
      .catch((e) => {
        const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
        if (!cancelled) setError(message ?? "Paiement par carte indisponible pour le moment.");
      });
    return () => {
      cancelled = true;
    };
  }, [reference, token]);

  // getStripe met déjà en cache le chargement de Stripe.js pour cette clé.
  const publishableKey = settings?.stripePublishableKey;
  const stripePromise = publishableKey ? getStripe(publishableKey) : null;

  const returnUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/commande/${encodeURIComponent(reference)}${token ? `?t=${encodeURIComponent(token)}&paiement=ok` : "?paiement=ok"}`
      : "";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Paiement par carte">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 max-h-[92svh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] bg-white shadow-[0_-30px_80px_rgba(0,0,0,0.25)] sm:mx-4 sm:rounded-[28px]">
        {/* Poignée du bottom sheet (mobile) */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-shop-line" />
        </div>
        <div className="flex items-center gap-3 px-5 pb-4 pt-4">
          <StripeMark size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-[0.95rem] font-bold text-shop-ink">Paiement par carte</p>
            <p className="text-xs text-shop-muted">Commande {orderLabel({ reference, number })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full bg-shop-bg text-shop-ink hover:bg-shop-line">
            <X size={18} />
          </button>
        </div>

        <div className="mx-5 mb-4 flex items-center justify-between rounded-2xl bg-shop-bg px-4 py-3">
          <span className="text-sm text-shop-ink-soft">Total à payer</span>
          <span className="text-xl font-extrabold tabular-nums text-shop-ink">{formatMoney(total)}</span>
        </div>

        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {error ? (
            <p className="rounded-xl bg-red-50 px-3 py-3 text-sm font-semibold text-red-700">{error}</p>
          ) : !clientSecret || !stripePromise ? (
            <div className="flex items-center justify-center py-10 text-sm text-shop-muted">
              <Loader2 size={18} className="mr-2 animate-spin" /> Préparation du paiement sécurisé…
            </div>
          ) : (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret,
                locale: "fr",
                appearance: {
                  theme: "stripe",
                  variables: {
                    colorPrimary: BRAND.colors.ink,
                    colorText: BRAND.colors.ink,
                    colorDanger: "#dc2626",
                    borderRadius: "12px",
                    fontFamily: "Inter, system-ui, sans-serif",
                    fontSizeBase: "16px",
                  },
                },
              }}
            >
              <PayForm amount={total} returnUrl={returnUrl} onPaid={onPaid} />
            </Elements>
          )}

          <div className="mt-4 flex flex-col items-center gap-2 pb-1">
            <CardBrands />
            <PoweredByStripe />
          </div>
        </div>
      </div>
    </div>
  );
}
