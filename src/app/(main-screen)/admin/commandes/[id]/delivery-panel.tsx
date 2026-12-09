"use client";

import { useState } from "react";
import { AlertTriangle, MessageCircle, X } from "lucide-react";
import { Btn, Panel, Section, TextArea } from "@/common/components/admin/kit";
import { cn } from "@/lib/utils";
import { alertWhatsAppText, isOrderAlert, ORDER_ALERT_ICONS, ORDER_ALERT_LABELS, ORDER_ALERTS, type OrderAlert } from "@/lib/delivery-alerts";
import type { Order } from "../order-shared";
import { orderLabel } from "@/lib/order-label";

export type AlertAction = "alert-delay" | "alert-unreachable" | "alert-wrong-phone" | "alert-payment-missing" | "clear-alert";

const ALERT_ACTION: Record<OrderAlert, AlertAction> = {
  delay: "alert-delay",
  unreachable: "alert-unreachable",
  wrong_phone: "alert-wrong-phone",
  payment_missing: "alert-payment-missing",
};

/** Ce qui se passe pour le client, selon l'alerte. */
const ALERT_HELP: Record<OrderAlert, string> = {
  delay: "Le client verra « Votre livraison prend un peu de retard » sur son suivi et reçoit un e-mail.",
  unreachable: "Le client verra « Le livreur n'arrive pas à vous joindre » sur son suivi, avec un bouton WhatsApp, et reçoit un e-mail.",
  wrong_phone: "Le client reçoit un e-mail (son numéro ne marche pas) et voit l'alerte sur son suivi, avec un bouton pour vous écrire sur WhatsApp.",
  payment_missing:
    "Le client reçoit un e-mail « Paiement non reçu » avec le montant attendu, et peut renvoyer sa capture (Wave, Orange Money) depuis son suivi. L'alerte se lève seule quand tu marques la commande payée.",
};

/** Étapes vues par le client (en plus des étapes d'import du lot). */
const STAGES = [
  { key: "paid", label: "Payée" },
  { key: "SHIPPED", label: "En livraison" },
  { key: "DELIVERED", label: "Livrée" },
] as const;

const STEP_TEXT: Record<string, string> = {
  paid: "votre paiement est bien reçu, merci ✅",
  SHIPPED: "votre commande est en route, le livreur va vous contacter 🚚",
  DELIVERED: "votre commande a été livrée. Merci pour votre confiance 🙏",
};

/**
 * Suivi côté client d'une commande : où elle en est, un problème à signaler (retard,
 * injoignable, numéro incorrect, paiement non reçu) et un message WhatsApp prêt à envoyer.
 */
