/**
 * Crée (ou réinitialise) un compte admin. Lancé dans l'image Docker, sur le serveur :
 *   docker run --rm --network host --env-file /srv/shop/shop.env -w /migrate <image> \
 *     node create-admin.mjs "admin@boutique.com" "MotDePasse" "Prénom"
 */
import pg from "pg";
import bcrypt from "bcryptjs";

const [email, password, prenom = "Admin"] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error("Usage : node create-admin.mjs <email> <mot de passe (8 caractères min.)> [prénom]");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const hash = await bcrypt.hash(password, 12);
await client.query(
  `INSERT INTO users (email, password, nom, prenom, role, actif, "createdAt", "updatedAt")
   VALUES ($1, $2, '', $3, 'ADMIN', true, now(), now())
   ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, role = 'ADMIN', actif = true, "updatedAt" = now()`,
  [email.trim().toLowerCase(), hash, prenom],
);
await client.end();
console.log(`Compte admin prêt : ${email.trim().toLowerCase()}`);
