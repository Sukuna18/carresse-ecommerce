"use client";

import { formatPhone } from "@/lib/phone";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, MapPin, Pencil, Phone, Printer, Trash2, UserPlus } from "lucide-react";
import { useFetchOne, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { NEXT_SHIPMENT_STATUS, SHIPMENT_STATUS } from "@/common/constants";
import {
  AdminPage,
  Badge,
  Btn,
  Card,
  Empty,
  FilterChips,
  Loading,
  Panel,
  SearchField,
  Select,
  Thumb,
  money,
  type Tone,
} from "@/common/components/admin/kit";
import { printOrderLabels } from "../commandes/print-labels";
import { LABEL_NOT_READY, startLabelPrint, useLabelPdf } from "@/common/components/admin/label-print";
import LivreurPanel from "./LivreurPanel";
import LotsTab from "./LotsTab";
import { BRAND } from "@/config/brand";
import type { Livreur, LogisticsData, Order, Shipment } from "./types";
import { orderLabel } from "@/lib/order-label";

type Tab = "lots" | "preparation" | "expeditions" | "livreurs";

/** Lots d'import : seulement avec le module import (src/config/brand.ts). */
const WITH_LOTS = BRAND.modules.importLogistics;

const SHIPMENT_TONES: Record<string, Tone> = {
  prepared: "amber",
  assigned: "blue",
  picked_up: "brand",
  in_transit: "brand",
  delivered: "green",
  failed: "red",
  returned: "gray",
};

const shipmentLabel = (status: string) => SHIPMENT_STATUS.find((s) => s.value === status)?.label ?? status;

function matches(order: Order, query: string) {
  if (!query) return true;
  return [orderLabel(order), order.reference, order.prenom, order.nom, order.telephone, order.ville, order.adresse]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

export default function AdminLogistique() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>(WITH_LOTS ? "lots" : "preparation");
  const [search, setSearch] = useState("");
  const [livreurPanel, setLivreurPanel] = useState<{ open: boolean; livreur: Livreur | null }>({ open: false, livreur: null });

  const { data, isLoading } = useFetchOne<LogisticsData>("logistics", "/logistics");
  const toPrep = useMemo(() => data?.toPrep ?? [], [data]);
  const inProgress = useMemo(() => data?.inProgress ?? [], [data]);
  const livreurs = useMemo(() => data?.livreurs ?? [], [data]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["logistics"] });
    queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["admin-order"] });
  };

  const query = search.trim().toLowerCase().replace(/^#/, "");
  const prepList = toPrep.filter((order) => matches(order, query));
  const shipList = inProgress.filter(
    (s) => matches(s.order, query) || (s.trackingNumber ?? "").toLowerCase().includes(query) || (s.livreur?.nom ?? "").toLowerCase().includes(query),
  );
  const livreurList = livreurs.filter((l) => !query || [l.nom, l.telephone, ...l.zones].join(" ").toLowerCase().includes(query));

  return (
    <AdminPage
      title="Logistique"
      subtitle={`${toPrep.length} à préparer · ${inProgress.length} en cours · ${livreurs.length} livreur${livreurs.length > 1 ? "s" : ""}`}
      actions={
        <Btn variant="primary" onClick={() => setLivreurPanel({ open: true, livreur: null })}>
          <UserPlus />
          <span className="hidden sm:inline">Nouveau livreur</span>
        </Btn>
      }
    >
      <div className="flex flex-col gap-3">
        <FilterChips
          label="Onglets logistique"
          value={tab}
          onChange={setTab}
          options={[
            ...(WITH_LOTS ? [{ value: "lots" as const, label: "Lots import" }] : []),
            { value: "preparation", label: "Préparation", count: toPrep.length },
            { value: "expeditions", label: "Expéditions", count: inProgress.length },
            { value: "livreurs", label: "Livreurs", count: livreurs.length },
          ]}
        />
        {tab === "lots" ? null : (
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder={tab === "livreurs" ? "Rechercher un livreur, une zone…" : "Rechercher une commande, un client, une ville…"}
          />
        )}

        {tab === "lots" ? (
          <LotsTab />
        ) : isLoading ? (
          <Loading />
        ) : tab === "preparation" ? (
          <PreparationTab orders={prepList} livreurs={livreurs} onDone={refresh} />
        ) : tab === "expeditions" ? (
          <ExpeditionsTab shipments={shipList} livreurs={livreurs} onDone={refresh} />
        ) : (
          <LivreursTab
            livreurs={livreurList}
            onEdit={(livreur) => setLivreurPanel({ open: true, livreur })}
            onDone={refresh}
          />
        )}
      </div>

      <LivreurPanel
        open={livreurPanel.open}
        livreur={livreurPanel.livreur}
        onClose={() => setLivreurPanel({ open: false, livreur: null })}
      />
    </AdminPage>
  );
}

/* ─── Préparation ─────────────────────────────────────────────────────────── */

