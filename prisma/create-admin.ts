import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🧹 Suppression des utilisateurs existants...");
  await prisma.user.deleteMany({});

  const hashedPassword = await bcrypt.hash("Admin2026!", 12);

  const admin = await prisma.user.create({
    data: {
      email: "admin@eshop.com",
      password: hashedPassword,
      nom: "Admin",
      prenom: "Super",
      role: "ADMIN",
    },
  });

  console.log("\n🎉 Admin créé :");
  console.log(`   ID    : ${admin.id}`);
  console.log(`   Email : ${admin.email}`);
  console.log(`   Mot de passe : Admin2026!`);
}

main()
  .catch(console.error)
  .finally(async () => { await prisma.$disconnect(); });