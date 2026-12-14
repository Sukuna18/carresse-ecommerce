"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Check, Copy } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { MANUAL_THEME, PAYMENT_LABELS, manualPaymentInfo, type ManualMethod, type PaymentSettings } from "@/lib/payments";
import { orderLabel } from "@/lib/order-label";

/**
 * Paiement mobile money « manuel » (Wave, Orange Money) :
 *  1. le client ouvre son app via le lien marchand (ou paie au numéro marchand) ;
 *  2. il revient et envoie la capture du reçu (+ référence optionnelle) ;
 *  3. l'admin vérifie dans son app puis marque la commande payée.
 */

export function MethodLogo({ method, size = 52 }: { method: ManualMethod; size?: number }) {
  if (method === "orange_money") {
    // Logo officiel Orange Money (les deux flèches, comme nadirbeauty), sur une pastille blanche.
    return (
      <span
        role="img"
        aria-label={PAYMENT_LABELS[method]}
        className="grid shrink-0 place-items-center rounded-[22%] bg-white ring-1 ring-black/10"
        style={{ width: size, height: size }}
      >
        <Image src={MANUAL_THEME[method].logo} alt="" width={size} height={size} className="block h-auto w-[78%]" />
      </span>
    );
  }
  return (
    <Image
      src={MANUAL_THEME[method].logo}
      alt={PAYMENT_LABELS[method]}
      width={size}
      height={size}
      className="block rounded-[22%]"
      style={{ width: size, height: size }}
    />
  );
}

/* ── Reprise après un rechargement (le client part dans son app de paiement) ── */
const RESUME_KEY = "shop-manual-pending";
const RESUME_TTL = 45 * 60 * 1000;
export type ManualPending = {
  method: ManualMethod;
  reference: string;
  /** Numéro lisible (#27). */
  number?: number | null;
  token: string | null;
  total: number;
  prenom: string;
  opened: boolean;
  savedAt: number;
};

export function saveManualPending(state: Omit<ManualPending, "savedAt">) {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify({ ...state, savedAt: Date.now() }));
  } catch {
    /* navigation privée : le client repassera par « Suivre ma commande » */
  }
}

export function readManualPending(): ManualPending | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as ManualPending;
    if (!state?.reference || Date.now() - state.savedAt > RESUME_TTL) {
      localStorage.removeItem(RESUME_KEY);
      return null;
    }
    return { ...state, method: state.method ?? "wave" };
  } catch {
    return null;
  }
}

export function clearManualPending() {
  try {
    localStorage.removeItem(RESUME_KEY);
  } catch {
    /* ignore */
  }
}

/** Numéro / code marchand (ou alias PI-SPI) à recopier dans l'app, avec bouton « Copier ». */
function MerchantNumber({ method, number, label, long = false, onCopied }: { method: ManualMethod; number: string; label?: string; long?: boolean; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  const theme = MANUAL_THEME[method];
  return (
    <div className="flex items-center justify-between gap-3 rounded-[14px] border px-4 py-3" style={{ borderColor: theme.color, background: theme.soft }}>
      <div className="min-w-0">
        <p className="text-[0.72rem] font-semibold text-neutral-500">{label ?? `Numéro marchand ${PAYMENT_LABELS[method]}`}</p>
        <p className={long ? "break-all font-mono text-[0.86rem] font-bold text-shop-ink" : "truncate text-[1.15rem] font-extrabold tabular-nums text-shop-ink"}>{number}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          onCopied?.();
          navigator.clipboard?.writeText(long ? number : number.replace(/\s/g, "")).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
        className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-[0.8rem] font-bold"
        style={{ color: theme.dark }}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? "Copié" : "Copier"}
      </button>
    </div>
  );
}

/** QR code PI-SPI à scanner, caché par défaut (le client paie souvent depuis le même téléphone). */
function QrToggle({ method, src, onShown }: { method: ManualMethod; src: string; onShown?: () => void }) {
  const [show, setShow] = useState(false);
  const theme = MANUAL_THEME[method];
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => {
          if (!show) onShown?.();
          setShow((value) => !value);
        }}
        className="text-[0.84rem] font-bold underline underline-offset-2"
        style={{ color: theme.dark }}
      >
        {show ? "Masquer le QR code" : "Afficher le QR code à scanner"}
      </button>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- image téléversée dans les réglages (disque du serveur)
        <img src={src} alt={`QR code ${PAYMENT_LABELS[method]}`} className="h-auto w-full max-w-[280px] rounded-[12px] border border-neutral-200" />
      ) : null}
    </div>
  );
}

