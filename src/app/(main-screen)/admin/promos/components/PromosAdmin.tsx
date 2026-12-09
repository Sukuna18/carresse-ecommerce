"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { useFetch } from "@/hooks/useApi";
import { AdminPage, Badge, BtnLink, Empty, FilterChips, Loading, SearchField, shortDate } from "@/common/components/admin/kit";
import { PROMOS_KEY, PROMOS_URL, STATUS, describePromo, promoStatus, type PromoCode, type PromoStatus } from "./promo-shared";

type Tab = "all" | PromoStatus;

export default function PromosAdmin() {
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const { data, isLoading } = useFetch<PromoCode>(PROMOS_KEY, PROMOS_URL);

  const rows = useMemo(
    () => (data?.results ?? []).map((promo) => ({ ...promo, status: promoStatus(promo), summary: describePromo(promo) })),
    [data],
  );

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { all: rows.length, active: 0, expired: 0, exhausted: 0, disabled: 0 };
    for (const row of rows) result[row.status] += 1;
    return result;
  }, [rows]);

  const filtered = rows.filter((row) => {
    if (tab !== "all" && row.status !== tab) return false;
    const q = search.trim().toLowerCase();
    return !q || `${row.code} ${row.summary}`.toLowerCase().includes(q);
  });

  return (
    <AdminPage
      title="Réductions"
      subtitle={`${counts.active} active${counts.active > 1 ? "s" : ""}`}
      actions={
        <BtnLink href="/admin/promos/new" variant="primary">
          <Plus />
          Créer
        </BtnLink>
      }
    >
      <div className="flex flex-col gap-3">
        <FilterChips
          label="Filtrer les réductions"
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: "Toutes", count: counts.all },
            { value: "active", label: "Actives", count: counts.active },
            { value: "expired", label: "Expirées", count: counts.expired },
            { value: "exhausted", label: "Épuisées", count: counts.exhausted },
            { value: "disabled", label: "Désactivées", count: counts.disabled },
          ]}
        />
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un code…" />

        {isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty
            title={rows.length ? "Aucune réduction ici" : "Aucune réduction pour le moment"}
            description={
              rows.length
                ? "Essayez un autre onglet ou une autre recherche."
                : "Créez un code promo en pourcentage ou en montant fixe, avec un minimum d'achat, une limite et une date de fin."
            }
            action={
              rows.length ? undefined : (
                <BtnLink href="/admin/promos/new" variant="primary">
                  <Plus />
                  Créer une réduction
                </BtnLink>
              )
            }
          />
        ) : (
          <ul className="overflow-hidden rounded-[18px] border border-[#ECE7E3] bg-white">
            {filtered.map((row) => (
              <li key={row.id} className="border-t border-[#F1ECE8] first:border-t-0">
                <Link href={`/admin/promos/${row.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[#FBF9F8]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[0.98rem] font-bold text-[#1C1917]">{row.code}</span>
                    <span className="mt-0.5 block truncate text-[0.82rem] text-[#57534E]">{row.summary}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                      <Badge tone="gray">Code</Badge>
                      <span className="text-[0.76rem] text-[#78716C]">
                        {row.usedCount} utilisation{row.usedCount > 1 ? "s" : ""}
                        {row.maxUses ? ` sur ${row.maxUses}` : ""}
                        {row.expiresAt ? ` · jusqu'au ${shortDate(row.expiresAt)}` : ""}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#A8A29E]" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminPage>
  );
}
