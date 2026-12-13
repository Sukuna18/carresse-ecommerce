import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Compte inconnu : on compare quand même le mot de passe à un hash bidon, pour répondre dans le
 * même temps qu'avec un vrai compte. Sinon la vitesse de la réponse dirait quels e-mails existent
 * (comme jamal_nadir).
 */
let dummy: Promise<string> | undefined;

export async function burnPasswordCheck(password: string) {
  dummy ??= bcrypt.hash(randomBytes(16).toString("hex"), 10);
  await bcrypt.compare(password, await dummy);
}
