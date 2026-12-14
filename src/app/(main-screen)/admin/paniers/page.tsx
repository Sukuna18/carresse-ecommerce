"use client";

import { formatPhone } from "@/lib/phone";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { useFetchOne } from "@/hooks/useApi";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { AdminPage, Badge, Btn, BtnLink, Card, Empty, FilterChips, Loading, money } from "@/common/components/admin/kit";
import { orderLabel } from "@/lib/order-label";

type Line = { name: string; quantity: number; image: string | null };
type Cart = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  ville: string | null;
  subtotal: number;
  items: Line[];
  registered: boolean;
  updatedAt: string;
  remindedAt: string | null;
  reminderCount: number;
  whatsappUrl: string | null;
};
type Unpaid = {
  id: number;
  reference: string;
  number?: number | null;
  name: string;
  phone: string;
  email: string | null;
  total: number;
  items: Line[];
  createdAt: string;
  remindedAt: string | null;
  reminderCount: number;
  whatsappUrl: string | null;
};
type Data = { carts: Cart[]; unpaid: Unpaid[]; emailEnabled?: boolean; stats: { carts: number; unpaid: number; recovered: number; recoveredRevenue: number } };
type Tab = "carts" | "unpaid";

const KEY = "admin-abandoned";
const ago = (date: string) => formatDistanceToNow(new Date(date), { addSuffix: true, locale: fr });

function Items({ items }: { items: Line[] }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex -space-x-2">
        {items.slice(0, 3).map((item, index) =>
          item.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- vignettes de produits (URL Blob)
            <img key={index} src={item.image} alt="" className="h-10 w-10 rounded-xl border-2 border-white bg-[#F6F4F2] object-cover" />
          ) : (
            <span key={index} className="h-10 w-10 rounded-xl border-2 border-white bg-[#F6F4F2]" />
          ),
        )}
      </div>
      <p className="min-w-0 flex-1 truncate text-[0.84rem] text-[#57534E]">
        {items.map((item) => (item.quantity > 1 ? `${item.name} ×${item.quantity}` : item.name)).join(", ")}
      </p>
    </div>
  );
}

function Reminded({ count, at }: { count: number; at: string | null }) {
  return count > 0 ? (
    <Badge tone="green">
      Relancé {count > 1 ? `${count}× · ` : ""}
      {at ? ago(at) : ""}
    </Badge>
  ) : (
    <Badge tone="amber">Pas encore relancé</Badge>
  );
}

/**
 * « Paniers abandonnés » : clients ayant laissé leur numéro au paiement sans
 * commander, et commandes mobile money jamais payées — chacun avec une relance WhatsApp
 * déjà écrite (un geste ouvre WhatsApp, la boutique envoie).
 */
