"use client";

import { useParams } from "next/navigation";
import { useFetch } from "@/hooks/useApi";
import { AdminPage, Empty, Loading } from "@/common/components/admin/kit";
import { PromoForm } from "../components/PromoForm";
import { PROMOS_KEY, PROMOS_URL, type PromoCode } from "../components/promo-shared";

export default function EditReductionPage() {
  const { id } = useParams<{ id: string }>();
  // L'API n'expose pas de GET unitaire : on lit la liste (cache partagé avec la page Réductions).
  const { data, isLoading } = useFetch<PromoCode>(PROMOS_KEY, PROMOS_URL);
  const row = data?.results.find((promo) => String(promo.id) === id);

  if (isLoading) {
    return (
      <AdminPage title="Réduction" back="/admin/promos">
        <Loading />
      </AdminPage>
    );
  }
  if (!row) {
    return (
      <AdminPage title="Réduction" back="/admin/promos">
        <Empty title="Réduction introuvable" description="Elle a peut-être été supprimée." />
      </AdminPage>
    );
  }
  return <PromoForm key={row.id} row={row} />;
}
