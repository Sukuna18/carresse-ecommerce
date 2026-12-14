"use client";
import Link from "next/link";
import { BRAND } from "@/config/brand";
import { orderLabel } from "@/lib/order-label";
import { PAYMENT_LABELS } from "@/lib/payments";

type Payment = "cash" | "manual-sent" | "manual-pending" | "card-paid" | "card-pending" | "paypal-opening" | "paypal-pending";

/** « n°0007 » (numéro lisible sur 4 chiffres), sinon la référence. */
function orderNumberText(reference: string, number?: number | null) {
  return number ? `n°${String(number).padStart(4, "0")}` : orderLabel({ reference, number });
}

/** Ce qui reste à faire, quand le paiement n'est pas réglé (sinon rien : la carte suffit). */
function paymentNote(payment: Payment | undefined, manualLabel: string) {
  switch (payment) {
    case "manual-pending":
      return `Une fois le paiement ${manualLabel} fait, envoyez la capture du reçu : votre commande part dès que le paiement est vérifié.`;
    case "manual-sent":
      return `Nous avons reçu votre capture du paiement ${manualLabel}. Nous la vérifions et confirmons votre commande très vite.`;
    case "paypal-opening":
      return "Ouverture de PayPal pour le paiement…";
    case "paypal-pending":
      return "Le paiement PayPal n'est pas terminé. Vous pouvez le faire depuis le suivi de votre commande.";
    case "card-pending":
      return "Le paiement par carte n'est pas terminé. Vous pouvez le faire depuis le suivi de votre commande.";
    default:
      return null;
  }
}

function statusText(payment: Payment | undefined) {
  if (payment === "card-paid") return "Payée";
  if (payment === "manual-sent") return "Paiement en vérification";
  if (payment === "manual-pending" || payment === "card-pending" || payment === "paypal-pending" || payment === "paypal-opening") return "Paiement en attente";
  return "Commande reçue";
}

/** Confirmation après la commande : carte « Merci » aux couleurs de la marque. */
export default function CheckoutConfirmation({
  orderRef,
  orderNumber,
  orderToken,
  prenom,
  payment,
  method,
  manualLabel = "mobile money",
}: {
  orderRef: string | null;
  /** Numéro lisible (#27), affiché sur 4 chiffres (n°0027). */
  orderNumber?: number | null;
  /** Jeton du lien de suivi signé. */
  orderToken?: string | null;
  prenom: string;
  /** Issue du paiement : mobile money (reçu envoyé / à envoyer) ou carte (payée / à payer). */
  payment?: Payment;
  /** Moyen de paiement choisi (wave, orange_money, card, paypal, cash). */
  method?: string | null;
  /** Nom du moyen mobile money (« Wave », « Orange Money »). */
  manualLabel?: string;
}) {
  const trackHref = orderRef
    ? `/commande/${encodeURIComponent(orderRef)}${orderToken ? `?t=${encodeURIComponent(orderToken)}` : ""}`
    : null;
  const pending = payment === "manual-pending" || payment === "card-pending" || payment === "paypal-pending";
  const note = paymentNote(payment, manualLabel);
  const methodText = method === "cash" ? "À la livraison" : method ? (PAYMENT_LABELS[method] ?? method) : null;
  const brand = BRAND.name.toUpperCase();

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[22px] border border-shop-line bg-shop-bg px-6 pb-7 pt-8 text-center shadow-[0_20px_50px_-24px_rgba(69,52,56,0.35)] sm:px-9">
        <p className="text-[2.1rem] font-bold leading-none tracking-[0.02em] text-shop-gold">{brand}</p>
        <p className="mt-2 text-[0.9rem] text-shop-muted">{BRAND.tagline}.</p>

        <div className="mx-auto mt-7 flex h-[76px] w-[76px] items-center justify-center rounded-full bg-shop-accent-soft">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-shop-accent" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        <h1 className="mt-6 text-[2rem] font-bold leading-tight tracking-tight text-shop-ink">Merci, {prenom.trim() || "à vous"}.</h1>
        <p className="mt-3 text-[1.08rem] italic text-shop-accent">Votre {BRAND.name} vous attend.</p>
        {orderRef ? (
          <p className="mt-4 text-[1.05rem] leading-snug text-shop-ink">Votre commande {orderNumberText(orderRef, orderNumber)} a bien été enregistrée.</p>
        ) : null}
        <p className="mt-4 text-[0.92rem] leading-relaxed text-shop-muted">
          Un instant de douceur s&apos;apprête à rejoindre votre quotidien. Merci de faire partie de notre univers.
        </p>

        <dl className="mt-6 border-t border-shop-line pt-4 text-[0.95rem]">
          {methodText ? (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-shop-muted">Paiement</dt>
              <dd className="font-semibold text-shop-ink">{methodText}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-shop-muted">Statut</dt>
            <dd className="font-semibold text-shop-ink">{statusText(payment)}</dd>
          </div>
        </dl>

        {note ? <p className="mt-3 rounded-xl bg-shop-accent-soft/50 px-4 py-3 text-left text-[0.85rem] leading-relaxed text-shop-ink">{note}</p> : null}

        {trackHref ? (
          <Link
            href={trackHref}
            className={
              "mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[1.05rem] font-semibold text-white transition active:scale-[0.98] " +
              (pending ? "bg-shop-accent hover:bg-shop-accent-dark" : "bg-shop-ink hover:bg-black")
            }
          >
            {payment === "manual-pending" ? "📷 Envoyer la capture" : payment === "card-pending" ? "💳 Payer par carte" : payment === "paypal-pending" ? "Payer avec PayPal" : "Suivre ma commande →"}
          </Link>
        ) : null}

        <Link href="/" className="mt-5 inline-block text-[0.98rem] text-shop-accent hover:text-shop-accent-dark">
          Retour à l&apos;univers {brand}
        </Link>
        <p className="mt-5 text-[0.86rem] text-shop-gold">Avec toute notre tendresse, l&apos;équipe {brand}.</p>
      </div>
    </div>
  );
}