export function DeliveryPanel({
  order,
  whatsapp,
  saving,
  onAction,
}: {
  order: Order;
  whatsapp: string;
  saving: boolean;
  onAction: (action: AlertAction, message?: string) => void;
}) {
  const [flagging, setFlagging] = useState<OrderAlert | null>(null);
  const [words, setWords] = useState("");
  // Signaler ouvre aussi WhatsApp avec le message prêt (il ne lit peut-être pas ses e-mails).
  const [alsoWhatsApp, setAlsoWhatsApp] = useState(true);
  const paid = order.paymentStatus === "paid";
  const rank = order.status === "DELIVERED" ? 2 : order.status === "SHIPPED" ? 1 : paid ? 0 : -1;
  const alert = isOrderAlert(order.alertType) ? order.alertType : null;
  const delivered = order.status === "DELIVERED";
  const stage = rank >= 0 ? STAGES[rank as 0 | 1 | 2].key : null;

  const tell = (text: string) => window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");

  return (
    <Section title="Suivi du client">
      <ol className="flex items-start">
        {STAGES.map((item, index) => {
          const done = index <= rank;
          return (
            <li key={item.key} className="flex flex-1 flex-col items-center gap-1.5 text-center">
              <div className="flex w-full items-center">
                <span className={cn("h-[2px] flex-1", index === 0 ? "opacity-0" : done ? "bg-[#1C1917]" : "bg-[#E7E1DC]")} />
                <span
                  className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-[0.8rem] font-extrabold",
                    done ? "border-[#1C1917] bg-[#1C1917] text-white" : "border-[#E7E1DC] bg-white text-[#A8A29E]",
                  )}
                >
                  {done ? "✓" : index + 1}
                </span>
                <span className={cn("h-[2px] flex-1", index === STAGES.length - 1 ? "opacity-0" : index < rank ? "bg-[#1C1917]" : "bg-[#E7E1DC]")} />
              </div>
              <span className={cn("text-[0.74rem] font-semibold leading-tight", done ? "text-[#1C1917]" : "text-[#A8A29E]")}>{item.label}</span>
            </li>
          );
        })}
      </ol>
      {!delivered ? (
        <p className="mt-2 text-center text-[0.76rem] text-[#78716C]">
          {paid
            ? "Pour avancer : menu « ⋯ » → Mettre en livraison, puis « Livrée ». Le client le voit sur son suivi."
            : "Les étapes de livraison s'activent une fois la commande marquée payée."}
        </p>
      ) : null}
      {stage && STEP_TEXT[stage] ? (
        <button
          type="button"
          onClick={() => tell(`Bonjour ${order.prenom}, ${STEP_TEXT[stage]} (commande ${orderLabel(order)})`)}
          className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#E7F8EE] text-[0.86rem] font-bold text-[#047857]"
        >
          <MessageCircle className="h-4 w-4" />
          Prévenir le client sur WhatsApp
        </button>
      ) : null}

      {alert ? (
        <div className="mt-4 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3">
          <p className="flex items-center gap-2 text-[0.92rem] font-bold text-[#92400E]">
            <span aria-hidden>{ORDER_ALERT_ICONS[alert]}</span>
            {ORDER_ALERT_LABELS[alert]}
          </p>
          {order.alertMessage ? <p className="mt-1 text-[0.84rem] text-[#78350F]">« {order.alertMessage} »</p> : null}
          <p className="mt-1 text-[0.76rem] text-[#92400E]">Le client voit cette alerte sur son suivi (et la reçoit par e-mail si l&apos;envoi est configuré).</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Btn size="sm" onClick={() => tell(alertWhatsAppText(alert, orderLabel(order), order.prenom, order.alertMessage))}>
              <MessageCircle />
              Prévenir
            </Btn>
            <Btn size="sm" loading={saving} onClick={() => onAction("clear-alert")}>
              <X />
              Lever l&apos;alerte
            </Btn>
          </div>
        </div>
      ) : !delivered && order.status !== "CANCELLED" ? (
        <div className="mt-4 border-t border-[#F1ECE8] pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-[0.8rem] font-bold text-[#57534E]">
            <AlertTriangle className="h-4 w-4" />
            Signaler un problème
          </p>
          <div className="flex flex-wrap gap-2">
            {ORDER_ALERTS.filter((key) => key !== "payment_missing" || !paid).map((key) => (
              <Btn
                key={key}
                size="sm"
                variant="ghost"
                className="border border-[#E7E1DC]"
                onClick={() => {
                  setWords("");
                  setAlsoWhatsApp(key !== "wrong_phone");
                  setFlagging(key);
                }}
              >
                {ORDER_ALERT_ICONS[key]} {ORDER_ALERT_LABELS[key]}
              </Btn>
            ))}
          </div>
        </div>
      ) : null}

      <Panel
        open={flagging !== null}
        onClose={() => setFlagging(null)}
        title={flagging ? `${ORDER_ALERT_ICONS[flagging]} ${ORDER_ALERT_LABELS[flagging]}` : ""}
        footer={
          <>
            <Btn block onClick={() => setFlagging(null)}>
              Annuler
            </Btn>
            <Btn
              block
              variant="primary"
              loading={saving}
              onClick={() => {
                if (!flagging) return;
                onAction(ALERT_ACTION[flagging], words.trim() || undefined);
                // Ouvert dans le geste lui-même, pour que le téléphone ne le bloque pas.
                if (alsoWhatsApp && whatsapp) tell(alertWhatsAppText(flagging, orderLabel(order), order.prenom, words.trim() || null));
                setFlagging(null);
              }}
            >
              Signaler
            </Btn>
          </>
        }
      >
        {flagging ? <p className="text-[0.9rem] text-[#44403C]">{ALERT_HELP[flagging]}</p> : null}
        <label className="mt-3 block text-[0.8rem] font-bold text-[#57534E]" htmlFor="alert-words">
          Message pour le client (facultatif)
        </label>
        <TextArea
          id="alert-words"
          value={words}
          maxLength={200}
          onChange={(event) => setWords(event.target.value)}
          placeholder={flagging === "delay" ? "Ex. Livraison demain matin" : flagging === "payment_missing" ? "Ex. Aucun paiement reçu à ce nom" : "Ex. Le livreur passera en fin d'après-midi"}
          className="mt-1 min-h-[80px]"
        />
        {whatsapp ? (
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[0.88rem] font-semibold text-[#44403C]">
            <input type="checkbox" checked={alsoWhatsApp} onChange={(event) => setAlsoWhatsApp(event.target.checked)} className="h-5 w-5 accent-[#25D366]" />
            Prévenir aussi le client sur WhatsApp (message prêt à envoyer)
          </label>
        ) : null}
        {whatsapp && flagging === "wrong_phone" ? (
          <p className="mt-1 text-[0.76rem] text-[#78716C]">Décoché : avec un numéro incorrect, le WhatsApp ne lui arrivera sûrement pas. L&apos;e-mail suffit.</p>
        ) : null}
      </Panel>
    </Section>
  );
}
