import RecoverCart from "@/common/components/shop/RecoverCart";

export const metadata = { title: "Votre panier", robots: { index: false } };

export default async function RecoverCartPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  return <RecoverCart id={id} token={typeof t === "string" ? t : ""} />;
}
