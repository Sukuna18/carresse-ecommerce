/**
 * Fin des tests e2e : supprime tout ce qu'ils ont créé (e-mails e2e+…@example.com)
 * dans la base du `.env` local.
 */
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

export default async function teardown() {
  try {
    process.loadEnvFile(".env");
  } catch {}
  const url = process.env.DATABASE_URL;
  if (!url) return;
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined }),
  });
  try {
    const where = { email: { startsWith: "e2e+" } };
    const orders = await prisma.order.findMany({ where, select: { id: true } });
    const ids = orders.map((o) => o.id);
    if (ids.length) {
      await prisma.auditLog.deleteMany({ where: { entite: "Order", entiteId: { in: ids } } });
      await prisma.order.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.abandonedCheckout.deleteMany({ where });
    await prisma.customerProfile.deleteMany({ where });
    await prisma.customerProfile.deleteMany({ where: { phone: { contains: "700000099" } } });
    console.log(`[e2e] nettoyage : ${ids.length} commande(s) de test supprimée(s)`);
  } finally {
    await prisma.$disconnect();
  }
}
