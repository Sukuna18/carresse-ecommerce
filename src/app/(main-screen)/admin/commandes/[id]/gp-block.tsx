"use client";

import { useState } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import PhoneInput from "@/common/components/shop/PhoneInput";
import { Btn, Field, INPUT_CLASS, TextInput } from "@/common/components/admin/kit";
import { formatPhone } from "@/lib/phone";
import { orderLabel } from "@/lib/order-label";
import { formatMoney } from "@/lib/money";
import { orderCurrency } from "@/lib/currency";
import { whatsappNumber, type Order } from "../order-shared";

export type GpSave = { name: string | null; phone: string; agreedPrice: number | null };

/**
 * Envoi par GP sur la fiche commande (comme nadirbeauty) : le GP donné par le client, ou
 * « Trouvez-moi un GP » — la boutique écrit au client, convient du prix du GP (payé à part),
 * puis enregistre le GP trouvé.
 */
export function GpBlock({ order, saving, onSave }: { order: Order; saving: boolean; onSave: (gp: GpSave) => void }) {
  const byShop = order.gpMode !== "own";
  const found = Boolean(order.gpPhone);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(order.gpName ?? "");
  const [phone, setPhone] = useState(order.gpPhone ?? "");
  const [price, setPrice] = useState(order.gpAgreedPrice != null ? String(order.gpAgreedPrice) : "");
  const destination = [order.ville, order.country].filter((part) => part && part !== "—").join(", ");
  const askText = [
    `Bonjour ${order.prenom} 👋`,
    `Merci pour votre commande ${orderLabel(order)} ! Nous vous cherchons un GP pour l'envoyer à ${destination || "votre adresse"}.`,
    "Le prix du GP serait de ___ (à régler directement au GP). Cela vous convient-il ?",
  ].join("\n");
  const gpDigits = (order.gpPhone ?? "").replace(/\D/g, "");

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] p-3">
      <p className="text-[0.8rem] font-bold uppercase tracking-wide text-[#3730A3]">
        🧳 GP{byShop ? (found ? " · trouvé par la boutique" : " · à trouver par la boutique") : " · donné par le client"}
      </p>

      {byShop && !found ? (
        <>
          <p className="text-[0.86rem] text-[#3730A3]">
            Le client demande que la boutique lui trouve un GP vers {destination || "sa destination"}. Écrivez-lui pour convenir du prix, puis enregistrez le GP.
          </p>
          <a
            href={`https://wa.me/${whatsappNumber(order.telephone)}?text=${encodeURIComponent(askText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 text-[0.88rem] font-bold text-white"
          >
            <MessageCircle className="h-4 w-4" />
            Écrire au client sur WhatsApp
          </a>
          {order.email ? (
            <a
              href={`mailto:${order.email}?subject=${encodeURIComponent(`Votre GP — commande ${orderLabel(order)}`)}&body=${encodeURIComponent(askText)}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E2DBD6] bg-white px-4 text-[0.88rem] font-bold text-[#1C1917]"
            >
              <Mail className="h-4 w-4" />
              Écrire au client par e-mail
            </a>
          ) : null}
        </>
      ) : null}

      {found && !editing ? (
        <div>
          <p className="text-[0.95rem] font-bold text-[#1C1917]">{order.gpName || "GP"}</p>
          <p className="text-[0.88rem] text-[#44403C]">{formatPhone(order.gpPhone)}</p>
          {order.gpAgreedPrice != null ? (
            <p className="text-[0.84rem] text-[#3730A3]">Prix convenu : {formatMoney(order.gpAgreedPrice, orderCurrency(order))} (payé au GP, hors total)</p>
          ) : null}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <a href={`tel:+${gpDigits}`} className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white text-[0.86rem] font-bold text-[#1C1917]">
              <Phone className="h-4 w-4" />
              Appeler le GP
            </a>
            <a
              href={`https://wa.me/${gpDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#E7F8EE] text-[0.86rem] font-bold text-[#047857]"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp GP
            </a>
          </div>
        </div>
      ) : null}

      {editing || (byShop && !found) ? (
        <div className="flex flex-col gap-2 rounded-xl bg-white p-3">
          <p className="text-[0.86rem] font-bold">{found ? "Modifier le GP" : "GP trouvé"}</p>
          <Field label="Nom du GP">
            <TextInput value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="Ex. Moussa GP Paris" />
          </Field>
          <Field label="Téléphone du GP">
            <PhoneInput value={phone} onChange={setPhone} className={INPUT_CLASS} />
          </Field>
          <Field label="Prix convenu avec le client (pour mémoire)" hint="Payé directement au GP : n'entre pas dans le total de la commande.">
            <TextInput inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Ex. 15000" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {found ? <Btn onClick={() => setEditing(false)}>Annuler</Btn> : <span />}
            <Btn
              variant="primary"
              loading={saving}
              disabled={!phone}
              onClick={() => {
                onSave({ name: name.trim() || null, phone, agreedPrice: price === "" ? null : Number(price) });
                setEditing(false);
              }}
            >
              Enregistrer le GP
            </Btn>
          </div>
        </div>
      ) : found ? (
        <button type="button" onClick={() => setEditing(true)} className="self-start text-[0.8rem] font-bold text-[#3730A3] underline underline-offset-2">
          Modifier le GP
        </button>
      ) : null}
    </div>
  );
}
