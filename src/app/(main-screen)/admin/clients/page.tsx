"use client";
import { formatAmount, orderCurrency } from "@/lib/currency";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronRight, Mail, MessageCircle, Phone, X } from "lucide-react";
import { useFetch } from "@/hooks/useApi";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import {
  AdminPage,
  Badge,
  Btn,
  Empty,
  FilterChips,
  List,
  ListRow,
  Loading,
  Panel,
  SearchField,
  TextArea,
  TextInput,
  money,
} from "@/common/components/admin/kit";
import { STATUS_LABELS, STATUS_TONES, paymentBadge, type OrderStatus } from "../commandes/order-shared";
import { orderLabel } from "@/lib/order-label";

type Segment = "vip" | "new" | "lapsed" | "prospect" | "abandoned";
type Filter = "all" | Segment;

type Client = {
  id: string;
  key: string | null;
  name: string;
  email: string | null;
  telephone: string | null;
  location: string | null;
  registered: boolean;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  createdAt: string | null;
  tags: string[];
  note: string;
  segments: Segment[];
  abandonedCarts: number;
  recentOrders: {
    id: number;
    reference: string;
    number?: number | null;
    total: number;
    currency?: string | null;
    status: OrderStatus;
    paymentStatus: string;
    createdAt: string;
  }[];
};

const SEGMENTS: { value: Segment; label: string; hint: string }[] = [
  { value: "vip", label: "⭐ VIP", hint: "3 commandes payées ou plus, ou 150 000 FCFA payés" },
  { value: "new", label: "🌱 Nouveaux", hint: "1re commande il y a moins de 30 jours" },
  { value: "lapsed", label: "⏰ À relancer", hint: "Aucune commande depuis plus de 90 jours" },
  { value: "abandoned", label: "🛒 Panier abandonné", hint: "Un panier laissé au paiement, à relancer depuis « Paniers abandonnés »" },
  { value: "prospect", label: "👀 Prospects", hint: "Ont laissé leur contact au paiement sans aller au bout de la commande" },
];

/** Conversation WhatsApp avec le client (Sénégal par défaut pour un numéro à 9 chiffres). */
function whatsappChat(phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9) digits = `221${digits}`;
  return `https://wa.me/${digits}`;
}

/** Étiquettes et note interne, enregistrées sur la fiche client. */
function ClientNotes({ client }: { client: Client }) {
  const queryClient = useQueryClient();
  const [tags, setTags] = useState(client.tags);
  const [note, setNote] = useState(client.note);
  const [draftTag, setDraftTag] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(next: { tags?: string[]; note?: string }) {
    if (!client.key) return;
    setSaving(true);
    try {
      await myAxios.patch("/clients/profile", { key: client.key, name: client.name, ...next });
      await queryClient.invalidateQueries({ queryKey: ["admin-clients"] });
    } catch {
      toastMessage("Enregistrement impossible", "error");
    } finally {
      setSaving(false);
    }
  }

  function addTag() {
    const tag = draftTag.trim();
    if (!tag || tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) return setDraftTag("");
    const next = [...tags, tag];
    setTags(next);
    setDraftTag("");
    void save({ tags: next });
  }

  if (!client.key) return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#ECE7E3] bg-white p-3">
      <div>
        <p className="mb-2 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Étiquettes</p>
        {tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-[#FDECE9] py-1 pl-3 pr-1 text-[0.82rem] font-semibold text-[#C9331F]">
                {tag}
                <button
                  type="button"
                  aria-label={`Retirer ${tag}`}
                  onClick={() => {
                    const next = tags.filter((existing) => existing !== tag);
                    setTags(next);
                    void save({ tags: next });
                  }}
                  className="grid h-6 w-6 place-items-center rounded-full hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-2 flex gap-2">
          <TextInput
            value={draftTag}
            onChange={(event) => setDraftTag(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTag();
              }
            }}
            placeholder="VIP, grossiste, revendeur…"
            maxLength={30}
            className="min-h-11"
          />
          <Btn onClick={addTag} disabled={!draftTag.trim()}>
            Ajouter
          </Btn>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Note interne</p>
        <TextArea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => note !== client.note && void save({ note })}
          rows={3}
          maxLength={2000}
          placeholder="Préférences, remarques… (jamais visible par le client)"
          className="min-h-[90px] py-2.5"
        />
        {saving ? <p className="mt-1 text-[0.76rem] text-[#78716C]">Enregistrement…</p> : null}
      </div>
    </div>
  );
}

