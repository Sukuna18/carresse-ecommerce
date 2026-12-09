"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Check, ChevronRight, MessageCircle, Plane, Plus, Ship, Trash2, X } from "lucide-react";
import { useFetch } from "@/hooks/useApi";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { formatWeight } from "@/lib/shipping";
import { LOT_NEXT, LOT_STATUS_LABELS, LOT_STATUSES, type LotStatus } from "@/lib/import-lots";
import {
  Badge,
  Btn,
  Checkbox,
  Empty,
  Field,
  FilterChips,
  Loading,
  Panel,
  Segmented,
  TextArea,
  TextInput,
  money,
  type Tone,
} from "@/common/components/admin/kit";
import { whatsappNumber } from "../commandes/order-shared";
import { orderLabel } from "@/lib/order-label";

type LotOrder = {
  id: number;
  reference: string;
  number?: number | null;
  prenom: string;
  nom: string;
  telephone?: string;
  ville: string;
  total: number | string;
  status: string;
  paymentStatus: string;
  shippingWeight: number | string | null;
  createdAt: string;
  /** Lien de suivi signé (coordonnées + envoi du reçu visibles par le client). */
  trackPath?: string;
};

type Lot = {
  id: number;
  name: string;
  mode: "express" | "fret";
  status: LotStatus;
  carrier: string | null;
  trackingNumber: string | null;
  notes: string | null;
  departedAt: string | null;
  eta: string | null;
  arrivedAt: string | null;
  createdAt: string;
  orders: LotOrder[];
};

const LOTS_KEY = "lots";
const STATUS_TONES: Record<LotStatus, Tone> = { ordered: "amber", in_transit: "blue", arrived: "green" };
const SHORT: Record<LotStatus, string> = { ordered: "Chez le fournisseur", in_transit: "En transit", arrived: "Arrivé à Dakar" };

type Filter = "active" | "arrived" | "all";

const d = (value: string | null) => (value ? format(new Date(value), "d MMM yyyy", { locale: fr }) : null);

function lotWeight(lot: Lot) {
  return lot.orders.reduce((sum, o) => sum + (Number(o.shippingWeight) || 0), 0);
}

function ModeIcon({ mode, className }: { mode: string; className?: string }) {
  return mode === "fret" ? <Ship className={className} /> : <Plane className={className} />;
}

/** Message WhatsApp pré-rempli selon l'étape du lot. */
function notifyMessage(lot: Lot, order: LotOrder) {
  const track = `${window.location.origin}${order.trackPath ?? `/commande/${encodeURIComponent(order.reference)}`}`;
  const hello = `Bonjour ${order.prenom} 👋`;
  const body =
    lot.status === "ordered"
      ? `Votre commande ${orderLabel(order)} a bien été commandée chez notre fournisseur. Nous vous prévenons dès son expédition.`
      : lot.status === "in_transit"
        ? `Bonne nouvelle : votre commande ${orderLabel(order)} a été expédiée (transport ${lot.mode === "fret" ? "fret" : "express"}).${lot.eta ? ` Arrivée prévue vers le ${d(lot.eta)}.` : ""}`
        : `Votre commande ${orderLabel(order)} est arrivée à Dakar ! Nous vous contactons très vite pour la livraison.`;
  return [hello, body, `Suivre votre commande : ${track}`].join("\n\n");
}

