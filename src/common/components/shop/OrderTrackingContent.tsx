"use client";
import { formatPhone } from "@/lib/phone";
import { PayPalButton } from "./PayPalPayment";
import CardPayment from "./CardPayment";
import { SHIPPING_LABELS, formatWeight } from "@/lib/shipping";
import { courierChoice, deliveryOffSiteNote, deliveryPriceNote } from "@/lib/delivery";
import { gpSummary } from "@/lib/gp";
import { formatAmount, orderCurrency, roundAmount } from "@/lib/currency";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { rememberOrder } from "@/lib/my-orders";
import { useFetch } from "@/hooks/useApi";
import { PayAction, ProofForm } from "./ManualPayment";
import { useStorefrontSettings } from "./CurrencySwitcher";
import { methodsForCurrency, MANUAL_THEME, PAYMENT_LABELS, isManualMethod, type ManualMethod, type PaymentMethod } from "@/lib/payments";
import { paymentFeeFor } from "@/lib/payment-fees";
import { ContentLoader } from "@/common/components/ui/content-loader";
import OrderStatusSteps, { type TrackedLot } from "./OrderStatusSteps";
import { isOrderAlert, ORDER_ALERT_CUSTOMER, ORDER_ALERT_ICONS } from "@/lib/delivery-alerts";
import { shopWhatsappUrl } from "@/lib/shop-info";
import { orderLabel } from "@/lib/order-label";
import { orderNumberText } from "@/lib/order-journey";
import { BRAND } from "@/config/brand";
import { MessageCircle } from "lucide-react";

/** Reçu de paiement envoyé et en cours de vérification (sauf si la boutique ne trouve pas le paiement). */
function proofPending(order: Order) {
  return Boolean(order.paymentDeclaredAt) && order.alertType !== "payment_missing";
}