export default function AdminClients() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  // « /admin/clients?q=… » (depuis une commande) pré-remplit la recherche.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    // Lecture unique après le montage (l'URL n'est pas connue au prérendu).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (q) setSearch(q);
  }, []);

  const { data, isLoading } = useFetch<Client>("admin-clients", "/clients");
  const clients = useMemo(() => data?.results ?? [], [data]);
  const open = clients.find((client) => client.id === openId) ?? null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return clients.filter((client) => {
      if (filter !== "all" && !client.segments.includes(filter)) return false;
      if (!query) return true;
      return [client.name, client.email, client.telephone, client.location, ...client.tags]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query));
    });
  }, [clients, search, filter]);

  const counts = useMemo(
    () => Object.fromEntries(SEGMENTS.map((s) => [s.value, clients.filter((c) => c.segments.includes(s.value)).length])),
    [clients],
  );
  const activeSegment = SEGMENTS.find((segment) => segment.value === filter);
  const buyers = clients.filter((c) => c.ordersCount > 0).length;

  return (
    <AdminPage title="Clients" subtitle={`${buyers} client${buyers > 1 ? "s" : ""} · ${counts.prospect ?? 0} prospect${(counts.prospect ?? 0) > 1 ? "s" : ""}`}>
      <div className="flex flex-col gap-3">
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un nom, un numéro, une étiquette…" />
        <FilterChips<Filter>
          label="Segments de clients"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Tous", count: clients.length },
            ...SEGMENTS.map((segment) => ({ value: segment.value, label: segment.label, count: counts[segment.value] })),
          ]}
        />
        {activeSegment ? <p className="text-[0.8rem] text-[#78716C]">{activeSegment.hint}</p> : null}

        {isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty
            title={search ? "Aucun résultat" : "Aucun client"}
            description={search ? "Essayez un autre nom, numéro ou e-mail." : "Les clients apparaissent ici dès qu'ils laissent leur contact au paiement."}
          />
        ) : (
          <List>
            {filtered.map((client) => (
              <ListRow
                key={client.id}
                onClick={() => setOpenId(client.id)}
                title={client.name || "Client sans nom"}
                badge={
                  <>
                    {client.segments.includes("vip") ? <Badge tone="brand">⭐ VIP</Badge> : null}
                    {client.segments.includes("new") ? <Badge tone="green">Nouveau</Badge> : null}
                    {client.segments.includes("prospect") ? <Badge tone="gray">Prospect</Badge> : null}
                    {client.abandonedCarts > 0 ? <Badge tone="amber">🛒 Panier</Badge> : null}
                    {client.registered ? <Badge tone="blue">Compte</Badge> : null}
                    {client.tags.slice(0, 2).map((tag) => (
                      <Badge key={tag} tone="gray">
                        {tag}
                      </Badge>
                    ))}
                  </>
                }
                meta={[client.location, client.telephone].filter(Boolean).join("  ·  ")}
                trailing={
                  client.ordersCount > 0 ? (
                    <>
                      {money(client.totalSpent)}
                      <span className="block text-[0.75rem] font-medium text-[#78716C]">
                        {client.ordersCount} commande{client.ordersCount > 1 ? "s" : ""}
                      </span>
                    </>
                  ) : null
                }
              />
            ))}
          </List>
        )}
      </div>

      <Panel open={Boolean(open)} onClose={() => setOpenId(null)} title={open?.name || "Client"}>
        {open ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-[#ECE7E3] bg-white p-3">
                <p className="text-[0.76rem] font-bold text-[#78716C]">Total payé</p>
                <p className="mt-1 text-[1.2rem] font-bold">{money(open.totalSpent)}</p>
              </div>
              <div className="rounded-2xl border border-[#ECE7E3] bg-white p-3">
                <p className="text-[0.76rem] font-bold text-[#78716C]">Commandes</p>
                <p className="mt-1 text-[1.2rem] font-bold">{open.ordersCount}</p>
              </div>
            </div>

            {open.telephone ? (
              <a
                href={whatsappChat(open.telephone)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#047857] font-bold text-white"
              >
                <MessageCircle className="h-[18px] w-[18px]" />
                Écrire sur WhatsApp
              </a>
            ) : null}

            <div className="flex flex-col rounded-2xl border border-[#ECE7E3] bg-white px-3 py-1">
              {open.telephone ? (
                <a href={`tel:${open.telephone}`} className="flex min-h-12 items-center gap-3 font-semibold text-[#C9331F]">
                  <Phone className="h-[18px] w-[18px]" />
                  {open.telephone}
                </a>
              ) : null}
              {open.email ? (
                <a href={`mailto:${open.email}`} className="flex min-h-12 items-center gap-3 border-t border-[#F1ECE8] text-[#44403C]">
                  <Mail className="h-[18px] w-[18px] text-[#78716C]" />
                  <span className="truncate">{open.email}</span>
                </a>
              ) : null}
              <p className="flex min-h-12 items-center border-t border-[#F1ECE8] text-[0.86rem] text-[#78716C]">
                {open.location ? `${open.location} · ` : ""}
                {open.registered ? "Compte client" : open.ordersCount ? "Commande sans compte" : "Prospect (aucune commande)"}
              </p>
              {open.abandonedCarts > 0 ? (
                <Link href="/admin/paniers" className="flex min-h-12 items-center border-t border-[#F1ECE8] text-[0.86rem] font-semibold text-[#B45309]">
                  🛒 {open.abandonedCarts} panier{open.abandonedCarts > 1 ? "s" : ""} abandonné{open.abandonedCarts > 1 ? "s" : ""} — relancer
                </Link>
              ) : null}
            </div>

            <ClientNotes key={open.id} client={open} />

            <div>
              <p className="mb-2 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Dernières commandes</p>
              {open.recentOrders.length === 0 ? (
                <p className="text-[0.88rem] text-[#78716C]">Aucune commande pour le moment.</p>
              ) : (
                <ul className="overflow-hidden rounded-2xl border border-[#ECE7E3] bg-white">
                  {open.recentOrders.map((order) => {
                    const pay = paymentBadge({ ...order, paiement: "", paymentDeclaredAt: null });
                    return (
                      <li key={order.id} className="border-t border-[#F1ECE8] first:border-t-0">
                        <Link href={`/admin/commandes/${order.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-[#FBF9F8]">
                          <span className="min-w-0 flex-1">
                            <span className="block text-[0.88rem] font-bold text-[#1C1917]">
                              {format(new Date(order.createdAt), "d MMM yyyy", { locale: fr })}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[0.78rem] text-[#78716C]">
                              <Badge tone={STATUS_TONES[order.status]}>{STATUS_LABELS[order.status]}</Badge>
                              {pay ? <Badge tone={pay.tone}>{pay.label}</Badge> : null}
                              <span className="font-mono">{orderLabel(order)}</span>
                            </span>
                          </span>
                          <span className="text-[0.9rem] font-bold text-[#1C1917]">{formatAmount(order.total, orderCurrency(order))}</span>
                          <ChevronRight className="h-4 w-4 text-[#A8A29E]" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Panel>
    </AdminPage>
  );
}
