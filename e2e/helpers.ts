import type { Page } from "@playwright/test";

/** Marque tout ce que créent les tests (supprimé par e2e/teardown.ts). */
export const e2eEmail = () => `e2e+${Date.now()}@example.com`;

export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "admin@eshop.com",
  password: process.env.E2E_ADMIN_PASSWORD ?? "Admin2026!",
};

/** Premier produit visible du catalogue (via l'API de la boutique). */
export async function firstProductSlug(page: Page) {
  const res = await page.request.get("/api/storefront/products?limit=50");
  const data = (await res.json()) as { results?: { slug: string; hasOptions?: boolean }[] };
  const list = data.results ?? [];
  if (!list.length) throw new Error("Aucun produit visible : ajoutez-en un dans l'admin avant les tests e2e.");
  return list[0].slug;
}
