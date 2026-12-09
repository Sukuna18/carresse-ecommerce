import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  ssl: process.env.DATABASE_URL?.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const collections = await prisma.collection.findMany();
  const products = await prisma.product.findMany();

  for (const c of collections) {
    const matched = products.filter((p) => {
      if (c.slug === "nouveautes") return p.isNew;
      if (c.slug === "best-sellers") return p.isBestSeller;
      if (c.slug === "promos") return p.compareAt !== null;
      if (c.productCategory) return p.category === c.productCategory;
      return false;
    });

    if (matched.length === 0) {
      console.log(`  ${c.slug} (${c.name}) : 0 produit lié`);
      continue;
    }

    await prisma.collection.update({
      where: { id: c.id },
      data: { products: { connect: matched.map((p) => ({ id: p.id })) } },
    });
    console.log(`  ${c.slug} (${c.name}) : ${matched.length} produit(s) lié(s)`);
  }

  console.log("✅ Backfill terminé.");
}

main()
  .catch((e) => {
    console.error("❌", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
