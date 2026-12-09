"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Bell, Send } from "lucide-react";
import { useFetchOne } from "@/hooks/useApi";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { AdminPage, Badge, Btn, Field, FilterChips, Section, TextArea, TextInput, TwoColumns, type Tone } from "@/common/components/admin/kit";
import OrderAlerts from "@/common/components/admin/OrderAlerts";

type RecentNotification = {
  id: number;
  title: string;
  type: string;
  url: string;
  deliveredCount: number;
  sentAt: string | null;
  createdAt: string;
};

type Stats = { subscriberCount: number; recentNotifications: RecentNotification[]; configured: boolean };

const TYPES: { value: string; label: string; tone: Tone }[] = [
  { value: "promo", label: "Promotion", tone: "brand" },
  { value: "launch", label: "Nouveauté", tone: "blue" },
  { value: "order", label: "Arrivage", tone: "green" },
  { value: "loyalty", label: "Fidélité", tone: "amber" },
];

const KEY = "notif-stats";

/** Notifications push aux clients abonnés (navigateur ou app ajoutée à l'écran d'accueil). */
export default function AdminNotifications() {
  const queryClient = useQueryClient();
  const { data: stats } = useFetchOne<Stats>(KEY, "/notifications");
  const subscriberCount = stats?.subscriberCount ?? 0;
  const history = stats?.recentNotifications ?? [];

  const [type, setType] = useState("promo");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    if (!title.trim() || !body.trim()) {
      toastMessage("Titre et message requis", "error");
      return;
    }
    setSending(true);
    try {
      const { data } = await myAxios.post<{ delivered: number }>("/notifications", { title, message: body, type, targetUrl });
      toastMessage(`Notification envoyée à ${data.delivered} appareil${data.delivered > 1 ? "s" : ""}`, "success");
      setTitle("");
      setBody("");
      setTargetUrl("");
      queryClient.invalidateQueries({ queryKey: [KEY] });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(message ?? "Envoi impossible, réessayez", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <AdminPage title="Notifications" subtitle={`${subscriberCount} abonné${subscriberCount > 1 ? "s" : ""} aux notifications`}>
      <TwoColumns
        main={
          <div className="flex flex-col gap-4">
            {stats && !stats.configured ? (
              <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-[0.86rem] text-[#92400E]">
                Les notifications ne sont pas encore configurées sur le serveur (clés VAPID à ajouter dans Vercel).
              </p>
            ) : null}
            <Section title="Nouvelle notification">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[0.84rem] font-bold text-[#44403C]">Type</span>
                  <FilterChips label="Type de notification" value={type} onChange={setType} options={TYPES.map(({ value, label }) => ({ value, label }))} />
                </div>
                <Field label="Titre">
                  <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Promo flash : -20 % sur tout !" maxLength={80} />
                </Field>
                <Field label="Message">
                  <TextArea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={300} placeholder="Ce week-end seulement, sur toute la boutique…" />
                </Field>
                <Field label="Lien à ouvrir (facultatif)" hint="Page du site ouverte au toucher, ex. /produits?promo=1">
                  <TextInput value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="/produits?promo=1" inputMode="url" autoCapitalize="none" />
                </Field>
              </div>
            </Section>

            <Section title="Aperçu">
              <div className="flex items-start gap-3 rounded-2xl bg-[#F6F4F2] p-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[#111] text-[0.95rem] font-extrabold text-white">
                  a<span className="text-shop-accent">.</span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-[0.9rem] font-bold text-[#1C1917]">{title || "Titre de la notification"}</p>
                    <span className="shrink-0 text-[0.72rem] text-[#A8A29E]">maintenant</span>
                  </div>
                  <p className="mt-0.5 line-clamp-3 text-[0.84rem] leading-snug text-[#57534E]">{body || "Votre message apparaîtra ici."}</p>
                </div>
              </div>
            </Section>

            <Btn variant="primary" block loading={sending} onClick={send} className="min-h-12" disabled={subscriberCount === 0}>
              {!sending ? <Send /> : null}
              {sending ? "Envoi…" : `Envoyer à ${subscriberCount} abonné${subscriberCount > 1 ? "s" : ""}`}
            </Btn>
          </div>
        }
        side={
          <>
            <OrderAlerts />
            <Section title="Historique">
              {history.length === 0 ? (
                <div className="flex flex-col items-center py-6 text-center">
                  <Bell className="h-6 w-6 text-[#D6CCC6]" />
                  <p className="mt-2 text-[0.86rem] text-[#78716C]">Aucune notification envoyée.</p>
                </div>
              ) : (
                <ul className="-my-1 divide-y divide-[#F1ECE8]">
                  {history.map((item) => {
                    const typeInfo = TYPES.find((t) => t.value === item.type);
                    return (
                      <li key={item.id} className="py-2.5">
                        <p className="truncate text-[0.9rem] font-bold text-[#1C1917]">{item.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.78rem] text-[#78716C]">
                          <Badge tone={typeInfo?.tone ?? "gray"}>{typeInfo?.label ?? item.type}</Badge>
                          <span>{format(new Date(item.sentAt ?? item.createdAt), "d MMM · HH:mm", { locale: fr })}</span>
                          <span>
                            · {item.deliveredCount} envoi{item.deliveredCount > 1 ? "s" : ""}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
            <Section title="Comment les clients s'abonnent">
              <p className="text-[0.84rem] leading-relaxed text-[#57534E]">
                Depuis « Mon compte » sur la boutique : bouton « 🔔 Recevoir nos offres ». Sur iPhone, il faut d&apos;abord ajouter la
                boutique à l&apos;écran d&apos;accueil (Partager → « Sur l&apos;écran d&apos;accueil »).
              </p>
            </Section>
          </>
        }
      />
    </AdminPage>
  );
}