export default function LotsTab() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("active");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useFetch<Lot>(LOTS_KEY, "/lots");
  const lots = useMemo(() => data?.results ?? [], [data]);
  const open = lots.find((lot) => lot.id === openId) ?? null;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [LOTS_KEY] });
    queryClient.invalidateQueries({ queryKey: ["lots-eligible"] });
    queryClient.invalidateQueries({ queryKey: ["logistics"] });
    queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["admin-order"] });
  };

  const counts = {
    active: lots.filter((l) => l.status !== "arrived").length,
    arrived: lots.filter((l) => l.status === "arrived").length,
    all: lots.length,
  };
  const shown = lots.filter((l) => (filter === "all" ? true : filter === "arrived" ? l.status === "arrived" : l.status !== "arrived"));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterChips<Filter>
          label="Lots"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "active", label: "En cours", count: counts.active },
            { value: "arrived", label: "Arrivés", count: counts.arrived },
            { value: "all", label: "Tous", count: counts.all },
          ]}
        />
        <Btn variant="primary" onClick={() => setCreating(true)}>
          <Plus />
          Nouveau lot
        </Btn>
      </div>
      <p className="text-[0.8rem] text-[#78716C]">
        Un lot = un envoi groupé depuis le fournisseur (colis express ou conteneur fret). Quand le lot avance, toutes ses commandes avancent
        avec lui et le client le voit sur son suivi.
      </p>

      {isLoading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty
          title={filter === "arrived" ? "Aucun lot arrivé" : "Aucun lot en cours"}
          description="Créez un lot, puis ajoutez-y les commandes payées qui partent ensemble."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((lot) => {
            const weight = lotWeight(lot);
            return (
              <button
                key={lot.id}
                type="button"
                onClick={() => setOpenId(lot.id)}
                className="flex items-start gap-3 rounded-2xl border border-[#ECE7E3] bg-white p-4 text-left transition hover:border-[#D6CFC9]"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F6F4F2]">
                  <ModeIcon mode={lot.mode} className="h-5 w-5 text-[#1C1917]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[1rem] font-bold text-[#1C1917]">{lot.name}</span>
                    <Badge tone={STATUS_TONES[lot.status]}>{SHORT[lot.status]}</Badge>
                  </span>
                  <span className="mt-1 block text-[0.82rem] text-[#78716C]">
                    {lot.orders.length} commande{lot.orders.length > 1 ? "s" : ""}
                    {weight > 0 ? ` · ${formatWeight(weight)}` : ""}
                    {lot.trackingNumber ? ` · ${lot.trackingNumber}` : ""}
                  </span>
                  <span className="mt-0.5 block text-[0.82rem] text-[#78716C]">
                    {lot.status === "arrived"
                      ? `Arrivé le ${d(lot.arrivedAt)}`
                      : lot.status === "in_transit"
                        ? `Parti le ${d(lot.departedAt)}${lot.eta ? ` · arrivée prévue ${d(lot.eta)}` : ""}`
                        : `Créé le ${d(lot.createdAt)}`}
                  </span>
                </span>
                <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-[#A8A29E]" />
              </button>
            );
          })}
        </div>
      )}

      <CreateLotPanel
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(lot) => {
          refresh();
          setCreating(false);
          setOpenId(lot.id);
        }}
      />
      {open ? <LotPanel key={open.id} lot={open} onClose={() => setOpenId(null)} onChange={refresh} /> : null}
    </div>
  );
}

