"use client";
import { formatAmount, orderCurrency } from "@/lib/currency";
import PhoneInput from "./PhoneInput";
import { INVALID_PHONE, isValidPhone } from "@/lib/phone";
import { PAYMENT_LABELS, isManualMethod } from "@/lib/payments";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { Loader2, LogOut, Package, Heart, UserCog, KeyRound } from "lucide-react";
import customerAxios from "@/lib/axios/customerAxios";
import { useCustomerStore, type Customer } from "@/store/useCustomerStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { ContentLoader } from "@/common/components/ui/content-loader";
import { toastMessage } from "@/utils/helper";
import CustomerAuthForms from "./CustomerAuthForms";
import RememberedOrders from "./RememberedOrders";
import PushOptIn from "./PushOptIn";
import { forgetOrders, readRememberedOrders } from "@/lib/my-orders";
import { orderStatusLabel } from "@/lib/order-journey";
import ProductCard, { type Product } from "./ProductCard";
import { orderLabel } from "@/lib/order-label";

type Tab = "orders" | "favorites" | "infos" | "password";

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "En attente", cls: "bg-amber-100 text-amber-700" },
  CONFIRMED: { label: "Confirmée", cls: "bg-blue-100 text-blue-700" },
  SHIPPED: { label: "Expédiée", cls: "bg-indigo-100 text-indigo-700" },
  DELIVERED: { label: "Livrée", cls: "bg-green-100 text-green-700" },
  CANCELLED: { label: "Annulée", cls: "bg-red-100 text-red-700" },
};

interface Order {
  id: number;
  reference: string;
  number?: number | null;
  status: string;
  paymentStatus?: string;
  paymentDeclaredAt?: string | null;
  paiement?: string;
  lot?: { status: string } | null;
  total: string;
  /** Devise de la commande (FCFA par défaut). */
  currency?: string | null;
  createdAt: string;
  items: { id: number; productName: string; productImage: string; price: string; quantity: number }[];
}

const inputCls =
  "w-full rounded-md border border-stone-300 px-3.5 py-2.5 text-sm text-shop-ink focus:border-shop-accent focus:outline-none focus:ring-1 focus:ring-shop-accent transition-colors";
const labelCls = "mb-1 block text-[0.72rem] font-semibold text-stone-600";

export default function CompteContent() {
  const customer = useCustomerStore((s) => s.customer);
  const hydrated = useCustomerStore((s) => s.hydrated);
  const hydrate = useCustomerStore((s) => s.hydrate);
  const logout = useCustomerStore((s) => s.logout);
  const clearFavorites = useFavoritesStore((s) => s.clear);

  const [tab, setTab] = useState<Tab>("orders");

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  if (!hydrated) return <ContentLoader />;

  if (!customer) {
    return (
      <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-bold text-shop-ink sm:text-xl">Mon compte</h1>
          <p className="mt-1 text-sm text-stone-500">Connectez-vous ou créez un compte.</p>
        </div>
        {/* Commandes passées sans compte sur cet appareil (liens de suivi signés). */}
        <RememberedOrders variant="account" />
        <PushOptIn />
        <div className="rounded-lg border border-[#eee] bg-white p-5 shadow-sm">
          <CustomerAuthForms />
        </div>
      </div>
    );
  }

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "orders", label: "Mes commandes", icon: <Package size={16} /> },
    { key: "favorites", label: "Mes favoris", icon: <Heart size={16} /> },
    { key: "infos", label: "Mes infos", icon: <UserCog size={16} /> },
    { key: "password", label: "Mot de passe", icon: <KeyRound size={16} /> },
  ];

  return (
    <div className="bg-shop-bg">
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="mb-4 flex items-center justify-between rounded-md bg-white px-4 py-3 shadow-sm">
          <div>
            <h1 className="text-base font-bold text-shop-ink sm:text-lg">
              Bonjour, {customer.prenom}
            </h1>
            <p className="text-[0.72rem] text-stone-500">{customer.email}</p>
          </div>
          <button
            onClick={() => {
              clearFavorites();
              logout();
            }}
            className="flex items-center gap-1.5 rounded-md border border-stone-200 px-3 py-2 text-[0.72rem] font-semibold text-stone-600 transition-colors hover:border-red-300 hover:text-red-600"
          >
            <LogOut size={15} /> Déconnexion
          </button>
        </div>

        <PushOptIn />

        {/* Onglets */}
        <div className="mb-4 -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={
                "flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-[0.75rem] font-semibold transition-colors " +
                (tab === t.key
                  ? "border-shop-accent bg-shop-accent text-white"
                  : "border-[#ddd] bg-white text-[#555] hover:border-shop-accent hover:text-shop-accent")
              }
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-md bg-white p-4 shadow-sm sm:p-6">
          {tab === "orders" && <OrdersTab />}
          {tab === "favorites" && <FavoritesTab />}
          {tab === "infos" && <InfosTab customer={customer} />}
          {tab === "password" && <PasswordTab />}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Commandes ---------------- */
