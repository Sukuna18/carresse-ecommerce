"use client";

import { SHIPPING_LABELS } from "@/lib/shipping";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday } from "date-fns";
import { fr } from "date-fns/locale";
import { Ban, Check, PackageCheck, Printer, RotateCcw, Truck, X, type LucideIcon } from "lucide-react";
import { useFetch, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { AdminPage, Badge, Btn, Checkbox, Empty, FilterChips, Loading, Panel, SearchField, money } from "@/common/components/admin/kit";
import { STATUS_LABELS, STATUS_PLURALS, STATUS_TONES, STATUSES, paymentBadge, unitsOf, type Order, type OrderStatus } from "./order-shared";
import { printOrderLabels } from "./print-labels";

type Tab = "all" | OrderStatus;

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "Toutes" },
  ...STATUSES.map((status) => ({ value: status, label: STATUS_PLURALS[status] })),
];

function dayLabel(date: Date) {
  if (isToday(date)) return "Aujourd'hui";
  if (isYesterday(date)) return "Hier";
  return format(date, date.getFullYear() === new Date().getFullYear() ? "EEEE d MMMM" : "d MMMM yyyy", { locale: fr });
}

export default function AdminCommandes() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [actionsOpen, setActionsOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Même clé + URL que le badge de la barre latérale : cache partagé.
  const { data, isLoading } = useFetch<Order>("admin-orders", "/orders");
  const orders = useMemo(() => data?.results ?? [], [data]);

  const counts = useMemo(() => {
    const result = { all: orders.length } as Record<Tab, number>;
    for (const status of STATUSES) result[status] = orders.filter((order) => order.status === status).length;
    return result;
  }, [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase().replace(/^#/, "");
    return orders.filter((order) => {
      if (tab !== "all" && order.status !== tab) return false;
      if (!query) return true;
      return [order.reference, order.prenom, order.nom, order.email, order.telephone, order.ville, order.paymentRef ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [orders, tab, search]);

  // Commandes groupées par jour (l'API trie déjà par date décroissante).
  const days = useMemo(() => {
    const groups: { label: string; orders: Order[] }[] = [];
    for (const order of filtered) {
      const label = dayLabel(new Date(order.createdAt));
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.orders.push(order);
      else groups.push({ label, orders: [order] });
    }
    return groups;
  }, [filtered]);

  const selectedOrders = orders.filter((order) => selectedIds.has(order.id));
  const allSelected = filtered.length > 0 && filtered.every((order) => selectedIds.has(order.id));

  function toggle(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const order of filtered) {
        if (allSelected) next.delete(order.id);
        else next.add(order.id);
      }
      return next;
    });
  }

  const { mutate: runBulk, isPending: running } = useMutationApi<{ updated: number }, { ids: number[]; status: OrderStatus }>(
    "/orders/bulk",
    "POST",
    {
      onSuccess: (result, variables) => {
        queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["admin-order"] });
        queryClient.invalidateQueries({ queryKey: ["logistics"] });
        setActionsOpen(false);
        setConfirmCancel(false);
        const skipped = variables.ids.length - result.updated;
        toastMessage(
          `${result.updated} commande(s) → ${STATUS_LABELS[variables.status]}${skipped > 0 ? ` · ${skipped} déjà dans cet état` : ""}`,
          "success",
        );
        setSelectedIds(new Set());
      },
    },
  );

  const bulk = (status: OrderStatus) => runBulk({ ids: selectedOrders.map((order) => order.id), status });

  const actionRow = (icon: LucideIcon, label: string, onClick: () => void, danger?: boolean) => {
    const Icon = icon;
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={running}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.95rem] font-semibold transition-colors disabled:opacity-50",
          danger ? "text-[#B91C1C] hover:bg-[#FEF2F2]" : "text-[#1C1917] hover:bg-[#F6F4F2]",
        )}
      >
        <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} />
        {label}
      </button>
    );
  };

  return (
    <AdminPage title="Commandes" subtitle={`${counts.all} commande${counts.all > 1 ? "s" : ""}`}>
      <div className="flex flex-col gap-3">
        <FilterChips
          label="Filtrer les commandes"
          value={tab}
          onChange={(value) => {
            setTab(value);
            setSelectedIds(new Set());
          }}
          options={TABS.map((item) => ({ ...item, count: counts[item.value] }))}
        />
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher une référence, un nom, un téléphone, une ville…" />

        {isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty
            title={search || tab !== "all" ? "Aucune commande ici" : "Aucune commande pour le moment"}
            description={search || tab !== "all" ? "Essaie un autre onglet ou une autre recherche." : "Les nouvelles commandes apparaîtront ici."}
          />
        ) : (
          <>
            <label className="flex cursor-pointer items-center gap-1 px-1 text-[0.84rem] font-semibold text-[#57534E]">
              <Checkbox checked={allSelected} onChange={toggleAll} label="Tout sélectionner" />
              Tout sélectionner
            </label>

            {days.map((day) => (
              <section key={day.label}>
                <h2 className="mb-1.5 px-1 text-[0.82rem] font-bold capitalize text-[#78716C]">{day.label}</h2>
                <ul className="overflow-hidden rounded-[18px] border border-[#ECE7E3] bg-white">
                  {day.orders.map((order) => {
                    const units = unitsOf(order);
                    const selected = selectedIds.has(order.id);
                    return (
                      <li
                        key={order.id}
                        className={cn(
                          "flex items-start gap-1 border-t border-[#F1ECE8] pl-4 transition-colors first:border-t-0",
                          selected ? "bg-[#FDF4F2]" : "hover:bg-[#FBF9F8]",
                        )}
                      >
                        <span className="pt-3.5">
                          <Checkbox checked={selected} onChange={() => toggle(order.id)} label={`Sélectionner la commande ${order.reference}`} />
                        </span>
                        <Link href={`/admin/commandes/${order.id}`} className="flex min-w-0 flex-1 flex-col gap-1 py-3 pr-4">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="truncate font-[family-name:var(--font-display)] text-[1.02rem] font-semibold text-[#1C1917]">
                              {order.reference}
                            </span>
                            <span className="shrink-0 text-[0.92rem] font-bold text-[#1C1917]">{money(order.total)}</span>
                          </span>
                          <span className="truncate text-[0.82rem] text-[#57534E]">
                            {[
                              `${order.prenom} ${order.nom}`.trim(),
                              `${units} article${units > 1 ? "s" : ""}`,
                              format(new Date(order.createdAt), "HH:mm"),
                              order.ville,
                            ]
                              .filter(Boolean)
                              .join("  |  ")}
                          </span>
                          <span className="flex flex-wrap gap-1.5">
                            <Badge tone={STATUS_TONES[order.status]}>{STATUS_LABELS[order.status]}</Badge>
                            {SHIPPING_LABELS[order.livraison] ? <Badge tone="gray">{SHIPPING_LABELS[order.livraison]}</Badge> : null}
                            {order.deliveryPaid ? <Badge tone="green">Livraison payée</Badge> : null}
                            {order.lot ? (
                              <Badge tone={order.lot.status === "arrived" ? "green" : order.lot.status === "in_transit" ? "blue" : "amber"}>
                                {order.lot.name} · {order.lot.status === "arrived" ? "à Dakar" : order.lot.status === "in_transit" ? "en transit" : "fournisseur"}
                              </Badge>
                            ) : null}
                            {(() => {
                              const pay = paymentBadge(order);
                              return pay ? <Badge tone={pay.tone}>{pay.label}</Badge> : null;
                            })()}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      {selectedOrders.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] md:left-[248px]">
          <div className="pointer-events-auto flex w-full max-w-[560px] items-center gap-2 rounded-2xl bg-[#1C1917] p-2 text-white shadow-[0_16px_40px_rgba(28,25,23,0.3)] animate-in fade-in slide-in-from-bottom-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Tout désélectionner"
              className="flex h-11 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-[0.9rem] font-bold text-white hover:bg-white/20"
            >
              <X className="h-[18px] w-[18px]" />
              {selectedOrders.length}
            </button>
            <span className="min-w-0 flex-1 truncate text-[0.88rem] text-white/70">
              sélectionnée{selectedOrders.length > 1 ? "s" : ""}
            </span>
            <Btn size="sm" className="min-h-11 bg-white px-5 text-[#1C1917] hover:bg-white/90" onClick={() => setActionsOpen(true)}>
              Actions
            </Btn>
          </div>
        </div>
      ) : null}

      <Panel
        open={actionsOpen}
        onClose={() => {
          setActionsOpen(false);
          setConfirmCancel(false);
        }}
        title={
          confirmCancel
            ? `Annuler ${selectedOrders.length} commande${selectedOrders.length > 1 ? "s" : ""} ?`
            : `Actions · ${selectedOrders.length} commande${selectedOrders.length > 1 ? "s" : ""}`
        }
        footer={
          confirmCancel ? (
            <>
              <Btn block onClick={() => setConfirmCancel(false)}>
                Retour
              </Btn>
              <Btn block variant="primary" loading={running} onClick={() => bulk("CANCELLED")}>
                Oui, annuler
              </Btn>
            </>
          ) : undefined
        }
      >
        {confirmCancel ? (
          <p className="text-[0.95rem] text-[#57534E]">
            Les commandes sélectionnées passeront en « Annulée ». Les commandes déjà annulées ne changent pas. Tu pourras
            rétablir une commande depuis sa fiche.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {actionRow(Printer, "Imprimer les étiquettes", () => {
              setActionsOpen(false);
              if (!printOrderLabels(selectedOrders)) toastMessage("Autorise les fenêtres pop-up pour imprimer", "error");
            })}
            <p className="mt-3 px-3 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Marquer comme</p>
            {actionRow(Check, "Confirmée", () => bulk("CONFIRMED"))}
            {actionRow(Truck, "Expédiée", () => bulk("SHIPPED"))}
            {actionRow(PackageCheck, "Livrée", () => bulk("DELIVERED"))}
            {actionRow(RotateCcw, "En attente", () => bulk("PENDING"))}
            <div className="my-2 h-px bg-[#ECE7E3]" />
            {actionRow(Ban, "Annuler les commandes", () => setConfirmCancel(true), true)}
          </div>
        )}
      </Panel>
    </AdminPage>
  );
}
