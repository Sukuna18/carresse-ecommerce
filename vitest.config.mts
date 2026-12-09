import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Deux sortes de tests (comme nadirbeauty) :
 *  - unitaires     `src/**\/*.test.ts`      logique pure, sans base de données ;
 *  - intégration   `src/**\/*.int.test.ts`  routes API et SQL sur une base PostgreSQL
 *                  jetable en mémoire (PGlite) avec le vrai schéma — jamais la base de prod.
 *   pnpm test            → tout, une fois
 *   pnpm test:watch      → relance à chaque sauvegarde
 *   pnpm test:coverage   → + rapport de ce qui est (ou pas) testé
 */
const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
// Secrets fixes : liens signés et chiffrement reproductibles, jamais les vrais.
const env = {
  JWT_SECRET: "test-secret-test-secret-test-secret",
  BLOB_READ_WRITE_TOKEN: "",
  UPLOAD_DIR: "/tmp/ecommerce-starter-test-uploads",
  RESEND_API_KEY: "",
  MAIL_FROM: "",
  ADMIN_ALERT_EMAIL: "",
  VAPID_PUBLIC_KEY: "",
  VAPID_PRIVATE_KEY: "",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  STRIPE_PUBLISHABLE_KEY: "",
  NEXT_PUBLIC_APP_URL: "https://test.local",
  DATABASE_URL: "postgresql://never-used@127.0.0.1:1/none",
};

export default defineConfig({
  resolve: { alias },
  test: {
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/app/api/**"],
      exclude: ["**/*.test.ts"],
      reporter: ["text-summary", "html"],
    },
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.int.test.ts"],
          env,
          restoreMocks: true,
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          environment: "node",
          include: ["src/**/*.int.test.ts"],
          globalSetup: ["tests/setup/db-global.ts"],
          setupFiles: ["tests/setup/db.ts"],
          env,
          restoreMocks: true,
          testTimeout: 20000,
          hookTimeout: 60000,
        },
      },
    ],
  },
});
