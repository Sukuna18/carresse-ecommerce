import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout : un vrai navigateur (taille téléphone) sur le site
 * construit pour la production (`pnpm build` d'abord), avec la base du `.env`
 * local — jamais la base du VPS. Tout ce qu'un test crée est marqué « e2e »
 * (e-mail e2e+…@example.com) et supprimé à la fin (e2e/teardown.ts).
 *   pnpm build && pnpm test:e2e
 */
const PORT = 3200;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  globalTeardown: "./e2e/teardown.ts",
  use: {
    ...devices["Pixel 7"],
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/storefront/settings`,
    reuseExistingServer: true,
    // Liens absolus (e-mails, WhatsApp) vers ce serveur de test, pas vers la prod.
    env: { NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}` },
    timeout: 120_000,
  },
});
