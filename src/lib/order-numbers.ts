import { prisma } from "@/lib/prisma";

/**
 * Numéros de commande (#1, #2…) dans l'ordre des dates, une seule fois.
 *
 * La colonne `orders.number` est ajoutée par `prisma db push` à la mise en ligne : Postgres
 * remplit alors les commandes existantes dans l'ordre où elles sont rangées sur le disque,
 * pas forcément par date. Au premier démarrage qui suit, on les renumérote par date de
 * création (#1 = la plus ancienne) et le compteur repart après la dernière. Ensuite on n'y
 * touche plus jamais (une commande supprimée laisse un trou, comme partout).
 * Idempotent, sûr si deux démarrages se chevauchent (verrou sur la table).
 */
export async function ensureOrderNumbers(): Promise<boolean> {
  const settings = await prisma.shopSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  if (settings.orderNumbersAt) return false;
  return prisma.$transaction(
    async (tx) => {
      // Pendant ce temps, une nouvelle commande attend (quelques millisecondes).
      await tx.$executeRawUnsafe(`LOCK TABLE "orders" IN EXCLUSIVE MODE`);
      const again = await tx.shopSettings.findUnique({ where: { id: 1 }, select: { orderNumbersAt: true } });
      if (again?.orderNumbersAt) return false;
      await tx.$executeRawUnsafe(`
        UPDATE "orders" AS o SET "number" = r.rn
        FROM (SELECT "id", row_number() OVER (ORDER BY "createdAt", "id") AS rn FROM "orders") AS r
        WHERE o."id" = r."id" AND o."number" IS DISTINCT FROM r.rn`);
      // Prochaine commande : juste après la dernière.
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"orders"', 'number'), COALESCE((SELECT MAX("number") FROM "orders"), 0) + 1, false)`,
      );
      await tx.shopSettings.update({ where: { id: 1 }, data: { orderNumbersAt: new Date() } });
      return true;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}
