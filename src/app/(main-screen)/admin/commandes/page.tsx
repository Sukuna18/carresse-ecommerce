"use client";

import { SHIPPING_LABELS } from "@/lib/shipping";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Archive,
  ArchiveRestore,
  Ban,
  Bike,
  Check,
  CircleDollarSign,
  PackageX,
  Plus,
  Printer,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useFetch, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { formatAmount, orderCurrency, toXof } from "@/lib/currency";
import { AdminPage, Badge, Btn, BtnLink, Checkbox, Empty, FilterChips, Loading, Panel, SearchField, money } from "@/common/components/admin/kit";
import { isOrderAlert, ORDER_ALERT_ICONS, ORDER_ALERT_LABELS } from "@/lib/delivery-alerts";
import {
  findDuplicates,
  getSimpleStatus,
  isDeliveredUnpaid,
  deliveredUnpaidLabel,
  isStaleUnpaid,
  needsProofCheck,
  SIMPLE_STATUS_LABELS,
  SIMPLE_STATUS_TONES,
  unitsOf,
  type Order,
  type SimpleStatus,
} from "./order-shared";
import { printOrderLabels } from "./print-labels";
import { LABEL_NOT_READY, startLabelPrint, useLabelPdf } from "@/common/components/admin/label-print";
import { ExportOrdersButton } from "./export-button";
import { orderLabel } from "@/lib/order-label";

type Tab = "all" | "toCheck" | SimpleStatus | "archived";
type BulkAction = "paid" | "unpaid" | "shipped" | "delivered" | "undelivered" | "archive" | "unarchive" | "cancel";

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "toCheck", label: "🧾 À vérifier" },
  { value: "unpaid", label: "🟡 Non payées" },
  { value: "paid", label: "📦 À livrer" },
  { value: "delivered", label: "✅ Livrées" },
  { value: "cancelled", label: "❌ Annulées" },
  { value: "archived", label: "🗄️ Archivées" },
];

const RESULT_LABELS: Record<BulkAction, string> = {
  paid: "marquée(s) payée(s)",
  unpaid: "remise(s) en non payée(s)",
  shipped: "passée(s) en livraison",
  delivered: "marquée(s) livrée(s)",
  undelivered: "remise(s) en non livrée(s)",
  archive: "archivée(s)",
  unarchive: "désarchivée(s)",
  cancel: "annulée(s)",
};