function OrdersTab() {
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Commandes passées sans compte sur cet appareil : le lien signé gardé ici
      // prouve qu'elles sont les siennes, elles rejoignent le compte.
      const local = readRememberedOrders().filter((o) => o.token);
      if (local.length > 0) {
        try {
          const { data } = await customerAxios.post<{ claimed: number; references: string[] }>("/customer/claim-orders", {
            orders: local.map((o) => ({ reference: o.reference, token: o.token })),
          });
          forgetOrders(data.references);
          if (data.claimed > 0) {
            toastMessage(`${data.claimed} commande${data.claimed > 1 ? "s" : ""} rattachée${data.claimed > 1 ? "s" : ""} à votre compte`, "success");
          }
        } catch {
          /* on réessaiera à la prochaine visite */
        }
      }
      try {
        const r = await customerAxios.get<{ results: Order[] }>("/customer/orders");
        if (!cancelled) setOrders(r.data.results);
      } catch {
        if (!cancelled) setOrders([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!orders) return <ContentLoader />;
  if (orders.length === 0)
    return <p className="py-10 text-center text-sm text-stone-500">Aucune commande pour le moment.</p>;

  return (
    <div className="space-y-3">
      {orders.map((o) => {
        const base = STATUS_LABEL[o.status] ?? STATUS_LABEL.PENDING;
        // Étape d'import (lot) plus parlante que le statut brut.
        const st = o.status === "CANCELLED" ? base : { label: orderStatusLabel(o), cls: base.cls };
        return (
          <div key={o.id} className="rounded-md border border-[#eee] p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.82rem] font-bold text-shop-ink">{orderLabel(o)}</p>
                <p className="text-[0.7rem] text-stone-500">
                  {new Date(o.createdAt).toLocaleDateString("fr-FR")} · {o.items.length} article{o.items.length > 1 ? "s" : ""}
                </p>
              </div>
              <span className={"rounded-full px-2.5 py-1 text-[0.65rem] font-bold " + st.cls}>{st.label}</span>
            </div>
            <div className="mt-2 flex items-center gap-2 overflow-x-auto">
              {o.items.slice(0, 5).map((it) => (
                <div key={it.id} className="relative h-11 w-11 shrink-0 overflow-hidden rounded bg-shop-bg">
                  <Image src={it.productImage} alt={it.productName} fill className="object-cover" sizes="44px" />
                </div>
              ))}
            </div>
            {isManualMethod(o.paiement) && o.paymentStatus !== "paid" && !o.paymentDeclaredAt && o.status !== "CANCELLED" ? (
              <Link
                href={`/commande/${encodeURIComponent(o.reference)}#paiement`}
                className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-shop-accent px-4 text-[0.8rem] font-extrabold text-white hover:bg-shop-accent-dark"
              >
                📷 Envoyer la capture du paiement {PAYMENT_LABELS[o.paiement]}
              </Link>
            ) : null}
            {o.paiement === "card" && o.paymentStatus !== "paid" && o.status !== "CANCELLED" ? (
              <Link
                href={`/commande/${encodeURIComponent(o.reference)}#paiement`}
                className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-shop-ink px-4 text-[0.8rem] font-extrabold text-white hover:bg-black"
              >
                💳 Payer par carte
              </Link>
            ) : null}
            {o.paiement === "paypal" && o.paymentStatus !== "paid" && o.status !== "CANCELLED" ? (
              <Link
                href={`/commande/${encodeURIComponent(o.reference)}#paiement`}
                className="mt-3 flex min-h-11 items-center justify-center rounded-full px-4 text-[0.8rem] font-extrabold"
                style={{ backgroundColor: "#FFC439", color: "#003087" }}
              >
                Payer avec PayPal
              </Link>
            ) : null}
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[0.85rem] font-bold text-shop-ink">{formatAmount(o.total, orderCurrency(o))}</span>
              <Link href={`/commande/${encodeURIComponent(o.reference)}`} className="text-[0.72rem] font-semibold text-shop-accent hover:underline">
                Suivre la commande →
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Favoris ---------------- */
function FavoritesTab() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const ids = useFavoritesStore((s) => s.ids);

  const fetchFavs = useCallback(() => {
    customerAxios
      .get<{ results: Product[] }>("/customer/favorites")
      .then((r) => setProducts(r.data.results))
      .catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    fetchFavs();
  }, [fetchFavs]);

  // Retire les cartes dé-favorisées sans refetch
  const visible = (products ?? []).filter((p) => ids.includes(p.id));

  if (!products) return <ContentLoader />;
  if (visible.length === 0)
    return <p className="py-10 text-center text-sm text-stone-500">Aucun favori pour le moment.</p>;

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
      {visible.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

/* ---------------- Infos ---------------- */
function InfosTab({ customer }: { customer: Customer }) {
  const setCustomer = useCustomerStore((s) => s.setCustomer);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    prenom: customer.prenom, nom: customer.nom, telephone: customer.telephone,
    adresse: customer.adresse ?? "", quartier: customer.quartier ?? "", ville: customer.ville ?? "",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPhone(form.telephone)) return toastMessage(INVALID_PHONE, "error");
    setLoading(true);
    try {
      const res = await customerAxios.put<{ customer: Customer }>("/customer/me", form);
      setCustomer(res.data.customer);
      toastMessage("Informations mises à jour", "success");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Erreur";
      toastMessage(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const up = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <form onSubmit={submit} className="max-w-lg space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Prénom *</label>
          <input className={inputCls} value={form.prenom} onChange={(e) => up("prenom", e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>Nom *</label>
          <input className={inputCls} value={form.nom} onChange={(e) => up("nom", e.target.value)} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Email</label>
        <input className={inputCls + " bg-stone-50 text-stone-500"} value={customer.email} disabled />
      </div>
      <div>
        <label className={labelCls}>Téléphone *</label>
        <PhoneInput className={inputCls} value={form.telephone} onChange={(v) => up("telephone", v)} />
      </div>
      <div>
        <label className={labelCls}>Adresse</label>
        <input className={inputCls} value={form.adresse} onChange={(e) => up("adresse", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Quartier</label>
          <input className={inputCls} value={form.quartier} onChange={(e) => up("quartier", e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>Ville</label>
          <input className={inputCls} value={form.ville} onChange={(e) => up("ville", e.target.value)} />
        </div>
      </div>
      <button
        type="submit"
        disabled={loading}
        className="flex items-center justify-center gap-2 rounded-md bg-shop-accent px-6 py-2.5 text-[0.82rem] font-bold text-white transition-colors hover:bg-shop-accent-dark disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        Enregistrer
      </button>
    </form>
  );
}

/* ---------------- Mot de passe ---------------- */
function PasswordTab() {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return toastMessage("Les mots de passe ne correspondent pas", "error");
    if (form.newPassword.length < 8) return toastMessage("8 caractères minimum", "error");
    setLoading(true);
    try {
      await customerAxios.put("/customer/password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      toastMessage("Mot de passe mis à jour", "success");
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Erreur";
      toastMessage(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <div>
        <label className={labelCls}>Mot de passe actuel</label>
        <input className={inputCls} type="password" value={form.currentPassword} onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))} />
      </div>
      <div>
        <label className={labelCls}>Nouveau mot de passe</label>
        <input className={inputCls} type="password" value={form.newPassword} onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))} />
      </div>
      <div>
        <label className={labelCls}>Confirmer le nouveau mot de passe</label>
        <input className={inputCls} type="password" value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="flex items-center justify-center gap-2 rounded-md bg-shop-accent px-6 py-2.5 text-[0.82rem] font-bold text-white transition-colors hover:bg-shop-accent-dark disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        Changer le mot de passe
      </button>
    </form>
  );
}
