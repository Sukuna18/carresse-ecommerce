/**
 * Clé de signature des sessions (admin, client) et des liens partagés. En production, jamais de
 * valeur de secours : sans JWT_SECRET, tout refus plutôt qu'une clé connue de tous (qui
 * permettrait de fabriquer une session admin). Lue à l'appel, pas au chargement (le build n'a
 * pas la variable).
 */
export function jwtSecret(): string {
  const value = process.env.JWT_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET manquant");
  return "dev-only-secret-ne-pas-utiliser-en-production";
}

export function jwtKey(): Uint8Array {
  return new TextEncoder().encode(jwtSecret());
}