function inTab(order: Order, tab: Tab) {
  if (tab === "archived") return Boolean(order.archivedAt);
  if (order.archivedAt) return false;
  if (tab === "toCheck") return needsProofCheck(order);
  const status = getSimpleStatus(order);
  // « À livrer » : payées, et paiement à la livraison (à livrer avant d'être payées).
  return tab === "all" || status === tab || (tab === "paid" && status === "cod");
}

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
  // « Payée » en masse : on confirme d'abord que l'argent est bien arrivé (Wave / Stripe).
  const [confirmPaid, setConfirmPaid] = useState(false);

  // Même clé + URL que le badge du menu (rechargé toutes les 30 s) : cache partagé.
  const { data, isLoading } = useFetch<Order>("admin-orders", "/orders");
  const orders = useMemo(() => data?.results ?? [], [data]);

  // La liste contient les récentes et celles à traiter ; la recherche et les archives
  // interrogent le serveur, sur toutes les commandes.
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const searching = query.length >= 2;
  const { data: found, isFetching: searchLoading } = useFetch<Order>("admin-orders", `/orders?q=${encodeURIComponent(query)}`, searching);
  const [archiveLimit, setArchiveLimit] = useState(100);
  const { data: archive, isFetching: archiveLoading } = useFetch<Order>(
    "admin-orders",
    `/orders?archived=1&limit=${tab === "archived" ? archiveLimit : 1}`,
  );
  const archiveTotal = archive?.total_elements ?? 0;
  const source = useMemo(
    () => (searching ? (found?.results ?? []) : tab === "archived" ? (archive?.results ?? []) : orders),
    [searching, found, tab, archive, orders],
  );

  // « Doublon ? » : deux commandes non payées du même numéro à moins de 48 h.
  const duplicates = useMemo(() => findDuplicates(orders.filter((order) => !order.archivedAt)), [orders]);

  const counts = useMemo(() => {
    const result = Object.fromEntries(TABS.map((item) => [item.value, 0])) as Record<Tab, number>;
    for (const order of orders) for (const item of TABS) if (inTab(order, item.value)) result[item.value] += 1;
    result.archived = archiveTotal;
    return result;
  }, [orders, archiveTotal]);

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase().replace(/^#/, "");
    return source.filter((order) => {
      // Une recherche dans « Toutes » trouve aussi les archivées.
      if (!(searching && tab === "all") && !inTab(order, tab)) return false;
      if (!text || searching) return true;
      return [orderLabel(order), order.reference, order.prenom, order.nom, order.email, order.telephone, order.ville].join(" ").toLowerCase().includes(text);
    });
  }, [source, tab, search, searching]);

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

  // La sélection peut venir des archives ou d'une recherche, pas seulement de la liste.
  const selectedOrders = [...new Map([...orders, ...source].map((order) => [order.id, order])).values()].filter((order) =>
    selectedIds.has(order.id),
  );
  const allSelected = filtered.length > 0 && filtered.every((order) => selectedIds.has(order.id));
  // App installée sur iPhone : le PDF des étiquettes se prépare dès l'ouverture des actions,
  // pour que le partage iOS (« Imprimer ») s'ouvre directement depuis l'appui.
  const labelPdf = useLabelPdf(actionsOpen && selectedOrders.length > 0 ? selectedOrders.map((order) => order.id) : null);
  // Somme à encaisser ramenée en FCFA (commandes en DH ou en € au taux du jour de la commande).
  const toCollect = selectedOrders.reduce((sum, order) => sum + (order.paymentStatus === "paid" || order.status === "CANCELLED" ? 0 : toXof(order.total, order.xofRate)), 0);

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

  function closeActions() {
    setActionsOpen(false);
    setConfirmCancel(false);
    setConfirmPaid(false);
  }

  const { mutate: runBulk, isPending: running } = useMutationApi<
    { updated: number; failed?: number; unpaid?: number },
    { ids: number[]; action: BulkAction }
  >("/orders/bulk", "POST", {
    onSuccess: (result, variables) => {
      for (const key of ["admin-orders", "admin-dashboard", "admin-order", "logistics"]) queryClient.invalidateQueries({ queryKey: [key] });
      closeActions();
      const failed = result.failed ?? 0;
      const unpaid = result.unpaid ?? 0;
      const skipped = variables.ids.length - result.updated - failed - unpaid;
      toastMessage(`${result.updated} commande(s) ${RESULT_LABELS[variables.action]}${skipped > 0 ? ` · ${skipped} non concernée(s)` : ""}`, "success");
      if (unpaid > 0) toastMessage(`${unpaid} commande(s) non payée(s) ignorée(s) : marque-les d'abord comme payées.`, "error");
      if (failed > 0) toastMessage(`${failed} commande(s) n'ont pas pu être modifiées. Réessaie pour celles-ci.`, "error");
      if (variables.action === "archive" || variables.action === "unarchive" || variables.action === "cancel") setSelectedIds(new Set());
    },
  });

  const bulk = (action: BulkAction) => runBulk({ ids: selectedOrders.map((order) => order.id), action });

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

  const plural = selectedOrders.length > 1 ? "s" : "";
  const loading = isLoading || (searching && searchLoading && !found) || (tab === "archived" && !searching && archiveLoading && !archive?.results.length);

  return (
    <AdminPage
      title="Commandes"
      subtitle={`${counts.all} commande${counts.all > 1 ? "s" : ""}`}
      actions={
        <>
          <ExportOrdersButton />
          {/* Une commande pour un client qui passe par téléphone ou en boutique. */}
          <BtnLink href="/admin/commandes/nouvelle" variant="primary" size="sm">
            <Plus />
            <span className="hidden sm:inline">Nouvelle</span>
          </BtnLink>
        </>
      }
    >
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
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un nom, un numéro, une référence, une ville…" />

        {loading ? (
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
                    const status = getSimpleStatus(order);
                    const units = unitsOf(order);
                    const selected = selectedIds.has(order.id);
                    const alert = isOrderAlert(order.alertType) ? order.alertType : null;
                    return (
                      <li
                        key={order.id}
                        className={cn(
                          "flex items-start gap-1 border-t border-[#F1ECE8] pl-4 transition-colors first:border-t-0",
                          selected ? "bg-[#FDF4F2]" : "hover:bg-[#FBF9F8]",
                        )}
                      >
                        <span className="pt-3.5">
                          <Checkbox checked={selected} onChange={() => toggle(order.id)} label={`Sélectionner la commande ${orderLabel(order)}`} />
                        </span>
                        <Link href={`/admin/commandes/${order.id}`} className="flex min-w-0 flex-1 flex-col gap-1 py-3 pr-4">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="truncate font-[family-name:var(--font-display)] text-[1.02rem] font-semibold text-[#1C1917]">
                              {orderLabel(order)}
                            </span>
                            <span className="shrink-0 text-[1.02rem] font-extrabold text-[#1C1917]">{formatAmount(order.total, orderCurrency(order))}</span>
                          </span>
                          <span className="truncate text-[0.82rem] text-[#57534E]">
                            {[`${order.prenom} ${order.nom}`.trim(), `${units} article${units > 1 ? "s" : ""}`, format(new Date(order.createdAt), "HH:mm"), order.ville]
                              .filter(Boolean)
                              .join("  |  ")}
                          </span>
                          <span className="flex flex-wrap gap-1.5">
                            <Badge tone={SIMPLE_STATUS_TONES[status]}>{SIMPLE_STATUS_LABELS[status]}</Badge>
                            {isDeliveredUnpaid(order) ? <Badge tone="amber">{deliveredUnpaidLabel(order)}</Badge> : null}
                            {needsProofCheck(order) ? <Badge tone="blue">🧾 Preuve à vérifier</Badge> : null}
                            {isStaleUnpaid(order) ? <Badge tone="gray">⏳ Sans paiement +24 h</Badge> : null}
                            {duplicates.has(order.id) ? <Badge tone="amber">⚠️ Doublon ?</Badge> : null}
                            {order.status === "SHIPPED" ? <Badge tone="blue">🚚 En livraison</Badge> : null}
                            {alert ? (
                              <Badge tone="amber">
                                {ORDER_ALERT_ICONS[alert]} {ORDER_ALERT_LABELS[alert]}
                              </Badge>
                            ) : null}
                            {SHIPPING_LABELS[order.livraison] ? <Badge tone="gray">{SHIPPING_LABELS[order.livraison]}</Badge> : null}
                            {order.deliveryPaid ? <Badge tone="green">Livraison payée</Badge> : null}
                            {order.lot ? (
                              <Badge tone={order.lot.status === "arrived" ? "green" : order.lot.status === "in_transit" ? "blue" : "amber"}>
                                {order.lot.name} · {order.lot.status === "arrived" ? "à Dakar" : order.lot.status === "in_transit" ? "en transit" : "fournisseur"}
                              </Badge>
                            ) : null}
                            {order.source === "admin" ? <Badge tone="gray">Saisie admin</Badge> : null}
                            {order.archivedAt ? <Badge tone="gray">Archivée</Badge> : null}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {/* Archives : les 100 suivantes, plus anciennes. */}
            {tab === "archived" && !searching && archive && archive.results.length < archiveTotal ? (
              <Btn block loading={archiveLoading} onClick={() => setArchiveLimit((limit) => limit + 100)}>
                Voir plus ({archiveTotal - archive.results.length} plus anciennes)
              </Btn>
            ) : null}
            {searching && (found?.results.length ?? 0) >= 200 ? (
              <p className="px-1 text-center text-[0.8rem] text-[#78716C]">Les 200 plus récentes : précise la recherche pour en voir d&apos;autres.</p>
            ) : null}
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
            <span className="min-w-0 flex-1 truncate text-[0.88rem] text-white/70">sélectionnée{plural}</span>
            <Btn size="sm" className="min-h-11 bg-white px-5 text-[#1C1917] hover:bg-white/90" onClick={() => setActionsOpen(true)}>
              Actions
            </Btn>
          </div>
        </div>
      ) : null}

      <Panel
        open={actionsOpen}
        onClose={closeActions}
        title={
          confirmPaid
            ? "💰 Paiements reçus ?"
            : confirmCancel
              ? `Annuler ${selectedOrders.length} commande${plural} ?`
              : `Actions · ${selectedOrders.length} commande${plural}`
        }
        footer={
          confirmPaid ? (
            <>
              <Btn block onClick={() => setConfirmPaid(false)}>
                ✖ Retour
              </Btn>
              <Btn block variant="green" loading={running} onClick={() => bulk("paid")}>
                ✓ Oui, reçus
              </Btn>
            </>
          ) : confirmCancel ? (
            <>
              <Btn block onClick={() => setConfirmCancel(false)}>
                Retour
              </Btn>
              <Btn block variant="primary" loading={running} onClick={() => bulk("cancel")}>
                Oui, annuler
              </Btn>
            </>
          ) : undefined
        }
      >
        {confirmPaid ? (
          <div className="flex flex-col gap-2 text-[0.95rem] text-[#1C1917]">
            <p>
              As-tu bien reçu (Wave Business, Orange Money, Stripe ou PayPal) les paiements de ces {selectedOrders.length} commande{plural} ?
            </p>
            <p className="rounded-xl bg-[#F0FDF4] px-4 py-3 text-center text-[1.4rem] font-extrabold text-[#047857]">{money(toCollect)} au total</p>
            <p className="text-[0.82rem] text-[#78716C]">La facture part par e-mail à chaque client (dès que l&apos;envoi d&apos;e-mails est configuré).</p>
          </div>
        ) : confirmCancel ? (
          <p className="text-[0.95rem] text-[#57534E]">
            Les commandes sélectionnées passeront en « Annulée » (les codes promo utilisés sont libérés). Les commandes déjà annulées ne
            changent pas. Tu pourras rétablir une commande depuis sa fiche.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {actionRow(Printer, "Imprimer les étiquettes", () => {
              startLabelPrint(
                labelPdf,
                () => {
                  setActionsOpen(false);
                  if (!printOrderLabels(selectedOrders)) toastMessage("Autorise les fenêtres pop-up pour imprimer", "error");
                },
                () => toastMessage(LABEL_NOT_READY, "error"),
              );
            })}
            <p className="mt-3 px-3 text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">Marquer comme</p>
            {actionRow(Check, "Payée", () => setConfirmPaid(true))}
            {actionRow(CircleDollarSign, "Non payée", () => bulk("unpaid"))}
            {actionRow(Bike, "En livraison", () => bulk("shipped"))}
            {actionRow(Truck, "Livrée", () => bulk("delivered"))}
            {actionRow(PackageX, "Non livrée", () => bulk("undelivered"))}
            <div className="my-2 h-px bg-[#ECE7E3]" />
            {actionRow(Archive, "Archiver", () => bulk("archive"))}
            {actionRow(ArchiveRestore, "Désarchiver", () => bulk("unarchive"))}
            <div className="my-2 h-px bg-[#ECE7E3]" />
            {actionRow(Ban, "Annuler les commandes", () => setConfirmCancel(true), true)}
          </div>
        )}
      </Panel>
    </AdminPage>
  );
}
