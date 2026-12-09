"use client";
import { useEffect, useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import CardPaymentSheet from "./CardPaymentSheet";

/**
 * Paiement par carte d'une commande (page de suivi) :
 *  - retour de Stripe (« paiement=ok ») : le webhook confirme en quelques secondes,
 *    on revérifie la commande jusqu'à ce qu'elle soit payée ;
 *  - sinon : bouton « Payer par carte » (fenêtre de paiement Stripe intégrée).
 */
export default function CardPayment({
  reference,
  token,
  total,
  paid,
  canPay,
  returned,
  onCheck,
}: {
  reference: string;
  token: string | null;
  /** Total de la commande en FCFA. */
  total: number;
  paid: boolean;
  /** Lien signé ou client propriétaire : il peut lancer le paiement. */
  canPay: boolean;
  /** Retour de la page Stripe : "ok" ou "annule". */
  returned: string | null;
  onCheck: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [justPaid, setJustPaid] = useState(false);
  const [tries, setTries] = useState(0);
  // Retour de la banque (3-D Secure) ou paiement juste fait dans la fenêtre : le webhook confirme.
  const waiting = (returned === "ok" || justPaid) && !paid && tries < 20;

  // Retour de Stripe : on revérifie toutes les 3 s (le webhook arrive en général tout de suite).
  useEffect(() => {
    if (!waiting) return;
    const id = window.setTimeout(() => {
      onCheck();
      setTries((n) => n + 1);
    }, 3000);
    return () => window.clearTimeout(id);
  }, [waiting, tries, onCheck]);

  if (paid) {
    return <p className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-shop-success">✓ Paiement par carte reçu</p>;
  }
  if (waiting) {
    return (
      <p className="mb-4 flex items-center gap-2 rounded-xl bg-shop-bg px-3 py-2 text-sm font-semibold text-shop-ink">
        <Loader2 size={16} className="animate-spin" /> Paiement en cours de confirmation…
      </p>
    );
  }
  return (
    <div className="mb-4 flex flex-col gap-3">
      {open ? (
        <CardPaymentSheet
          reference={reference}
          token={token}
          total={total}
          onPaid={() => {
            setOpen(false);
            setJustPaid(true);
            onCheck();
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
        {returned === "annule" ? "Paiement annulé : vous pouvez réessayer." : "Paiement par carte en attente"}
      </p>
      {canPay ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-shop-ink px-4 text-[0.95rem] font-extrabold text-white transition hover:bg-black"
        >
          <CreditCard size={18} />
          Payer par carte
        </button>
      ) : (
        <p className="text-xs text-shop-muted">Pour payer, ouvrez le lien de suivi reçu après votre commande.</p>
      )}
    </div>
  );
}
