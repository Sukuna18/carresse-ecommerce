/**
 * Préparation de chaque fichier de test d'intégration :
 *  - `@/lib/prisma` pointe sur la base jetable en mémoire de ce fichier, et
 *    chaque test part de tables vides ;
 *  - ce qui n'existe que dans un serveur Next.js en marche est remplacé
 *    (`after()`, cookies), ainsi que les services extérieurs (stockage d'images,
 *    e-mails, push) : voir tests/helpers.ts pour les piloter et les inspecter.
 */
import { afterAll, beforeEach, inject, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient } from "@prisma/client";
import { resetTestState, testState } from "../helpers";

// La base PostgreSQL en mémoire de ce fichier, avec le vrai schéma.
const pglite = await PGlite.create();
await pglite.exec(inject("schemaSql"));
export const testPrisma = new PrismaClient({ adapter: new PrismaPGlite(pglite) });

vi.mock("@/lib/prisma", () => ({ prisma: testPrisma }));

// `after()` lance le travail tout de suite ; les tests l'attendent avec flushAfter().
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (task: Promise<unknown> | (() => unknown)) => {
      testState.afterTasks.push(Promise.resolve().then(() => (typeof task === "function" ? task() : task)));
    },
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (testState.cookies.has(name) ? { name, value: testState.cookies.get(name)! } : undefined),
    getAll: () => [...testState.cookies].map(([name, value]) => ({ name, value })),
    has: (name: string) => testState.cookies.has(name),
    set: (name: string, value: string) => void testState.cookies.set(name, value),
    delete: (name: string) => void testState.cookies.delete(name),
  }),
  headers: async () => new Headers(),
}));

// Stockage d'images : rien ne quitte la machine, les envois sont notés.
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string, body: unknown) => {
    const url = `https://teststore.public.blob.vercel-storage.com/${pathname}`;
    testState.uploads.push({ pathname, url, body });
    return { url, pathname, downloadUrl: url, contentType: "application/octet-stream" };
  }),
}));

// E-mails : notés au lieu d'être envoyés.
vi.mock("@/lib/email", () => ({
  emailConfigured: () => testState.emailConfigured,
  sendEmail: vi.fn(async (input: { to: string; subject: string; html?: string; text?: string }) => {
    testState.emails.push(input);
    return { ok: true, id: `email_${testState.emails.length}` };
  }),
}));

// Notifications push : notées au lieu d'être envoyées.
vi.mock("@/lib/web-push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/web-push")>();
  return {
    ...actual,
    broadcastPush: vi.fn(async (subscriptions: unknown[], payload: unknown) => {
      testState.pushes.push({ count: subscriptions.length, payload });
      return { delivered: subscriptions.length, failed: 0, goneIds: [] };
    }),
  };
});

// Tables vidées avant chaque test (ordre libre grâce à CASCADE).
const tables = await pglite.query<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
const truncate = `TRUNCATE ${tables.rows.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`;

beforeEach(async () => {
  (await import("@/lib/rate-limit")).resetLimits();
  resetTestState();
  await pglite.exec(truncate);
});

afterAll(async () => {
  await testPrisma.$disconnect();
  await pglite.close();
});
