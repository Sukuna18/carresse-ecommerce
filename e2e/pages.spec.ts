import { expect, test } from "@playwright/test";
import { ADMIN, firstProductSlug } from "./helpers";

test("page 404 soignée avec un vrai code 404", async ({ page }) => {
  const res = await page.goto("/cette-page-n-existe-pas");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: /perdue en route/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /retour à l'accueil/i })).toBeVisible();
  const product = await page.goto("/produits/produit-qui-n-existe-pas");
  expect(product?.status()).toBe(404);
});

test("référencement : robots.txt, sitemap et données produit", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Sitemap:");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/produits/");
  expect(sitemap).not.toContain("/admin");

  const slug = await firstProductSlug(page);
  const html = await (await request.get(`/produits/${slug}`)).text();
  expect(html).toContain('"@type":"Product"');
  expect(html).toContain('"priceCurrency":"XOF"');
  expect(html).toMatch(/<meta name="robots" content="index, follow"/);
});

test("pas de zoom à l'ouverture du clavier (champs à 16 px)", async ({ page }) => {
  await page.goto("/checkout");
  // Attendre qu'un champ soit affiché (la barre de recherche s'hydrate après le premier rendu).
  await page.locator("input[type=search], input[type=text], input:not([type])").first().waitFor({ state: "attached" });
  const sizes = await page.locator("input:not([type=checkbox]):not([type=radio]):not([type=hidden])").evaluateAll((els) =>
    els.map((e) => getComputedStyle(e).fontSize),
  );
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(parseFloat(size)).toBeGreaterThanOrEqual(16);
});

test("connexion admin puis commandes", async ({ page }) => {
  await page.goto("/auth/login");
  await page.locator("input[type=email]").fill(ADMIN.email);
  await page.locator("input[type=password]").fill(ADMIN.password);
  await page.getByRole("button", { name: /connexion|se connecter/i }).click();
  await page.waitForURL(/\/admin\//);
  await page.goto("/admin/commandes");
  await expect(page.getByRole("heading", { name: "Commandes" })).toBeVisible();
});
