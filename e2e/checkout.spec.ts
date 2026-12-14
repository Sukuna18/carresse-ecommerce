import { expect, test } from "@playwright/test";
import { e2eEmail, firstProductSlug } from "./helpers";

test("achat complet sans compte, paiement Wave, suivi par le lien signé", async ({ page }) => {
  const slug = await firstProductSlug(page);

  // Fiche produit : prix puis « Ajouter au panier » en haut, premier choix présélectionné.
  await page.goto(`/produits/${slug}`);
  await page.getByRole("button", { name: /ajouter au panier/i }).first().click();
  await expect(page.getByText("Ajouté au panier", { exact: false }).first()).toBeVisible();

  // Checkout sans compte.
  await page.goto("/checkout");
  await expect(page.getByText("Pas besoin de compte pour commander")).toBeVisible();
  // Les exemples des champs changent (prénoms d'exemple) : on vise le libellé.
  await page.locator("xpath=//label[contains(., 'Prénom')]/following-sibling::input").fill("E2E");
  await page.locator("xpath=//label[normalize-space()='Nom']/following-sibling::input").fill("Test");
  await page.locator("input[type=email]").fill(e2eEmail());
  await page.getByPlaceholder("+221 77 000 00 00").fill("+221 70 000 00 99");
  await page.getByRole("button", { name: /continuer vers la livraison/i }).click();

  await page.getByPlaceholder("Rue 10, Cité Keur Gorgui").fill("Rue des tests");
  // Zone de livraison (prix fixe ajouté au total).
  await page.getByRole("radio", { name: /dakar/i }).check();
  await page.getByRole("button", { name: /continuer vers le paiement/i }).click();

  // On reste en haut de l'étape « Mode de paiement ».
  await expect(page.getByRole("heading", { name: "Mode de paiement" })).toBeInViewport();
  await expect(page.getByRole("radio", { name: /^Wave/ })).toBeChecked();
  await page.getByRole("button", { name: /payer avec wave/i }).click();

  // Fenêtre Wave : montant, rappel de revenir, puis « plus tard ».
  const wave = page.getByRole("dialog", { name: /paiement wave/i });
  await expect(wave).toBeVisible();
  await expect(wave.getByText(/FCFA/).first()).toBeVisible();
  await wave.getByRole("button", { name: /plus tard/i }).click();

  // Confirmation → suivi signé avec le bloc Wave en haut.
  await expect(page.getByRole("heading", { name: /merci,? e2e/i })).toBeVisible();
  const send = page.getByRole("link", { name: /envoyer la capture/i });
  await expect(send).toHaveAttribute("href", /\/commande\/CMD-.+\?t=/);
  await send.click();
  await expect(page.getByRole("heading", { name: /paiement wave/i })).toBeVisible();
  await expect(page.getByText("Ajouter la capture du reçu", { exact: false })).toBeVisible();

  // La commande est gardée sur ce téléphone (Mon compte, sans connexion).
  await page.goto("/compte");
  await expect(page.getByText("Mes commandes sur cet appareil")).toBeVisible();
});