/** Bouton « Imprimer l'étiquette » d'une commande (app iPhone : PDF prêt avant l'appui). */
function LabelPrintButton({ order }: { order: Order }) {
  const labelPdf = useLabelPdf([order.id]);
  return (
    <Btn
      aria-label="Imprimer l'étiquette"
      onClick={() =>
        startLabelPrint(
          labelPdf,
          () => {
            if (!printOrderLabels([order])) toastMessage("Autorise les fenêtres pop-up pour imprimer", "error");
          },
          () => toastMessage(LABEL_NOT_READY, "error"),
        )
      }
    >
      <Printer />
    </Btn>
  );
}

function PreparationTab({ orders, livreurs, onDone }: { orders: Order[]; livreurs: Livreur[]; onDone: () => void }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [selectedLivreur, setSelectedLivreur] = useState<Record<number, string>>({});

  const create = useMutationApi<unknown, { orderId: number; livreurId?: number }>("/logistics/shipments", "POST", {
    onSuccess: () => {
      toastMessage("Colis préparé, expédition créée", "success");
      onDone();
    },
  });

  if (orders.length === 0) {
    return <Empty title="Rien à préparer" description="Les commandes confirmées sans expédition apparaîtront ici." />;
  }

  const available = livreurs.filter((l) => l.disponible);

  return (
    <ul className="flex flex-col gap-3">
      {orders.map((order) => {
        const open = expanded === order.id;
        const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
        return (
          <li key={order.id}>
            <Card className="overflow-hidden">
              <button
                type="button"
                onClick={() => setExpanded(open ? null : order.id)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#FBF9F8]"
                aria-expanded={open}
              >
                <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 text-[#A8A29E] transition-transform", open && "rotate-180")} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[0.98rem] font-bold">
                      {order.prenom} {order.nom}
                    </span>
                    <span className="shrink-0 text-[0.92rem] font-bold">{money(order.total)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-[0.82rem] text-[#57534E]">
                    {orderLabel(order)} · {order.ville}
                    {order.quartier ? `, ${order.quartier}` : ""} · {units} article{units > 1 ? "s" : ""}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={order.livraison === "express" ? "brand" : "gray"}>
                      {order.livraison === "express" ? "Express" : "Standard"}
                    </Badge>
                  </span>
                </span>
              </button>

              {open ? (
                <div className="border-t border-[#F1ECE8] px-4 py-3">
                  <p className="flex items-start gap-2 text-[0.86rem] text-[#44403C]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#A8A29E]" />
                    {[order.adresse, order.quartier, order.ville].filter(Boolean).join(", ")}
                  </p>
                  <a href={`tel:${order.telephone}`} className="mt-1 flex items-center gap-2 text-[0.86rem] font-semibold text-[#1C1917]">
                    <Phone className="h-4 w-4 text-[#A8A29E]" />
                    {formatPhone(order.telephone)}
                  </a>
                  <ul className="mt-3 flex flex-col gap-2">
                    {order.items.map((item, i) => (
                      <li key={i} className="flex items-center gap-3 text-[0.88rem]">
                        <Thumb src={item.productImage} />
                        <span className="min-w-0 flex-1 truncate">{item.productName}</span>
                        <span className="font-bold">× {item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/admin/commandes/${order.id}`} className="mt-3 inline-block text-[0.84rem] font-semibold text-[#57534E] hover:text-[#1C1917]">
                    Voir la commande →
                  </Link>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 border-t border-[#F1ECE8] bg-[#FBF9F8] px-4 py-3 sm:flex-row sm:items-center">
                <Select
                  aria-label="Livreur"
                  value={selectedLivreur[order.id] ?? ""}
                  onChange={(e) => setSelectedLivreur((s) => ({ ...s, [order.id]: e.target.value }))}
                  className="sm:max-w-[260px]"
                >
                  <option value="">Sans livreur (à assigner plus tard)</option>
                  {available.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nom} — {l.telephone}
                    </option>
                  ))}
                </Select>
                <div className="flex gap-2 sm:ml-auto">
                  <LabelPrintButton order={order} />
                  <Btn
                    variant="primary"
                    className="flex-1 sm:flex-none"
                    loading={create.isPending && create.variables?.orderId === order.id}
                    onClick={() =>
                      create.mutate({
                        orderId: order.id,
                        ...(selectedLivreur[order.id] ? { livreurId: Number(selectedLivreur[order.id]) } : {}),
                      })
                    }
                  >
                    Préparer le colis
                  </Btn>
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

/* ─── Expéditions ─────────────────────────────────────────────────────────── */

function ExpeditionsTab({ shipments, livreurs, onDone }: { shipments: Shipment[]; livreurs: Livreur[]; onDone: () => void }) {
  const update = useMutationApi<unknown, { id: number; status?: string; livreurId?: number | null }>(
    (d) => ({ url: `/logistics/shipments/${d.id}`, data: d }),
    "PATCH",
    {
      onSuccess: () => {
        toastMessage("Expédition mise à jour", "success");
        onDone();
      },
    },
  );

  if (shipments.length === 0) {
    return <Empty title="Aucune expédition en cours" description="Les colis préparés apparaîtront ici jusqu'à leur livraison." />;
  }

  const available = livreurs.filter((l) => l.disponible);

  return (
    <ul className="flex flex-col gap-3">
      {shipments.map((s) => {
        const nexts = NEXT_SHIPMENT_STATUS[s.status] ?? [];
        const busy = update.isPending && update.variables?.id === s.id;
        return (
          <li key={s.id}>
            <Card className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/admin/commandes/${s.orderId}`} className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={SHIPMENT_TONES[s.status] ?? "gray"}>{shipmentLabel(s.status)}</Badge>
                    <span className="truncate text-[0.98rem] font-bold">
                      {s.order.prenom} {s.order.nom}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-[0.82rem] text-[#57534E]">
                    {[orderLabel(s.order), s.trackingNumber, s.order.ville].filter(Boolean).join(" · ")}
                  </span>
                </Link>
                <a
                  href={`tel:${s.order.telephone}`}
                  aria-label={`Appeler ${s.order.prenom}`}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F3EFEC] text-[#1C1917]"
                >
                  <Phone className="h-[18px] w-[18px]" />
                </a>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select
                  aria-label="Livreur"
                  value={s.livreur ? String(s.livreur.id) : ""}
                  disabled={busy}
                  onChange={(e) => update.mutate({ id: s.id, livreurId: e.target.value ? Number(e.target.value) : null })}
                  className="sm:max-w-[240px]"
                >
                  <option value="">Aucun livreur</option>
                  {s.livreur && !available.some((l) => l.id === s.livreur!.id) ? (
                    <option value={s.livreur.id}>{s.livreur.nom}</option>
                  ) : null}
                  {available.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nom}
                    </option>
                  ))}
                </Select>
                <div className="flex flex-wrap gap-2 sm:ml-auto">
                  {nexts.map((ns) => (
                    <Btn
                      key={ns}
                      size="sm"
                      variant={ns === "failed" ? "danger" : ns === "delivered" ? "green" : "secondary"}
                      disabled={busy}
                      onClick={() => update.mutate({ id: s.id, status: ns })}
                    >
                      {shipmentLabel(ns)}
                    </Btn>
                  ))}
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

/* ─── Livreurs ────────────────────────────────────────────────────────────── */

function LivreursTab({ livreurs, onEdit, onDone }: { livreurs: Livreur[]; onEdit: (l: Livreur) => void; onDone: () => void }) {
  const [toDelete, setToDelete] = useState<Livreur | null>(null);

  const toggle = useMutationApi<unknown, { id: number; disponible: boolean }>(
    (d) => ({ url: `/logistics/livreurs/${d.id}`, data: { disponible: d.disponible } }),
    "PATCH",
    { onSuccess: onDone },
  );

  const remove = useMutationApi<unknown, { id: number }>((d) => `/logistics/livreurs/${d.id}`, "DELETE", {
    onSuccess: () => {
      toastMessage("Livreur supprimé", "success");
      setToDelete(null);
      onDone();
    },
  });

  if (livreurs.length === 0) {
    return <Empty title="Aucun livreur" description="Ajoute tes livreurs pour leur assigner des colis." />;
  }

  return (
    <>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-[#F1ECE8]">
          {livreurs.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F1EFED] text-[0.95rem] font-bold text-[#1C1917]">
                {l.nom[0]?.toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-[0.95rem] font-bold">{l.nom}</span>
                  <Badge tone={l.disponible ? "green" : "gray"}>{l.disponible ? "Disponible" : "Occupé"}</Badge>
                </span>
                <span className="mt-0.5 block truncate text-[0.82rem] text-[#78716C]">
                  {[l.telephone, l.zones.join(", "), `${l._count?.livraisons ?? 0} livraison(s)`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <div className="flex items-center gap-1">
                <Btn
                  size="sm"
                  disabled={toggle.isPending && toggle.variables?.id === l.id}
                  onClick={() => toggle.mutate({ id: l.id, disponible: !l.disponible })}
                >
                  {l.disponible ? "Marquer occupé" : "Marquer dispo"}
                </Btn>
                <Btn size="sm" variant="ghost" aria-label={`Modifier ${l.nom}`} onClick={() => onEdit(l)}>
                  <Pencil />
                </Btn>
                <Btn size="sm" variant="danger" aria-label={`Supprimer ${l.nom}`} onClick={() => setToDelete(l)}>
                  <Trash2 />
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Panel
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Supprimer le livreur ?"
        footer={
          <>
            <Btn block onClick={() => setToDelete(null)}>
              Annuler
            </Btn>
            <Btn
              block
              className="bg-[#B91C1C] text-white hover:bg-[#991B1B]"
              loading={remove.isPending}
              onClick={() => toDelete && remove.mutate({ id: toDelete.id })}
            >
              Supprimer
            </Btn>
          </>
        }
      >
        <p className="text-[0.95rem] text-[#57534E]">{toDelete?.nom} ne pourra plus recevoir de colis.</p>
      </Panel>
    </>
  );
}
