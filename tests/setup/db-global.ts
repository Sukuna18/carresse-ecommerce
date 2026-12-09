/**
 * Tests d'intégration : le SQL du schéma Prisma actuel, généré une fois par
 * lancement et transmis à chaque fichier de test, qui le charge dans sa propre
 * base PostgreSQL en mémoire (PGlite). Jamais la base de production.
 */
import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

export function setup(project: TestProject) {
  const schemaSql = execFileSync(
    "npx",
    ["prisma", "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script"],
    // Fausse URL : prisma.config.ts lit DATABASE_URL, et la vraie ne doit jamais servir ici.
    { encoding: "utf8", env: { ...process.env, DATABASE_URL: "postgresql://test@localhost/test" }, stdio: ["ignore", "pipe", "ignore"] },
  );
  project.provide("schemaSql", schemaSql);
}

declare module "vitest" {
  export interface ProvidedContext {
    schemaSql: string;
  }
}