/** Alerte de la boutique, en tête du suivi. */
function OrderAlertBanner({ order }: { order: Order }) {
  const alert = order.alertType;
  if (!isOrderAlert(alert) || order.status === "CANCELLED" || order.status === "DELIVERED") return null;
  const content = ORDER_ALERT_CUSTOMER[alert];
  return (
    <section role="status" className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-base font-bold text-amber-900">
        <span aria-hidden>{ORDER_ALERT_ICONS[alert]}</span>
        {content.title}
      </p>
      <p className="mt-1 text-sm text-amber-900/90">{content.text}</p>
      {order.alertMessage ? <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-sm text-amber-950">« {order.alertMessage} »</p> : null}
      {alert !== "delay" ? (
        <a
          href={shopWhatsappUrl(`Bonjour, au sujet de ma commande ${orderLabel(order)}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#25D366] px-4 text-sm font-bold text-white"
        >
          Nous écrire sur WhatsApp
        </a>
      ) : null}
    </section>
  );
}

interface OrderItem {
  id: number;
  productName: string;
  productImage: string;
  price: string;
  quantity: number;
}
interface Order {
  id: number;
  reference: string;
  /** Numéro lisible (#27). */
  number?: number | null;
  status: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  adresse: string;
  ville: string;
  country: string;
  livraison: string;
  /** Devise de la commande (FCFA par défaut). */
  currency?: string | null;
  xofRate?: string | number | null;
  /** Envoi par GP : son GP (« own ») ou un GP trouvé par la boutique (« shop »). */
  gpMode?: string | null;
  gpPhone?: string | null;
  gpName?: string | null;
  shippingWeight: string | null;
  deliveryPaid?: boolean;
  paiement: string;
  paymentStatus: string;
  lot: TrackedLot;
  paymentDeclaredAt: string | null;
  hasPaymentProof: boolean;
  /** Alerte signalée par la boutique (retard, injoignable, numéro incorrect, paiement non reçu). */
  alertType?: string | null;
  alertMessage?: string | null;
  /** « full » avec le lien signé ou pour le client connecté propriétaire. */
  access: "full" | "limited";
  subtotal: string;
  discount: string;
  paymentFee?: string;
  total: string;
  createdAt: string;
  items: OrderItem[];
}

/** Montants d'une commande : toujours dans sa devise (FCFA, € ou DH), celle du paiement. */
const amountIn = (currency?: string | null) => (value: number | string) => formatAmount(value, orderCurrency({ currency }));

export function OrderItemsList({ items, currency }: { items: OrderItem[]; currency?: string | null }) {
  const formatPrice = amountIn(currency);
  return (
    <ul className="divide-y divide-shop-line">
      {items.map((it) => (
        <li key={it.id} className="flex items-center gap-3 py-3">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-shop-bg">
            {it.productImage && <Image src={it.productImage} alt="" fill className="object-cover" sizes="56px" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-shop-ink">{it.productName}</p>
            <p className="text-xs text-shop-muted">Qté : {it.quantity}</p>
          </div>
          <span className="text-sm font-bold text-shop-ink">{formatPrice(Number(it.price) * it.quantity)}</span>
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({
  subtotal,
  discount,
  total,
  paymentFee = "0",
  paiement,
  livraison,
  shippingWeight,
  deliveryPaid,
  currency,
}: {
  currency?: string | null;
  subtotal: string;
  discount: string;
  total: string;
  /** Frais PayPal, compris dans le total. */
  paymentFee?: string;
  paiement?: string;
  livraison?: string;
  shippingWeight?: string | null;
  /** Livraison réglée sur WhatsApp et marquée payée par la boutique. */
  deliveryPaid?: boolean;
}) {
  const formatPrice = amountIn(currency);
  // Transport = total − (sous-total − remise) : marche aussi pour les anciennes commandes.
  const fee = Number(paymentFee) || 0;
  const shipping = Number(total) - fee - Number(subtotal) + Number(discount);
  return (
    <div className="space-y-1.5 text-sm text-shop-ink-soft">
      <div className="flex justify-between"><span>Sous-total</span><span>{formatPrice(subtotal)}</span></div>
      {Number(discount) > 0 && (
        <div className="flex justify-between text-shop-success"><span>Remise</span><span>−{formatPrice(discount)}</span></div>
      )}
      {shipping > 0 ? (
        <div className="flex justify-between">
          <span>
            Transport{livraison ? ` ${SHIPPING_LABELS[livraison] ?? livraison}` : ""}
            {Number(shippingWeight) > 0 ? ` · ${formatWeight(shippingWeight)}` : ""}
          </span>
          <span>{formatPrice(shipping)}</span>
        </div>
      ) : livraison ? (
        <div className="flex justify-between">
          <span>Livraison {SHIPPING_LABELS[livraison] ?? livraison}</span>
          {courierChoice(livraison) ? (
            <span className="text-shop-muted">{deliveryPriceNote(livraison)}</span>
          ) : (
            <span className={deliveryPaid ? "text-shop-success" : "text-shop-muted"}>{deliveryPaid ? "✓ payée" : "sur WhatsApp"}</span>
          )}
        </div>
      ) : null}
      {fee > 0 ? (
        <div className="flex justify-between"><span>Frais {paiement ? (PAYMENT_LABELS[paiement] ?? "de paiement") : "de paiement"}</span><span>{formatPrice(fee)}</span></div>
      ) : null}
      <div className="flex justify-between border-t border-shop-line pt-2 text-base font-extrabold text-shop-ink">
        <span>Total</span><span>{formatPrice(total)}</span>
      </div>
    </div>
  );
}

/** Bloc mobile money de la page de suivi : payer / envoyer le reçu tant que ce n'est pas fait. */
function ManualStatus({ order, token, onSent }: { order: Order; token: string | null; onSent: () => void }) {
  const settings = useStorefrontSettings();
  const method = order.paiement as ManualMethod;
  const label = PAYMENT_LABELS[method];
  if (order.paymentStatus === "paid") {
    return <p className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-shop-success">✓ Paiement {label} reçu</p>;
  }
  if (proofPending(order)) {
    return (
      <p className="mb-4 rounded-xl px-3 py-2 text-sm font-semibold" style={{ background: MANUAL_THEME[method].soft, color: MANUAL_THEME[method].dark }}>
        Preuve reçue — paiement en cours de vérification
      </p>
    );
  }
  if (order.status === "CANCELLED") return null;
  return (
    <div className="mb-4 flex flex-col gap-3">
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">Paiement {label} en attente</p>
      {settings ? <PayAction method={method} settings={settings} amount={Number(order.total)} /> : null}
      {order.access === "full" ? (
        <ProofForm method={method} reference={order.reference} token={token} onSent={onSent} />
      ) : (
        <p className="text-xs text-shop-muted">
          Pour envoyer la capture du reçu, ouvrez le lien de suivi reçu après votre commande, ou retrouvez-la via « Suivre ma commande ».
        </p>
      )}
    </div>
  );
}

export default function OrderTrackingContent({
  orderId,
  token,
  paymentReturn = null,
  paypalCancelled = false,
}: {
  orderId: string;
  token: string | null;
  /** Retour de la page de paiement Stripe : "ok" | "annule". */
  paymentReturn?: string | null;
  /** Retour d'un paiement PayPal interrompu. */
  paypalCancelled?: boolean;
}) {
  const query = token ? `?t=${encodeURIComponent(token)}` : "";
  const { data, isLoading } = useFetch<{ order: Order }>(`order-${orderId}`, `/storefront/orders/${orderId}${query}`);
  const order = data?.results[0]?.order;
  const queryClient = useQueryClient();
  const settings = useStorefrontSettings();
  const formatPrice = amountIn(order?.currency);
  // Moyen choisi sur cette page (comme nadirbeauty) : une commande pas encore payée peut être
  // payée autrement. Le serveur change le moyen (et les frais PayPal) au moment du paiement.
  const [payWith, setPayWith] = useState<PaymentMethod | null>(null);

  // Lien signé ouvert sur ce téléphone (WhatsApp, e-mail) : la commande y est gardée,
  // et rejoindra le compte si le client se connecte ou en crée un.
  useEffect(() => {
    if (!order || !token || order.access !== "full") return;
    rememberOrder({ reference: order.reference, number: order.number, token, total: Number(order.total), currency: order.currency, createdAt: order.createdAt });
  }, [order, token]);

  if (isLoading || !order) return <ContentLoader />;
  const brand = BRAND.name.toUpperCase();
  const delivered = order.status === "DELIVERED";
  const refresh = () => queryClient.invalidateQueries({ queryKey: [`order-${orderId}`] });
  // Paiement encore à faire, sans reçu en attente de vérification : le moyen peut changer.
  // Un reçu déjà envoyé (même signalé « paiement non reçu ») : on renvoie un reçu du même moyen, sans changer.
  const canSwitch = order.access === "full" && order.status !== "CANCELLED" && order.status !== "DELIVERED" && order.paymentStatus !== "paid" && !order.paymentDeclaredAt;
  // En euros ou en dirhams : PayPal et paiement à la livraison seulement (Wave, OM, carte : FCFA).
  const available = methodsForCurrency(settings?.paymentMethods ?? [], orderCurrency(order));
  const method: string = canSwitch && payWith ? payWith : order.paiement;
  // Total avec ce moyen : même calcul que le serveur (frais PayPal ajoutés ou retirés).
  const base = Number(order.total) - (Number(order.paymentFee) || 0);
  const fees = { paypalFeePercent: settings?.paypalFeePercent ?? 0, paypalFeeFixed: settings?.paypalFeeFixed ?? 0 };
  const amount =
    method === order.paiement
      ? Number(order.total)
      : roundAmount(base + paymentFeeFor(fees, method, base, orderCurrency(order), Number(order.xofRate) || 0), orderCurrency(order));
  const shown = method === order.paiement ? order : { ...order, paiement: method, total: String(amount), paymentFee: String(amount - base) };
  const manualPending =
    isManualMethod(method) && order.paymentStatus !== "paid" && !proofPending(order) && order.status !== "CANCELLED";
  const switchButtons = canSwitch
    ? available.filter((m) => m !== method && m !== "cash").map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => setPayWith(m)}
          className="mt-2 w-full rounded-xl border border-shop-line px-3 py-2.5 text-sm font-semibold text-shop-ink-soft transition hover:border-shop-ink hover:text-shop-ink"
        >
          {m === "card" ? "Payer plutôt par carte bancaire" : `Payer plutôt avec ${PAYMENT_LABELS[m] ?? m}`}
        </button>
      ))
    : null;
  const switchBlock = switchButtons && switchButtons.length > 0 ? <div className="mt-3">{switchButtons}</div> : null;
  const amountNote =
    amount !== Number(order.total) ? (
      <p className="mb-3 rounded-xl bg-shop-bg px-3 py-2 text-sm text-shop-ink-soft">
        Total avec {PAYMENT_LABELS[method] ?? method} : <strong>{formatPrice(amount)}</strong>
        {amount > Number(order.total) ? " (frais PayPal compris)" : " (sans les frais PayPal)"}
      </p>
    ) : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 text-center">
        <p className="text-[2rem] font-bold leading-none tracking-[0.02em] text-shop-gold">{brand}</p>
        <p className="mt-3 text-[0.8rem] font-medium uppercase tracking-[0.12em] text-shop-ink-soft">Votre expérience</p>
        <h1 className="mt-2 text-[1.75rem] font-bold leading-tight tracking-tight text-shop-ink sm:text-[2rem]">
          {order.status === "CANCELLED"
            ? "Votre commande a été annulée."
            : delivered
              ? `Votre ${BRAND.name} est arrivée.`
              : `Votre ${BRAND.name} est en chemin.`}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-[0.98rem] text-shop-muted">
          {order.status === "CANCELLED" ? "Une question ? Écrivez-nous, nous sommes là pour vous." : "Chaque détail est préparé avec soin, rien que pour vous."}
        </p>
      </div>

      {delivered ? (
        <section className="mb-6 rounded-[22px] bg-shop-ink px-6 py-8 text-center shadow-[0_20px_50px_-24px_rgba(69,52,56,0.5)]">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-shop-accent text-white">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
          <h2 className="mt-4 text-[1.45rem] font-bold text-white">Votre commande a été livrée !</h2>
          <p className="mt-2 text-[1rem] text-white/70">Merci d&apos;avoir choisi {brand}.</p>
          <p className="mt-4 text-[1.05rem] italic leading-relaxed text-white">
            Nous espérons que votre nouvelle fragrance vous accompagnera dans vos plus beaux moments.
          </p>
          <p className="mt-4 text-[1.05rem] text-[color-mix(in_srgb,var(--shop-accent)_75%,white)]">À très bientôt, avec douceur.</p>
          <p className="mt-3 text-[1.35rem] font-bold tracking-[0.02em] text-shop-gold">{brand}</p>
        </section>
      ) : null}

      <OrderAlertBanner order={order} />


      {method === "card" && order.status !== "CANCELLED" && order.paymentStatus !== "paid" && !proofPending(order) ? (
        <section id="paiement" className="mb-6 scroll-mt-28 rounded-2xl bg-white p-5 ring-2 ring-shop-ink/15 sm:p-6">
          <h2 className="mb-3 text-base font-bold text-shop-ink">💳 Paiement par carte</h2>
          {amountNote}
          <CardPayment
            reference={order.reference}
            token={token}
            total={amount}
            paid={false}
            canPay={order.access === "full"}
            returned={paymentReturn}
            onCheck={refresh}
          />
          {switchBlock}
        </section>
      ) : null}

      {method === "paypal" && order.status !== "CANCELLED" && order.paymentStatus !== "paid" && !order.paymentDeclaredAt && order.access === "full" ? (
        <section id="paiement" className="mb-6 scroll-mt-28 rounded-2xl bg-white p-5 ring-2 ring-shop-ink/15 sm:p-6">
          <h2 className="mb-3 text-base font-bold text-shop-ink">Paiement PayPal</h2>
          {amountNote}
          <PayPalButton reference={order.reference} token={token} total={amount} currency={order.currency} xofRate={Number(order.xofRate) || 1} cancelled={paypalCancelled && order.paiement === "paypal"} />
          {switchBlock}
        </section>
      ) : null}

      {manualPending ? (
        // Paiement mobile money encore à faire : c'est la première chose à voir (payer + envoyer la capture).
        <section id="paiement" className="mb-6 scroll-mt-28 rounded-2xl bg-white p-5 ring-2 ring-shop-ink/15 sm:p-6">
          <h2 className="mb-3 text-base font-bold text-shop-ink">📷 Paiement {PAYMENT_LABELS[method]}</h2>
          {amountNote}
          <ManualStatus
            order={shown}
            token={token}
            onSent={() => {
              setPayWith(null);
              void refresh();
            }}
          />
          {switchBlock}
        </section>
      ) : null}

      <div className="mb-6 rounded-[20px] bg-white p-5 ring-1 ring-shop-line sm:p-7">
        <div className="mb-6 flex items-baseline justify-between gap-3 border-b border-shop-line pb-4">
          <h2 className="text-[1.15rem] font-bold text-shop-ink">Commande {orderNumberText(order)}</h2>
          <p className="shrink-0 text-[0.86rem] text-shop-muted">
            {new Date(order.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <OrderStatusSteps order={order} />
      </div>

      {method === "cash" && order.status !== "CANCELLED" && order.status !== "DELIVERED" && order.paymentStatus !== "paid" ? (
        <section id="paiement" className="mb-6 scroll-mt-28 rounded-[20px] bg-shop-accent-soft p-5 sm:p-6">
          <h2 className="text-[1.1rem] font-bold text-shop-ink">Votre mode de paiement</h2>
          <p className="mt-1 text-[1rem] text-shop-ink-soft">Paiement à la livraison</p>
          <p className="mt-1 text-[0.88rem] text-shop-ink-soft">
            À régler à la réception de votre colis : <strong className="text-shop-ink">{formatPrice(Number(order.total))}</strong> (espèces ou mobile money).
          </p>
          {switchBlock}
        </section>
      ) : null}

      <div className="mb-6 rounded-2xl bg-white p-5 ring-1 ring-shop-line">
        <h2 className="mb-1 font-display text-base font-bold text-shop-ink">Articles commandés</h2>
        <OrderItemsList items={order.items} currency={order.currency} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-shop-line">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-shop-muted">Livraison</h3>
          <p className="text-sm font-semibold text-shop-ink">{order.prenom} {order.nom}</p>
          {courierChoice(order.livraison) === "own" ? (
            <p className="mt-1 text-sm text-shop-ink-soft">Récupérée par votre livreur</p>
          ) : (
            <>
              {order.access === "full" ? <p className="mt-1 text-sm text-shop-ink-soft">{order.adresse}</p> : null}
              <p className="text-sm text-shop-ink-soft">{order.ville}, {order.country}</p>
            </>
          )}
          {order.access === "full" ? <p className="mt-2 text-sm text-shop-ink-soft">{formatPhone(order.telephone)}</p> : null}
          <p className="mt-3 text-xs font-semibold text-shop-muted">
            Livraison : {SHIPPING_LABELS[order.livraison] ?? order.livraison}
          </p>
          {courierChoice(order.livraison) === "gp" ? (
            <p className="mt-2 rounded-xl bg-shop-accent-soft/40 px-3 py-2 text-xs leading-relaxed text-shop-ink">
              {gpSummary(order)}
            </p>
          ) : null}
          {courierChoice(order.livraison) ? <p className="mt-1 text-xs text-shop-muted">{deliveryOffSiteNote(order.livraison)}</p> : null}
        </div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-shop-line">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-shop-muted">Paiement</h3>
          <p className="mb-4 text-sm font-semibold text-shop-ink">{PAYMENT_LABELS[method] ?? method}</p>
          {isManualMethod(method) && !manualPending ? <ManualStatus order={shown} token={token} onSent={refresh} /> : null}
          {order.paiement === "paypal" && order.paymentStatus === "paid" ? (
            <p className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-shop-success">✓ Paiement PayPal reçu</p>
          ) : null}
          {order.paiement === "card" && order.paymentStatus === "paid" ? (
            <p className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-shop-success">✓ Paiement par carte reçu</p>
          ) : null}
          <OrderTotals subtotal={order.subtotal} discount={order.discount} total={order.total} paymentFee={order.paymentFee} paiement={order.paiement} livraison={order.livraison} shippingWeight={order.shippingWeight} deliveryPaid={order.deliveryPaid} currency={order.currency} />
        </div>
      </div>

      <a
        href={shopWhatsappUrl(`Bonjour, au sujet de ma commande ${orderLabel(order)}`)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-shop-line bg-white px-6 text-[1rem] font-semibold text-shop-ink transition hover:border-shop-ink"
      >
        <MessageCircle size={18} className="text-shop-accent" />
        Contacter {brand}
      </a>
    </div>
  );
}