/** Formulaire d'envoi du reçu (fenêtre de paiement et page de suivi). */
export function ProofForm({
  method,
  reference,
  token,
  disabled = false,
  onSent,
}: {
  method: ManualMethod;
  reference: string;
  /** Jeton du lien de suivi signé (requis par le serveur, sauf client connecté propriétaire). */
  token?: string | null;
  disabled?: boolean;
  onSent: () => void;
}) {
  const theme = MANUAL_THEME[method];
  const label = PAYMENT_LABELS[method];
  const [file, setFile] = useState<File | null>(null);
  const [ref, setRef] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!file) {
      setError(`Ajoutez la capture du reçu ${label}.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      // Moyen utilisé : la commande peut avoir été passée avec un autre (changé sur le suivi).
      form.append("method", method);
      if (ref.trim()) form.append("ref", ref.trim());
      const res = await fetch(`/api/storefront/orders/${encodeURIComponent(reference)}/proof${token ? `?t=${encodeURIComponent(token)}` : ""}`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(data.message ?? "Envoi impossible.");
      onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible. Réessayez.");
    } finally {
      setSending(false);
    }
  }

  const off = disabled || sending;
  return (
    <div className={`flex flex-col gap-2.5 rounded-[14px] border border-neutral-200 p-4 ${disabled ? "opacity-50" : ""}`}>
      <p className="text-[0.88rem] font-bold text-shop-ink">Envoyez la capture du reçu {label}</p>
      <label
        className={`flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-2 border-dashed px-3 text-center text-[0.84rem] font-bold ${off ? "" : "cursor-pointer"}`}
        style={{ borderColor: `${theme.color}99`, background: theme.soft, color: theme.dark }}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={off}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setError(null);
          }}
        />
        {file ? `✓ ${file.name.slice(0, 28)}` : "📷 Ajouter la capture du reçu"}
      </label>
      <input
        type="text"
        maxLength={80}
        placeholder={`Référence ${label} (optionnel)`}
        value={ref}
        disabled={off}
        onChange={(e) => setRef(e.target.value)}
        className="min-h-11 rounded-[12px] border border-neutral-200 px-3 text-base text-shop-ink outline-none sm:text-[0.84rem]"
      />
      {error ? <p className="text-[0.78rem] font-semibold text-red-600">{error}</p> : null}
      <button
        type="button"
        onClick={send}
        disabled={off || !file}
        className="min-h-12 w-full rounded-[14px] border-2 bg-white text-[0.92rem] font-extrabold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
        style={{ borderColor: theme.color, color: theme.dark }}
      >
        {sending ? "Envoi…" : "Envoyer la preuve de paiement"}
      </button>
    </div>
  );
}

/** Bouton / numéro pour payer (fenêtre de paiement et page de suivi). */
export function PayAction({
  method,
  settings,
  amount,
  opened = false,
  onOpened,
}: {
  method: ManualMethod;
  settings: PaymentSettings;
  amount: number;
  opened?: boolean;
  onOpened?: () => void;
}) {
  const info = manualPaymentInfo(settings, method, amount);
  const theme = MANUAL_THEME[method];
  if (!info) {
    return (
      <div className="rounded-[14px] border border-amber-200 bg-amber-50 p-3 text-[0.82rem] text-amber-900">
        Le paiement {PAYMENT_LABELS[method]} sera bientôt disponible. Votre commande est bien enregistrée : nous vous contacterons pour le paiement.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      {info.link ? (
        // Un vrai lien (pas window.open) : les liens marchands ouvrent directement l'app.
        <a
          href={info.link}
          onClick={onOpened}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[3.6rem] items-center gap-3 rounded-[16px] px-4 text-[1.02rem] font-extrabold text-white transition-all active:scale-[0.98]"
          style={{ background: theme.color, boxShadow: `0 8px 20px ${theme.color}59` }}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[0.95rem]" style={{ color: theme.dark }}>
            {opened ? "✓" : "1"}
          </span>
          <span className="flex-1 text-left">
            Payer {formatMoney(amount)} avec {PAYMENT_LABELS[method]}
          </span>
        </a>
      ) : null}
      {info.number || info.alias || info.qr ? (
        <>
          {!info.link ? (
            <p className="text-center text-[0.84rem] text-neutral-600">
              Dans votre app {theme.app}, payez <strong>{formatMoney(amount)}</strong>
              {info.number ? " à ce numéro :" : info.alias ? " à cet alias PI-SPI :" : " en scannant le QR code :"}
            </p>
          ) : null}
          {info.number ? <MerchantNumber method={method} number={info.number} label={info.alias || info.qr ? `Numéro ${PAYMENT_LABELS[method]}` : undefined} /> : null}
          {info.alias ? <MerchantNumber method={method} number={info.alias} label="Alias PI-SPI" long onCopied={onOpened} /> : null}
          {info.qr ? <QrToggle method={method} src={info.qr} onShown={onOpened} /> : null}
          {method === "orange_money" && (info.alias || info.qr) ? (
            <p className="rounded-[10px] bg-[#FFF7ED] px-3 py-2 text-[0.8rem] font-bold leading-snug text-[#9A3412]">
              ⚠️ Dans Max it, choisissez bien « avec frais » : la boutique doit recevoir {formatMoney(amount)}.
            </p>
          ) : null}
          {!info.link && onOpened && !opened ? (
            <button type="button" onClick={onOpened} className="text-[0.84rem] font-bold underline underline-offset-2" style={{ color: theme.dark }}>
              J&apos;ai payé, j&apos;envoie le reçu
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export default function ManualPayment({
  method,
  settings,
  amount,
  reference,
  number,
  token,
  opened,
  onOpened,
  onSent,
  onLater,
}: {
  method: ManualMethod;
  settings: PaymentSettings;
  amount: number;
  reference: string;
  /** Numéro lisible (#27), affiché à la place de la référence. */
  number?: number | null;
  token: string | null;
  /** App de paiement déjà ouverte (conservé même après un rechargement). */
  opened: boolean;
  onOpened: () => void;
  /** Preuve envoyée : la commande est « à vérifier ». */
  onSent: () => void;
  /** Fermé sans preuve : le client pourra l'envoyer depuis « Suivre ma commande ». */
  onLater: () => void;
}) {
  // La page derrière ne défile pas pendant que la fenêtre est ouverte.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const theme = MANUAL_THEME[method];
  // Paiement au numéro seulement : le formulaire du reçu est utilisable tout de suite.
  const info = manualPaymentInfo(settings, method, amount);
  const proofReady = opened || (info != null && !info.link);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={`Paiement ${PAYMENT_LABELS[method]}`}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-md" onClick={onLater} />

      <div className="relative z-10 max-h-[92svh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-[28px] shadow-[0_-30px_80px_rgba(0,0,0,0.25)] sm:mx-4 sm:rounded-[28px]">
        <div className="relative px-6 pb-5 pt-5 text-center" style={{ background: theme.color }}>
          <button
            type="button"
            onClick={onLater}
            aria-label="Fermer"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/25 text-[0.85rem] text-white transition-colors hover:bg-white/35"
          >
            ✕
          </button>
          <div className="mx-auto mb-3 w-fit rounded-[14px] shadow-[0_10px_22px_rgba(0,0,0,0.2)] ring-[3px] ring-white">
            <MethodLogo method={method} />
          </div>
          <p className="text-[2.1rem] font-extrabold leading-none tabular-nums text-white">{formatMoney(amount)}</p>
          <p className="mt-1.5 text-[0.8rem] font-semibold text-white/85">Commande {orderLabel({ reference, number })}</p>
        </div>

        <div className="flex flex-col gap-3 bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
          <PayAction method={method} settings={settings} amount={amount} opened={opened} onOpened={onOpened} />

          {/* Ce que les clients oublient : revenir envoyer la capture. */}
          <p className="rounded-[14px] bg-[#DC2626] px-4 py-3 text-center text-[1.05rem] font-black leading-snug text-white shadow-[0_8px_20px_rgba(220,38,38,0.3)]">
            Après le paiement, <span className="uppercase underline decoration-white decoration-[3px] underline-offset-4">revenez ici</span> envoyer la capture du reçu
          </p>

          <ProofForm method={method} reference={reference} token={token} disabled={!proofReady} onSent={onSent} />

          <div className="mt-1 flex justify-end px-1 text-[0.8rem]">
            <button type="button" onClick={onLater} className="font-semibold underline underline-offset-2" style={{ color: theme.dark }}>
              {opened ? "J'enverrai la capture plus tard" : "Payer plus tard"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
