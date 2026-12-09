"use client";

import { useParams } from "next/navigation";
import { useFetchOne } from "@/hooks/useApi";
import { AdminPage, BtnLink, Empty, Loading } from "@/common/components/admin/kit";
import { ProductForm } from "../components/ProductForm";
import type { Product } from "../components/product-shared";

export default function AdminProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: product, isLoading, isError } = useFetchOne<Product>("admin-product", `/products/${id}`);

  if (isLoading) {
    return (
      <AdminPage title="Produit" back="/admin/produits">
        <Loading />
      </AdminPage>
    );
  }

  if (isError || !product) {
    return (
      <AdminPage title="Produit" back="/admin/produits">
        <Empty
          title="Produit introuvable"
          description="Il a peut-être été supprimé."
          action={<BtnLink href="/admin/produits">Retour aux produits</BtnLink>}
        />
      </AdminPage>
    );
  }

  return <ProductForm key={product.id} product={product} />;
}