export default function AbandonedPage() {
  const [tab, setTab] = useState<Tab>("carts");
  const [busy, setBusy] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading } = useFetchOne<Data>(KEY, "/abandoned");

  async function act(id: number, kind: "cart" | "order", action: "reminded" | "dismiss" | "email") {
    setBusy(`${id}:${action}`);
    try {
      await myAxios.post(`/abandoned/${id}`, { kind, action });
      if (action === "dismiss") toastMessage("Panier retiré de la liste", "success");
      if (action === "email") toastMessage("Relance envoyée par e-mail", "success");
      await queryClient.invalidateQueries({ queryKey: [KEY] });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(message || "Action impossible, réessayez", "error");
    } finally {
      setBusy(null);
    }
  }

  /** Ouvre WhatsApp tout de suite (dans le clic, sinon le téléphone bloque), puis note la relance. */
  function remind(url: string | null, id: number, kind: "cart" | "order") {
    if (!url) {
      toastMessage("Numéro de téléphone invalide", "error");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    void act(id, kind, "reminded");
  }

  const stats = data?.stats;
  const emailEnabled = Boolean(data?.emailEnabled);
  return (
    <AdminPage title="Paniers abandonnés" subtitle={emailEnabled ? "Relance sur WhatsApp ou par e-mail en un geste" : "Relance sur WhatsApp en un geste"}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2">
          {[
            ["🛒 Paniers", stats?.carts ?? "–"],
            ["💳 Non payées", stats?.unpaid ?? "–"],
            ["✅ Récupérés (30 j)", stats ? `${stats.recovered} · ${money(stats.recoveredRevenue)}` : "–"],
          ].map(([label, value]) => (
            <Card key={String(label)} className="p-3">
              <p className="text-[0.74rem] font-bold text-[#78716C]">{label}</p>
              <p className="mt-1 text-[1.05rem] font-extrabold text-[#1C1917]">{value}</p>
            </Card>
          ))}
        </div>

        <FilterChips<Tab>
          label="Type de relance"
          value={tab}
          onChange={setTab}
          options={[
            { value: "carts", label: "🛒 Paniers", count: stats?.carts },
            { value: "unpaid", label: "💳 Commandes non payées", count: stats?.unpaid },
          ]}
        />
        <p className="text-[0.8rem] text-[#78716C]">
          {tab === "carts"
            ? "Clients ayant donné leur numéro au paiement sans commander (après 30 min). Le message (WhatsApp ou e-mail) contient un lien qui remet leur panier et pré-remplit leurs coordonnées. Gardés 30 jours."
            : "Commandes Wave / Orange Money sans paiement ni capture du reçu depuis plus d'une heure. Le message (WhatsApp ou e-mail) contient le lien de suivi pour payer et envoyer le reçu."}
        </p>

        {isLoading ? (
          <Loading />
        ) : tab === "carts" ? (
          !data?.carts.length ? (
            <Empty title="Aucun panier abandonné" description="Les clients qui donnent leur numéro au paiement sans commander apparaîtront ici." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {data.carts.map((cart) => (
                <Card key={cart.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[1rem] font-extrabold text-[#1C1917]">{cart.name || "Sans nom"}</p>
                      <p className="text-[0.82rem] text-[#78716C]">
                        {formatPhone(cart.phone)}
                        {cart.email ? ` · ${cart.email}` : ""}
                        {cart.ville ? ` · ${cart.ville}` : ""} · {ago(cart.updatedAt)}
                      </p>
                    </div>
                    <p className="text-[1.05rem] font-extrabold text-[#1C1917]">{money(cart.subtotal)}</p>
                  </div>
                  <Items items={cart.items} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Reminded count={cart.reminderCount} at={cart.remindedAt} />
                    {cart.registered ? <Badge tone="blue">Compte client</Badge> : null}
                  </div>
                  <div className="flex gap-2">
                    <Btn variant="green" block onClick={() => remind(cart.whatsappUrl, cart.id, "cart")} loading={busy === `${cart.id}:reminded`}>
                      💬 Relancer sur WhatsApp
                    </Btn>
                    <Btn variant="ghost" onClick={() => act(cart.id, "cart", "dismiss")} loading={busy === `${cart.id}:dismiss`}>
                      Ignorer
                    </Btn>
                  </div>
                  {emailEnabled && cart.email ? (
                    <Btn variant="ghost" block onClick={() => act(cart.id, "cart", "email")} loading={busy === `${cart.id}:email`}>
                      ✉️ Relancer par e-mail
                    </Btn>
                  ) : null}
                </Card>
              ))}
            </div>
          )
        ) : !data?.unpaid.length ? (
          <Empty title="Aucune commande non payée" description="Les commandes Wave / Orange Money sans paiement ni reçu depuis plus d'une heure apparaîtront ici." />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.unpaid.map((order) => (
              <Card key={order.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[1rem] font-extrabold text-[#1C1917]">{order.name}</p>
                    <p className="text-[0.82rem] text-[#78716C]">
                      <span className="font-mono">{orderLabel(order)}</span> · {order.phone} · {ago(order.createdAt)}
                    </p>
                  </div>
                  <p className="text-[1.05rem] font-extrabold text-[#1C1917]">{money(order.total)}</p>
                </div>
                <Items items={order.items} />
                <div>
                  <Reminded count={order.reminderCount} at={order.remindedAt} />
                </div>
                <div className="flex gap-2">
                  <Btn variant="green" block onClick={() => remind(order.whatsappUrl, order.id, "order")} loading={busy === `${order.id}:reminded`}>
                    💬 Relancer sur WhatsApp
                  </Btn>
                  <BtnLink href={`/admin/commandes/${order.id}`}>Voir</BtnLink>
                </div>
                {emailEnabled && order.email ? (
                  <Btn variant="ghost" block onClick={() => act(order.id, "order", "email")} loading={busy === `${order.id}:email`}>
                    ✉️ Relancer par e-mail
                  </Btn>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>
    </AdminPage>
  );
}