function CreateLotPanel({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (lot: Lot) => void }) {
  const [mode, setMode] = useState<"express" | "fret">("fret");
  const [name, setName] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [saving, setSaving] = useState(false);

  async function create() {
    setSaving(true);
    try {
      const { data } = await myAxios.post<Lot>("/lots", { mode, name, carrier, trackingNumber });
      setName("");
      setCarrier("");
      setTrackingNumber("");
      toastMessage(`Lot ${data.name} créé`, "success");
      onCreated(data);
    } catch {
      toastMessage("Création impossible", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      open={open}
      onClose={onClose}
      title="Nouveau lot"
      footer={
        <>
          <Btn block onClick={onClose}>
            Annuler
          </Btn>
          <Btn block variant="primary" loading={saving} onClick={create}>
            Créer le lot
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Mode de transport">
          <Segmented
            options={[
              { value: "fret", label: "🚢 Fret" },
              { value: "express", label: "✈️ Express" },
            ]}
            value={mode}
            onChange={setMode}
          />
        </Field>
        <Field label="Nom (optionnel)" hint={`Par défaut : « ${mode === "fret" ? "Fret" : "Express"} #n »`}>
          <TextInput value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ex. Conteneur décembre" />
        </Field>
        <Field label="Transitaire (optionnel)">
          <TextInput value={carrier} maxLength={80} onChange={(e) => setCarrier(e.target.value)} placeholder="Nom du cargo / transitaire" />
        </Field>
        <Field label="N° de suivi (optionnel)" hint="Visible par le client une fois le lot expédié.">
          <TextInput value={trackingNumber} maxLength={120} onChange={(e) => setTrackingNumber(e.target.value)} />
        </Field>
      </div>
    </Panel>
  );
}

function LotPanel({ lot, onClose, onChange }: { lot: Lot; onClose: () => void; onChange: () => void }) {
  const [view, setView] = useState<"lot" | "add" | "notify">("lot");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState({
    name: lot.name,
    carrier: lot.carrier ?? "",
    trackingNumber: lot.trackingNumber ?? "",
    eta: lot.eta ? lot.eta.slice(0, 10) : "",
    notes: lot.notes ?? "",
  });
  const dirty =
    draft.name !== lot.name ||
    draft.carrier !== (lot.carrier ?? "") ||
    draft.trackingNumber !== (lot.trackingNumber ?? "") ||
    draft.eta !== (lot.eta ? lot.eta.slice(0, 10) : "") ||
    draft.notes !== (lot.notes ?? "");

  async function patch(body: Record<string, unknown>, success: string) {
    setSaving(true);
    try {
      await myAxios.patch(`/lots/${lot.id}`, body);
      toastMessage(success, "success");
      onChange();
      return true;
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(message ?? "Modification impossible", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    try {
      await myAxios.delete(`/lots/${lot.id}`);
      toastMessage("Lot supprimé", "success");
      onChange();
      onClose();
    } catch {
      toastMessage("Suppression impossible", "error");
    } finally {
      setSaving(false);
    }
  }

  const next = LOT_NEXT[lot.status];
  const current = LOT_STATUSES.indexOf(lot.status);
  const weight = lotWeight(lot);
  const total = lot.orders.reduce((sum, o) => sum + Number(o.total), 0);

  if (view === "add") return <AddOrdersPanel lot={lot} onBack={() => setView("lot")} onClose={onClose} onAdded={onChange} />;
  if (view === "notify") return <NotifyPanel lot={lot} onBack={() => setView("lot")} onClose={onClose} />;

  return (
    <Panel
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <ModeIcon mode={lot.mode} className="h-5 w-5" /> {lot.name}
        </span>
      }
      footer={
        dirty ? (
          <Btn
            block
            variant="primary"
            loading={saving}
            onClick={() =>
              patch(
                { name: draft.name, carrier: draft.carrier, trackingNumber: draft.trackingNumber, notes: draft.notes, eta: draft.eta || null },
                "Lot enregistré",
              )
            }
          >
            Enregistrer
          </Btn>
        ) : next ? (
          <Btn block variant="primary" loading={saving} onClick={() => patch({ status: next.status }, LOT_STATUS_LABELS[next.status])}>
            {next.action}
          </Btn>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {/* Étapes du lot */}
        <ol className="flex flex-col gap-2 rounded-2xl border border-[#ECE7E3] bg-white p-3">
          {LOT_STATUSES.map((status, i) => {
            const done = i <= current;
            const date = status === "ordered" ? lot.createdAt : status === "in_transit" ? lot.departedAt : lot.arrivedAt;
            return (
              <li key={status} className="flex items-center gap-3">
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.75rem] font-bold",
                    done ? "bg-shop-accent text-white" : "bg-[#F3EFEC] text-[#A8A29E]",
                  )}
                >
                  {i < current ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[0.9rem]", done ? "font-bold text-[#1C1917]" : "text-[#A8A29E]")}>{LOT_STATUS_LABELS[status]}</span>
                  {done && date ? <span className="block text-[0.76rem] text-[#78716C]">{d(date)}</span> : null}
                </span>
              </li>
            );
          })}
          {current > 0 ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => patch({ status: LOT_STATUSES[current - 1] }, "Étape annulée")}
              className="self-start pl-10 text-[0.78rem] font-semibold text-[#78716C] underline underline-offset-2"
            >
              Revenir à l&apos;étape précédente
            </button>
          ) : null}
        </ol>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: "Commandes", value: String(lot.orders.length) },
            { label: "Poids", value: weight > 0 ? formatWeight(weight) : "—" },
            { label: "Valeur", value: money(total) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-[#ECE7E3] bg-white p-2.5">
              <p className="text-[0.72rem] font-bold text-[#78716C]">{stat.label}</p>
              <p className="mt-0.5 truncate text-[0.95rem] font-bold">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Commandes du lot */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Commandes du lot</p>
            <button type="button" onClick={() => setView("add")} className="text-[0.84rem] font-bold text-shop-accent">
              + Ajouter
            </button>
          </div>
          {lot.orders.length === 0 ? (
            <p className="rounded-xl bg-[#F7F4F2] px-3 py-3 text-[0.84rem] text-[#78716C]">
              Aucune commande. Ajoutez les commandes payées qui partent dans cet envoi.
            </p>
          ) : (
            <ul className="overflow-hidden rounded-2xl border border-[#ECE7E3] bg-white">
              {lot.orders.map((order) => (
                <li key={order.id} className="flex items-center gap-2 border-t border-[#F1ECE8] px-3 py-2 first:border-t-0">
                  <Link href={`/admin/commandes/${order.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[0.88rem] font-bold text-[#1C1917]">
                      {order.prenom} {order.nom}
                    </span>
                    <span className="block truncate text-[0.76rem] text-[#78716C]">
                      <span className="font-mono">{orderLabel(order)}</span> · {order.ville}
                      {Number(order.shippingWeight) > 0 ? ` · ${formatWeight(order.shippingWeight)}` : ""}
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Retirer ${orderLabel(order)} du lot`}
                    disabled={saving}
                    onClick={() => patch({ removeOrderIds: [order.id] }, "Commande retirée du lot")}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#A8A29E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {lot.orders.length > 0 ? (
          <Btn block onClick={() => setView("notify")}>
            <MessageCircle />
            Prévenir les clients
          </Btn>
        ) : null}

        {/* Infos du lot */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#ECE7E3] bg-white p-3">
          <Field label="Nom du lot">
            <TextInput value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Transitaire">
              <TextInput value={draft.carrier} maxLength={80} onChange={(e) => setDraft({ ...draft, carrier: e.target.value })} />
            </Field>
            <Field label="N° de suivi">
              <TextInput value={draft.trackingNumber} maxLength={120} onChange={(e) => setDraft({ ...draft, trackingNumber: e.target.value })} />
            </Field>
          </div>
          <Field label="Arrivée prévue" hint="Calculée au départ d'après le délai du mode ; vous pouvez l'ajuster.">
            <TextInput type="date" value={draft.eta} onChange={(e) => setDraft({ ...draft, eta: e.target.value })} />
          </Field>
          <Field label="Note interne">
            <TextArea value={draft.notes} maxLength={2000} rows={2} className="min-h-[70px]" onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          </Field>
        </div>

        {confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3">
            <p className="text-[0.86rem] text-[#991B1B]">Supprimer ce lot ? Ses commandes redeviennent « sans lot ».</p>
            <div className="grid grid-cols-2 gap-2">
              <Btn onClick={() => setConfirmDelete(false)}>Annuler</Btn>
              <Btn variant="danger" loading={saving} onClick={remove}>
                Supprimer
              </Btn>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-2 self-start text-[0.86rem] font-semibold text-[#B91C1C]"
          >
            <Trash2 className="h-4 w-4" /> Supprimer le lot
          </button>
        )}
      </div>
    </Panel>
  );
}

function AddOrdersPanel({ lot, onBack, onClose, onAdded }: { lot: Lot; onBack: () => void; onClose: () => void; onAdded: () => void }) {
  const [allModes, setAllModes] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const url = allModes ? "/lots/eligible" : `/lots/eligible?mode=${lot.mode}`;
  const { data, isLoading } = useFetch<LotOrder & { livraison: string }>("lots-eligible", url);
  const orders = data?.results ?? [];

  async function add() {
    setSaving(true);
    try {
      await myAxios.patch(`/lots/${lot.id}`, { addOrderIds: selected });
      toastMessage(`${selected.length} commande${selected.length > 1 ? "s" : ""} ajoutée${selected.length > 1 ? "s" : ""}`, "success");
      onAdded();
      onBack();
    } catch {
      toastMessage("Ajout impossible", "error");
    } finally {
      setSaving(false);
    }
  }

  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Panel
      open
      onClose={onClose}
      title={`Ajouter au lot ${lot.name}`}
      footer={
        <>
          <Btn block onClick={onBack}>
            Retour
          </Btn>
          <Btn block variant="primary" disabled={selected.length === 0} loading={saving} onClick={add}>
            Ajouter {selected.length > 0 ? `(${selected.length})` : ""}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[0.82rem] text-[#78716C]">
          Commandes payées ou confirmées, pas encore dans un lot
          {allModes ? "" : ` — transport ${lot.mode === "fret" ? "Fret" : "Express"} uniquement`}.{" "}
          <button type="button" className="font-semibold underline" onClick={() => setAllModes(!allModes)}>
            {allModes ? "Filtrer par mode" : "Voir tous les modes"}
          </button>
        </p>
        {isLoading ? (
          <Loading />
        ) : orders.length === 0 ? (
          <Empty title="Aucune commande à ajouter" description="Les commandes apparaissent ici une fois payées ou confirmées." />
        ) : (
          <>
            <button
              type="button"
              className="self-start text-[0.84rem] font-bold text-shop-accent"
              onClick={() => setSelected(selected.length === orders.length ? [] : orders.map((o) => o.id))}
            >
              {selected.length === orders.length ? "Tout désélectionner" : "Tout sélectionner"}
            </button>
            <ul className="overflow-hidden rounded-2xl border border-[#ECE7E3] bg-white">
              {orders.map((order) => (
                <li key={order.id} className="border-t border-[#F1ECE8] first:border-t-0">
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2">
                    <Checkbox checked={selected.includes(order.id)} onChange={() => toggle(order.id)} label={`Sélectionner ${orderLabel(order)}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.88rem] font-bold">
                        {order.prenom} {order.nom}
                      </span>
                      <span className="block truncate text-[0.76rem] text-[#78716C]">
                        <span className="font-mono">{orderLabel(order)}</span> · {order.ville} · {d(order.createdAt)}
                        {allModes ? ` · ${order.livraison === "fret" ? "Fret" : "Express"}` : ""}
                      </span>
                    </span>
                    <span className="text-right text-[0.84rem] font-bold">
                      {money(order.total)}
                      {Number(order.shippingWeight) > 0 ? (
                        <span className="block text-[0.74rem] font-medium text-[#78716C]">{formatWeight(order.shippingWeight)}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}

function NotifyPanel({ lot, onBack, onClose }: { lot: Lot; onBack: () => void; onClose: () => void }) {
  const [sent, setSent] = useState<number[]>([]);

  return (
    <Panel
      open
      onClose={onClose}
      title="Prévenir les clients"
      footer={
        <Btn block onClick={onBack}>
          Retour au lot
        </Btn>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[0.84rem] text-[#78716C]">
          Étape actuelle : <strong className="text-[#1C1917]">{LOT_STATUS_LABELS[lot.status]}</strong>. Chaque bouton ouvre WhatsApp avec un
          message prêt à envoyer (avec le lien de suivi).
        </p>
        <ul className="overflow-hidden rounded-2xl border border-[#ECE7E3] bg-white">
          {lot.orders.map((order) => {
            const phone = order.telephone ? whatsappNumber(order.telephone) : "";
            const done = sent.includes(order.id);
            return (
              <li key={order.id} className="flex items-center gap-3 border-t border-[#F1ECE8] px-3 py-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.88rem] font-bold">
                    {order.prenom} {order.nom}
                  </span>
                  <span className="block truncate font-mono text-[0.76rem] text-[#78716C]">{orderLabel(order)}</span>
                </span>
                {phone ? (
                  <a
                    href={`https://wa.me/${phone}?text=${encodeURIComponent(notifyMessage(lot, order))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setSent((s) => [...s, order.id])}
                    className={cn(
                      "inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-[0.84rem] font-bold",
                      done ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#047857] text-white",
                    )}
                  >
                    {done ? <Check className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                    {done ? "Envoyé" : "WhatsApp"}
                  </a>
                ) : (
                  <span className="text-[0.78rem] text-[#A8A29E]">Pas de numéro</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}
