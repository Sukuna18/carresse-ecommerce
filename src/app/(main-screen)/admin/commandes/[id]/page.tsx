"use client";
import { BRAND } from "@/config/brand";

import { SHIPPING_LABELS, formatWeight } from "@/lib/shipping";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowRight,
  Ban,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Phone,
  Plane,
  Ship,
  Printer,
  RotateCcw,
  Send,
  Trash2,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { useFetchOne, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import { SHIPMENT_STATUS } from "@/common/constants";
import {
  AdminPage,
  Badge,
  Btn,
  BtnLink,
  Empty,
  Field,
  Loading,
  MobileActionBar,
  Panel,
  Section,
  TextArea,
  TextInput,
  Thumb,
  TwoColumns,
  money,
} from "@/common/components/admin/kit";
import {
  NEXT_STATUS,
  NEXT_STATUS_ACTIONS,
  PAYMENT_LABELS,
  STATUS_LABELS,
  paymentBadge,
  STATUS_TONES,
  buildReceipt,
  fullAddress,
  unitsOf,
  whatsappNumber,
  type Order,
  type OrderEvent,
  type OrderStatus,
} from "../order-shared";
import { printOrderLabels } from "../print-labels";
import { LOT_STATUS_LABELS, type LotStatus } from "@/lib/import-lots";

type CustomerDraft = Pick<Order, "prenom" | "nom" | "telephone" | "email" | "adresse" | "quartier" | "ville" | "notes">;
type PatchBody = { status?: OrderStatus; customer?: CustomerDraft; paymentStatus?: "pending" | "paid"; delivery?: { paid: boolean; amount?: number | null } };

function eventDay(date: Date) {
  if (isToday(date)) return "Aujourd'hui";
  if (isYesterday(date)) return "Hier";
  return format(date, "EEEE d MMMM yyyy", { locale: fr });
}

function draftOf(order: Order): CustomerDraft {
  return {
    prenom: order.prenom,
    nom: order.nom,
    telephone: order.telephone,
    email: order.email,
    adresse: order.adresse,
    quartier: order.quartier,
    ville: order.ville,
    notes: order.notes,
  };
}

export default function AdminCommandeDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "delete" | null>(null);
  // « Marquer la livraison payée » : fenêtre avec le montant convenu sur WhatsApp.
  const [deliveryPanel, setDeliveryPanel] = useState(false);
  const [deliveryAmount, setDeliveryAmount] = useState("");
  const [editing, setEditing] = useState<CustomerDraft | null>(null);
  const [comment, setComment] = useState("");
  const { data: order, isLoading } = useFetchOne<Order>("admin-order", `/orders/${id}`);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-order"] });
    queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["logistics"] });
  };

  const { mutate: patchOrder, isPending: saving } = useMutationApi<unknown, PatchBody>(
    (data) => ({ url: `/orders/${id}`, data }),
    "PATCH",
    {
      onSuccess: (_result, variables) => {
        refresh();
        setConfirm(null);
        setMenuOpen(false);
        if (variables.customer) {
          setEditing(null);
          toastMessage("Informations client enregistrées", "success");
        } else if (variables.delivery) {
          setDeliveryPanel(false);
          toastMessage(variables.delivery.paid ? "Livraison marquée payée" : "Livraison repassée en « non payée »", "success");
        } else if (variables.paymentStatus) {
          toastMessage(variables.paymentStatus === "paid" ? "Paiement marqué comme reçu" : "Paiement repassé en attente", "success");
        } else if (variables.status) {
          toastMessage(`Commande ${STATUS_LABELS[variables.status].toLowerCase()}`, "success");
        }
      },
    },
  );

  const { mutate: deleteOrder, isPending: deleting } = useMutationApi<unknown, Record<string, never>>(
    () => `/orders/${id}`,
    "DELETE",
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
        toastMessage("Commande supprimée", "success");
        router.push("/admin/commandes");
      },
    },
  );

  const { data: emailConfig } = useFetchOne<{ configured: boolean }>("email-config", `/orders/${id}/invoice-email`);
  const emailReady = Boolean(emailConfig?.configured);
  const { mutate: sendInvoice, isPending: sendingInvoice } = useMutationApi<unknown, Record<string, never>>(
    () => `/orders/${id}/invoice-email`,
    "POST",
    {
      onSuccess: () => {
        refresh();
        setMenuOpen(false);
        toastMessage("Facture envoyée par e-mail", "success");
      },
      onError: (error) => {
        const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
        toastMessage(message ?? "Envoi impossible", "error");
      },
    },
  );

  const { mutate: addComment, isPending: posting } = useMutationApi<unknown, { message: string; kind?: "comment" | "receipt" }>(
    (data) => ({ url: `/orders/${id}/events`, data }),
    "POST",
    {
      onSuccess: () => {
        refresh();
        setComment("");
      },
    },
  );

  if (isLoading) {
    return (
      <AdminPage title="Commande" back="/admin/commandes">
        <Loading />
      </AdminPage>
    );
  }

  if (!order) {
    return (
      <AdminPage title="Commande" back="/admin/commandes">
        <Empty title="Commande introuvable" description="Elle a peut-être été supprimée." />
      </AdminPage>
    );
  }

  const cancelled = order.status === "CANCELLED";
  const next = NEXT_STATUS[order.status];
  const units = unitsOf(order);
  const wa = whatsappNumber(order.telephone);
  const discount = Number(order.discount ?? 0);
  const paymentFee = Number(order.paymentFee ?? 0);
  const shippingFee = Math.max(0, Number(order.total) - paymentFee - Number(order.subtotal) + discount);
  const shipmentStatus = order.shipment ? SHIPMENT_STATUS.find((s) => s.value === order.shipment!.status)?.label ?? order.shipment.status : null;

  const setStatus = (status: OrderStatus) => patchOrder({ status });
  const deliveryMessage = [
    `Bonjour ${order.prenom} 👋`,
    `Pour votre commande ${order.reference} (livraison ${(SHIPPING_LABELS[order.livraison] ?? order.livraison).toLowerCase()}), voici les frais de livraison : … FCFA.`,
    "Vous pouvez les régler par Wave ou Orange Money. Merci !",
  ].join("\n\n");
  const paid = order.paymentStatus === "paid";
  const invoiceUrl = order.invoicePath && typeof window !== "undefined" ? `${window.location.origin}${order.invoicePath}` : null;
  const trackUrl = order.trackPath && typeof window !== "undefined" ? `${window.location.origin}${order.trackPath}` : null;

  function openInvoice() {
    setMenuOpen(false);
    window.open(`/api/orders/${order!.id}/invoice`, "_blank", "noopener,noreferrer");
  }

  /** Reçu + lien de la facture sur WhatsApp (message pré-rempli). */
  function whatsappInvoice() {
    setMenuOpen(false);
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(buildReceipt(order!, money, invoiceUrl, trackUrl))}`, "_blank", "noopener,noreferrer");
    addComment({ message: "Facture envoyée au client par WhatsApp", kind: "receipt" });
  }

  /** Facture PDF en pièce jointe via Resend ; sinon un e-mail pré-rempli avec le lien. */
  function emailInvoice() {
    if (emailReady) {
      sendInvoice({});
      return;
    }
    setMenuOpen(false);
    const subject = `Votre facture ${order!.reference}`;
    window.location.href = `mailto:${encodeURIComponent(order!.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildReceipt(order!, money, invoiceUrl, trackUrl))}`;
    addComment({ message: "Facture envoyée au client par e-mail", kind: "receipt" });
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(`${order!.prenom} ${order!.nom}\n${order!.telephone}\n${fullAddress(order!)}`);
      toastMessage("Adresse copiée", "success");
    } catch {
      toastMessage("Impossible de copier", "error");
    }
  }

  function print() {
    setMenuOpen(false);
    if (!printOrderLabels([order!])) toastMessage("Autorise les fenêtres pop-up pour imprimer", "error");
  }

  function focusComment() {
    setMenuOpen(false);
    setTimeout(() => {
      const field = document.getElementById("order-comment");
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      field?.focus();
    }, 150);
  }

  const menuRow = (icon: LucideIcon, label: string, onClick: () => void, danger?: boolean) => {
    const Icon = icon;
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.95rem] font-semibold transition-colors",
          danger ? "text-[#B91C1C] hover:bg-[#FEF2F2]" : "text-[#1C1917] hover:bg-[#F6F4F2]",
        )}
      >
        <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} />
        {label}
      </button>
    );
  };

  // Historique groupé par jour (plus récent d'abord).
  const timeline: { day: string; events: OrderEvent[] }[] = [];
  for (const event of order.events ?? []) {
    const day = eventDay(new Date(event.createdAt));
    const last = timeline[timeline.length - 1];
    if (last && last.day === day) last.events.push(event);
    else timeline.push({ day, events: [event] });
  }

  const statusButtons = (block?: boolean) =>
    next ? (
      <Btn variant="primary" block={block} loading={saving} onClick={() => setStatus(next)}>
        {block ? STATUS_LABELS[next] : NEXT_STATUS_ACTIONS[order.status]}
        <ArrowRight />
      </Btn>
    ) : null;

  return (
    <AdminPage
      title={order.reference}
      subtitle={`${format(new Date(order.createdAt), "d MMM yyyy 'à' HH:mm", { locale: fr })} · Boutique en ligne`}
      back="/admin/commandes"
      actions={
        <>
          <button
            type="button"
            onClick={print}
            aria-label="Imprimer l'étiquette"
            className="grid h-11 w-11 place-items-center rounded-xl border border-[#E2DBD6] bg-white text-[#1C1917] hover:bg-[#FAF7F5]"
          >
            <Printer className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Plus d'actions"
            className="grid h-11 w-11 place-items-center rounded-xl border border-[#E2DBD6] bg-white text-[#1C1917] hover:bg-[#FAF7F5]"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONES[order.status]}>{STATUS_LABELS[order.status]}</Badge>
        {SHIPPING_LABELS[order.livraison] ? <Badge tone="gray">{SHIPPING_LABELS[order.livraison]}</Badge> : null}
        {shipmentStatus ? <Badge tone="blue">Expédition : {shipmentStatus}</Badge> : null}
      </div>

      {!cancelled && next ? <div className="mb-4 hidden flex-wrap gap-2 md:flex">{statusButtons()}</div> : null}

      <TwoColumns
        main={
          <>
            <Section
              title="Client"
              action={
                <button
                  type="button"
                  onClick={() => setEditing(draftOf(order))}
                  aria-label="Modifier les informations client"
                  className="-my-2 grid h-10 w-10 place-items-center rounded-xl text-[#78716C] hover:bg-[#F6F4F2] hover:text-[#1C1917]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              }
            >
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-[1.02rem] font-bold">
                  {order.prenom} {order.nom}
                </p>
                {order.customerOrdersCount ? (
                  <Link
                    href={`/admin/clients?q=${encodeURIComponent(order.email)}`}
                    className="flex shrink-0 items-center gap-0.5 text-[0.86rem] font-semibold text-[#57534E]"
                  >
                    {order.customerOrdersCount} commande{order.customerOrdersCount > 1 ? "s" : ""}
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                ) : null}
              </div>
              <div className="mt-2 flex items-start gap-2">
                <p className="min-w-0 flex-1 whitespace-pre-line text-[0.92rem] leading-relaxed text-[#44403C]">
                  {[order.adresse, order.quartier, order.zone, `${order.ville}${order.country ? `, ${order.country}` : ""}`].filter(Boolean).join("\n")}
                </p>
                <button
                  type="button"
                  onClick={copyAddress}
                  aria-label="Copier l'adresse"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#78716C] hover:bg-[#F6F4F2] hover:text-[#1C1917]"
                >
                  <Copy className="h-[18px] w-[18px]" />
                </button>
              </div>
              {order.email ? <p className="mt-1 truncate text-[0.84rem] text-[#78716C]">{order.email}</p> : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a
                  href={`tel:${order.telephone}`}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#F3EFEC] text-[0.9rem] font-bold text-[#1C1917]"
                >
                  <Phone className="h-[18px] w-[18px]" />
                  Appeler
                </a>
                <a
                  href={`https://wa.me/${wa}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#E7F8EE] text-[0.9rem] font-bold text-[#047857]"
                >
                  <MessageCircle className="h-[18px] w-[18px]" />
                  WhatsApp
                </a>
              </div>
              {order.notes ? (
                <p className="mt-3 rounded-xl bg-[#FEF6E7] px-3 py-2.5 text-[0.86rem] text-[#78350F]">
                  <span className="font-bold">Note du client :</span> {order.notes}
                </p>
              ) : null}
            </Section>

            <Section title={`Articles · ${units}`}>
              <ul className="divide-y divide-[#F1ECE8]">
                {order.items.map((item) => {
                  const options = Object.values(item.selectedOptions ?? {}).filter(Boolean).join(" · ");
                  return (
                    <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <Thumb src={item.productImage} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.94rem] font-bold">{item.productName}</p>
                        {options ? <p className="truncate text-[0.82rem] text-[#78716C]">{options}</p> : null}
                        <p className="text-[0.82rem] text-[#78716C]">{money(item.price)}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[0.92rem] font-bold">× {item.quantity}</p>
                        <p className="text-[0.8rem] text-[#78716C]">{money(Number(item.price) * item.quantity)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Section>

            {/* Livraison non encaissée par le site (mode « sur WhatsApp ») : à régler avec le client. */}
            {Number(order.shipping) > 0 ? null : (
            <Section title="Livraison (WhatsApp)">
              <div className="flex flex-col gap-3 text-[0.9rem]">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{SHIPPING_LABELS[order.livraison] ?? order.livraison}</span>
                  {Number(order.shippingWeight) > 0 ? <span className="text-[#78716C]">· colis ≈ {formatWeight(order.shippingWeight)}</span> : null}
                  {order.deliveryPaid ? <Badge tone="green">Livraison payée</Badge> : <Badge tone="amber">Livraison non payée</Badge>}
                </p>
                {order.deliveryPaid ? (
                  <p className="text-[#57534E]">
                    {order.deliveryAmount ? `${money(order.deliveryAmount)} · ` : ""}
                    payée{order.deliveryPaidAt ? ` le ${format(new Date(order.deliveryPaidAt), "d MMM à HH:mm", { locale: fr })}` : ""} ·{" "}
                    <button type="button" className="underline" onClick={() => patchOrder({ delivery: { paid: false } })}>
                      annuler
                    </button>
                  </p>
                ) : (
                  <p className="text-[#78716C]">Le prix de la livraison se fixe avec le client sur WhatsApp, puis se marque ici une fois payé.</p>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={`https://wa.me/${wa}?text=${encodeURIComponent(deliveryMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 text-[0.88rem] font-bold text-white"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Discuter la livraison
                  </a>
                  {!order.deliveryPaid && !cancelled ? (
                    <Btn variant="primary" onClick={() => setDeliveryPanel(true)}>
                      <Check />
                      Marquer la livraison payée
                    </Btn>
                  ) : null}
                </div>
              </div>
            </Section>
            )}

            {BRAND.modules.importLogistics ? (
            <Section
              title="Import"
              action={
                <Link href="/admin/logistique" className="text-[0.84rem] font-semibold text-[#57534E] hover:text-[#1C1917]">
                  Lots →
                </Link>
              }
            >
              {order.lot ? (
                <div className="flex flex-col gap-1 text-[0.9rem]">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {order.lot.mode === "fret" ? <Ship className="h-[18px] w-[18px] text-[#78716C]" /> : <Plane className="h-[18px] w-[18px] text-[#78716C]" />}
                    Lot {order.lot.name}
                    <Badge tone={order.lot.status === "arrived" ? "green" : order.lot.status === "in_transit" ? "blue" : "amber"}>
                      {LOT_STATUS_LABELS[order.lot.status as LotStatus] ?? order.lot.status}
                    </Badge>
                  </p>
                  <p className="text-[#78716C]">
                    {order.lot.status === "arrived" && order.lot.arrivedAt
                      ? `Arrivé le ${format(new Date(order.lot.arrivedAt), "d MMM yyyy", { locale: fr })}`
                      : order.lot.status === "in_transit"
                        ? `Parti${order.lot.departedAt ? ` le ${format(new Date(order.lot.departedAt), "d MMM", { locale: fr })}` : ""}${order.lot.eta ? ` · arrivée prévue le ${format(new Date(order.lot.eta), "d MMM yyyy", { locale: fr })}` : ""}`
                        : "En attente d'expédition"}
                  </p>
                </div>
              ) : cancelled ? (
                <p className="text-[0.9rem] text-[#78716C]">Commande annulée.</p>
              ) : (
                <p className="text-[0.9rem] text-[#78716C]">
                  Pas encore dans un lot. Une fois payée, ajoutez-la à un lot dans Logistique → Lots import.
                </p>
              )}
            </Section>
            ) : null}

            <Section
              title="Expédition"
              action={
                <Link href="/admin/logistique" className="text-[0.84rem] font-semibold text-[#57534E] hover:text-[#1C1917]">
                  Logistique →
                </Link>
              }
            >
              {order.shipment ? (
                <div className="flex flex-col gap-1 text-[0.9rem]">
                  <p className="flex items-center gap-2 font-bold">
                    <Truck className="h-[18px] w-[18px] text-[#78716C]" />
                    {shipmentStatus}
                  </p>
                  {order.shipment.trackingNumber ? (
                    <p className="font-mono text-[0.82rem] text-[#57534E]">{order.shipment.trackingNumber}</p>
                  ) : null}
                  <p className="text-[#57534E]">
                    {order.shipment.livreur
                      ? `Livreur : ${order.shipment.livreur.nom} · ${order.shipment.livreur.telephone}`
                      : "Aucun livreur assigné"}
                  </p>
                </div>
              ) : (
                <p className="text-[0.88rem] text-[#78716C]">
                  {order.status === "PENDING"
                    ? "Confirme la commande pour pouvoir préparer le colis."
                    : cancelled
                      ? "Commande annulée."
                      : "Pas encore préparée : elle apparaît dans Logistique › Préparation."}
                </p>
              )}
            </Section>
          </>
        }
        side={
          <>
            <Section title="Paiement">
              <dl className="flex flex-col gap-1 text-[0.9rem]">
                <div className="flex justify-between gap-3 py-1">
                  <dt className="text-[#57534E]">
                    Sous-total · {units} article{units > 1 ? "s" : ""}
                  </dt>
                  <dd>{money(order.subtotal)}</dd>
                </div>
                {discount > 0 ? (
                  <div className="flex justify-between gap-3 py-1">
                    <dt className="text-[#57534E]">Réduction</dt>
                    <dd className="text-[#047857]">−{money(discount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3 py-1">
                  <dt className="text-[#57534E]">Livraison {SHIPPING_LABELS[order.livraison] ?? order.livraison}</dt>
                  <dd className="text-right">
                    {shippingFee > 0 ? (
                      money(shippingFee)
                    ) : order.deliveryPaid ? (
                      <span className="text-[#047857]">{order.deliveryAmount ? `${money(order.deliveryAmount)} · ` : ""}payée</span>
                    ) : (
                      <span className="text-[#78716C]">sur WhatsApp</span>
                    )}
                  </dd>
                </div>
                {paymentFee > 0 ? (
                  <div className="flex justify-between gap-3 py-1">
                    <dt className="text-[#57534E]">Frais {PAYMENT_LABELS[order.paiement] ?? "de paiement"}</dt>
                    <dd>{money(paymentFee)}</dd>
                  </div>
                ) : null}
                <div className="mt-1 flex justify-between gap-3 border-t border-[#F1ECE8] pt-3 text-[1.05rem] font-extrabold">
                  <dt>Total</dt>
                  <dd>{money(order.total)}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.85rem] text-[#57534E]">
                <span className="font-semibold">{PAYMENT_LABELS[order.paiement] ?? order.paiement}</span>
                {order.paymentRef && order.paymentRef !== "WAVE-PENDING" ? <span>· réf. {order.paymentRef}</span> : null}
                {(() => {
                  const pay = paymentBadge(order);
                  return pay ? <Badge tone={pay.tone}>{pay.label}</Badge> : null;
                })()}
              </div>

              {order.paymentDeclaredAt && order.paymentProofUrl ? (
                <div className="mt-3 rounded-xl border border-[#ECE7E3] p-3">
                  <p className="text-[0.8rem] font-semibold text-[#1C1917]">
                    Reçu {PAYMENT_LABELS[order.paiement] ?? order.paiement} envoyé le {format(new Date(order.paymentDeclaredAt), "d MMM à HH:mm", { locale: fr })}
                  </p>
                  {order.paymentProofRef ? (
                    <p className="mt-0.5 text-[0.8rem] text-[#57534E]">Réf. {PAYMENT_LABELS[order.paiement] ?? ""} : {order.paymentProofRef}</p>
                  ) : null}
                  <a href={`/api/orders/${order.id}/proof`} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-lg bg-[#F6F4F2]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- image privée servie déchiffrée par l'API admin */}
                    <img src={`/api/orders/${order.id}/proof`} alt="Reçu de paiement" className="max-h-72 w-full object-contain" />
                  </a>
                  <p className="mt-2 text-[0.75rem] text-[#78716C]">
                    Vérifiez dans {order.paiement === "orange_money" ? "votre compte Orange Money" : "Wave Business"} que {money(order.total)} ont bien été reçus avant de valider.
                  </p>
                </div>
              ) : null}

              {!cancelled && order.paymentStatus !== "paid" ? (
                <Btn
                  className="mt-3"
                  variant={order.paymentDeclaredAt ? "primary" : "secondary"}
                  block
                  loading={saving}
                  onClick={() => patchOrder({ paymentStatus: "paid" })}
                >
                  <Check />
                  Marquer comme payée
                </Btn>
              ) : null}
              {paid ? (
                <div className="mt-3 flex flex-col gap-2 border-t border-[#F1ECE8] pt-3">
                  <Btn variant="primary" block onClick={openInvoice}>
                    <FileText />
                    Facture PDF
                  </Btn>
                  <div className="grid grid-cols-2 gap-2">
                    <Btn onClick={emailInvoice} disabled={!order.email} loading={sendingInvoice}>
                      <Mail />
                      E-mail
                    </Btn>
                    <Btn onClick={whatsappInvoice}>
                      <Send />
                      WhatsApp
                    </Btn>
                  </div>
                  <p className="text-[0.76rem] text-[#78716C]">
                    {emailReady
                      ? "E-mail : la facture PDF part en pièce jointe. WhatsApp : récapitulatif + lien de la facture."
                      : "E-mail : ouvre un message pré-rempli avec le lien de la facture (envoi automatique dès que Resend est configuré)."}
                  </p>
                </div>
              ) : !cancelled ? (
                <p className="mt-3 rounded-xl bg-[#F7F4F2] px-3 py-2.5 text-[0.8rem] text-[#78716C]">
                  La facture est disponible une fois la commande payée.
                </p>
              ) : null}
              {paid ? (
                <p className="mt-2 text-[0.78rem] text-[#78716C]">
                  Payée{order.paidAt ? ` le ${format(new Date(order.paidAt), "d MMM à HH:mm", { locale: fr })}` : ""} ·{" "}
                  <button type="button" className="underline" onClick={() => patchOrder({ paymentStatus: "pending" })}>
                    annuler
                  </button>
                </p>
              ) : null}
              {cancelled ? (
                <Btn className="mt-3" variant="primary" block loading={saving} onClick={() => setStatus("PENDING")}>
                  <RotateCcw />
                  Rétablir la commande
                </Btn>
              ) : null}
            </Section>

            <Section title="Historique">
              <div className="flex gap-2">
                <TextArea
                  id="order-comment"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Laisser un commentaire…"
                  className="min-h-[46px] py-2.5"
                  rows={1}
                />
                <Btn
                  variant="primary"
                  aria-label="Publier le commentaire"
                  disabled={!comment.trim()}
                  loading={posting}
                  onClick={() => addComment({ message: comment })}
                  className="h-[46px] w-[46px] shrink-0 px-0"
                >
                  {posting ? null : <Send />}
                </Btn>
              </div>
              <p className="mt-1.5 text-[0.74rem] text-[#A8A29E]">Visible seulement par l&apos;équipe.</p>

              {timeline.length === 0 ? (
                <p className="mt-3 text-[0.86rem] text-[#78716C]">Pas encore d&apos;historique.</p>
              ) : (
                <div className="mt-3 flex flex-col gap-3">
                  {timeline.map((group) => (
                    <div key={group.day}>
                      <p className="mb-1.5 text-[0.76rem] font-bold capitalize text-[#78716C]">{group.day}</p>
                      <ol className="relative ml-1.5 flex flex-col gap-3 border-l border-[#E7E1DC] pl-4">
                        {group.events.map((event) => (
                          <li key={event.id} className="relative">
                            <span
                              className={cn(
                                "absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white",
                                event.type === "comment" ? "bg-shop-accent" : event.type === "shipment" ? "bg-[#3B82F6]" : "bg-[#A8A29E]",
                              )}
                            />
                            <div className="flex items-start justify-between gap-3">
                              <p
                                className={cn(
                                  "min-w-0 whitespace-pre-line text-[0.88rem] leading-snug",
                                  event.type === "comment" ? "rounded-xl bg-[#F6F4F2] px-3 py-2 text-[#1C1917]" : "text-[#44403C]",
                                )}
                              >
                                {event.message}
                              </p>
                              <span className="shrink-0 text-[0.76rem] text-[#A8A29E]">{format(new Date(event.createdAt), "HH:mm")}</span>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </>
        }
      />

      {!cancelled && next ? <MobileActionBar>{statusButtons(true)}</MobileActionBar> : null}

      {/* Actions "⋯" */}
      <Panel
        open={menuOpen}
        onClose={() => {
          setMenuOpen(false);
          setConfirm(null);
        }}
        title={confirm === "cancel" ? "Annuler la commande ?" : confirm === "delete" ? "Supprimer la commande ?" : "Actions"}
        footer={
          confirm ? (
            <>
              <Btn block onClick={() => setConfirm(null)}>
                Retour
              </Btn>
              {confirm === "cancel" ? (
                <Btn block variant="primary" loading={saving} onClick={() => setStatus("CANCELLED")}>
                  Oui, annuler
                </Btn>
              ) : (
                <Btn block className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" loading={deleting} onClick={() => deleteOrder({})}>
                  Supprimer
                </Btn>
              )}
            </>
          ) : undefined
        }
      >
        {confirm === "cancel" ? (
          <p className="text-[0.95rem] text-[#57534E]">
            La commande {order.reference} de {order.prenom} {order.nom} passera en « Annulée ». Tu pourras la rétablir ensuite.
          </p>
        ) : confirm === "delete" ? (
          <p className="text-[0.95rem] text-[#57534E]">
            La commande {order.reference} sera supprimée définitivement, avec ses articles. Cette action est irréversible.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {menuRow(Pencil, "Modifier les infos client", () => {
              setMenuOpen(false);
              setEditing(draftOf(order));
            })}
            {menuRow(MessageSquarePlus, "Ajouter un commentaire", focusComment)}
            {menuRow(Printer, "Imprimer l'étiquette", print)}
            {paid ? menuRow(FileText, "Facture PDF", openInvoice) : null}
            {paid && order.email ? menuRow(Mail, "Envoyer la facture par e-mail", emailInvoice) : null}
            {paid ? menuRow(Send, "Envoyer la facture par WhatsApp", whatsappInvoice) : null}
            {!cancelled && !order.deliveryPaid
              ? menuRow(Truck, "Marquer la livraison payée", () => {
                  setMenuOpen(false);
                  setDeliveryPanel(true);
                })
              : null}
            {order.deliveryPaid ? menuRow(RotateCcw, "Livraison : repasser en non payée", () => patchOrder({ delivery: { paid: false } })) : null}
            {menuRow(ExternalLink, "Voir la page de suivi du client", () => {
              setMenuOpen(false);
              window.open(order.trackPath ?? `/commande/${encodeURIComponent(order.reference)}`, "_blank", "noopener,noreferrer");
            })}
            {!cancelled && order.status !== "PENDING" ? menuRow(RotateCcw, "Remettre en attente", () => setStatus("PENDING")) : null}
            <div className="my-2 h-px bg-[#ECE7E3]" />
            {cancelled
              ? menuRow(RotateCcw, "Rétablir la commande", () => setStatus("PENDING"))
              : menuRow(Ban, "Annuler la commande", () => setConfirm("cancel"), true)}
            {menuRow(Trash2, "Supprimer la commande", () => setConfirm("delete"), true)}
          </div>
        )}
      </Panel>

      {/* Modifier les infos client */}
      <Panel
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Infos client"
        footer={
          <>
            <Btn block onClick={() => setEditing(null)}>
              Annuler
            </Btn>
            <Btn block variant="primary" loading={saving} onClick={() => editing && patchOrder({ customer: editing })}>
              Enregistrer
            </Btn>
          </>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prénom">
                <TextInput value={editing.prenom} onChange={(event) => setEditing({ ...editing, prenom: event.target.value })} />
              </Field>
              <Field label="Nom">
                <TextInput value={editing.nom} onChange={(event) => setEditing({ ...editing, nom: event.target.value })} />
              </Field>
            </div>
            <Field label="Téléphone">
              <TextInput inputMode="tel" value={editing.telephone} onChange={(event) => setEditing({ ...editing, telephone: event.target.value })} />
            </Field>
            <Field label="Email">
              <TextInput inputMode="email" value={editing.email} onChange={(event) => setEditing({ ...editing, email: event.target.value })} />
            </Field>
            <Field label="Adresse">
              <TextInput value={editing.adresse} onChange={(event) => setEditing({ ...editing, adresse: event.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quartier">
                <TextInput value={editing.quartier ?? ""} onChange={(event) => setEditing({ ...editing, quartier: event.target.value })} />
              </Field>
              <Field label="Ville">
                <TextInput value={editing.ville} onChange={(event) => setEditing({ ...editing, ville: event.target.value })} />
              </Field>
            </div>
            <Field label="Note du client">
              <TextArea value={editing.notes ?? ""} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} />
            </Field>
          </div>
        ) : null}
      </Panel>

      {/* Raccourci vers la logistique pour les commandes confirmées */}
      {order.status === "CONFIRMED" && !order.shipment ? (
        <div className="mt-4 hidden md:block">
          <BtnLink href="/admin/logistique" variant="secondary">
            <Truck />
            Préparer le colis
          </BtnLink>
        </div>
      ) : null}
      <Panel
        open={deliveryPanel}
        onClose={() => setDeliveryPanel(false)}
        title="Livraison payée"
        footer={
          <>
            <Btn block onClick={() => setDeliveryPanel(false)}>
              Annuler
            </Btn>
            <Btn
              block
              variant="primary"
              loading={saving}
              onClick={() => {
                const amount = Number(deliveryAmount.replace(/\D/g, ""));
                patchOrder({ delivery: { paid: true, amount: amount > 0 ? amount : null } });
              }}
            >
              Confirmer
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-[0.9rem] text-[#57534E]">
            Livraison {(SHIPPING_LABELS[order.livraison] ?? order.livraison).toLowerCase()} de la commande {order.reference}, réglée avec le client sur WhatsApp.
          </p>
          <Field label="Montant payé (FCFA, facultatif)">
            <TextInput inputMode="numeric" value={deliveryAmount} onChange={(e) => setDeliveryAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="Ex. 8000" />
          </Field>
        </div>
      </Panel>
    </AdminPage>
  );
}
