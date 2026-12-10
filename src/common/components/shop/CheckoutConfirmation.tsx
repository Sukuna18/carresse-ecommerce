"use client";
import Link from "next/link";
import { orderLabel } from "@/lib/order-label";

export default function CheckoutConfirmation({
  orderRef,
  orderNumber,
  orderToken,
  prenom,
  payment,
  manualLabel = "mobile money",
}: {
  orderRef: string | null;
  /** Numéro lisible (#27), affiché à la place de la référence. */
  orderNumber?: number | null;
  /** Jeton du lien de suivi signé. */
  orderToken?: string | null;
  prenom: string;
  /** Issue du paiement : mobile money (reçu envoyé / à envoyer) ou carte (payée / à payer). */
  payment?: "cash" | "manual-sent" | "manual-pending" | "card-paid" | "card-pending" | "paypal-opening" | "paypal-pending";
  /** Nom du moyen mobile money (« Wave », « Orange Money »). */
  manualLabel?: string;
}) {
  const trackHref = orderRef
    ? `/commande/${encodeURIComponent(orderRef)}${orderToken ? `?t=${encodeURIComponent(orderToken)}` : ""}`
    : null;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-shop-success" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <h1 className="mt-6 font-display text-[1.8rem] font-extrabold leading-tight tracking-tight text-shop-ink sm:text-[2rem]">
        Merci {prenom} !
      </h1>
      <p className="mt-2 text-sm text-stone-600">
        La commande {orderRef ? <strong className="font-mono text-shop-ink">{orderLabel({ reference: orderRef, number: orderNumber })}</strong> : null} a bien été enregistrée.
      </p>

      {payment === "cash" ? (
        <p className="mt-4 max-w-md text-sm text-stone-600">
          Vous paierez au livreur à la réception, en espèces ou par mobile money. Nous vous contactons pour la livraison.
        </p>
      ) : payment === "manual-pending" ? (
        <p className="mt-4 max-w-md text-sm text-stone-600">
          Une fois le paiement {manualLabel} fait, envoyez la capture du reçu : votre commande part dès que le paiement est vérifié.
        </p>
      ) : payment === "manual-sent" ? (
        <p className="mt-4 max-w-md text-sm text-stone-600">
          Nous avons reçu votre capture du paiement {manualLabel}. Nous la vérifions et confirmons votre commande très vite.
        </p>
      ) : payment === "card-paid" ? (
        <p className="mt-4 max-w-md text-sm font-semibold text-shop-success">✓ Paiement par carte reçu. Merci !</p>
      ) : payment === "paypal-opening" ? (
        <p className="mt-4 max-w-md text-sm font-semibold text-shop-ink">Ouverture de PayPal pour le paiement…</p>
      ) : payment === "paypal-pending" ? (
        <p className="mt-4 max-w-md text-sm text-stone-600">
          Le paiement PayPal n&apos;est pas terminé. Vous pouvez le faire depuis le suivi de votre commande.
        </p>
      ) : payment === "card-pending" ? (
        <p className="mt-4 max-w-md text-sm text-stone-600">
          Le paiement par carte n&apos;est pas terminé. Vous pouvez le faire depuis le suivi de votre commande.
        </p>
      ) : null}

      {trackHref ? (
        <Link
          href={trackHref}
          className={
            "mt-7 flex min-h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full px-6 text-base font-extrabold text-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.45)] transition active:scale-[0.98] " +
            (payment === "manual-pending" || payment === "card-pending" || payment === "paypal-pending" ? "bg-shop-accent hover:bg-shop-accent-dark" : "bg-shop-ink hover:bg-black")
          }
        >
          {payment === "manual-pending" ? "📷 Envoyer la capture" : payment === "card-pending" ? "💳 Payer par carte" : payment === "paypal-pending" ? "Payer avec PayPal" : "Suivre ma commande →"}
        </Link>
      ) : null}
      <p className="mt-3 max-w-sm text-xs text-stone-500">
        Vous retrouverez cette commande dans « Mon compte » sur ce téléphone.
      </p>

      <Link href="/" className="mt-6 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-stone-500 hover:text-shop-accent">
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}
