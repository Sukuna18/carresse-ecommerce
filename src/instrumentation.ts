/**
 * Au démarrage du serveur (pas au build) : numéros de commande remis dans l'ordre des dates,
 * une seule fois après l'ajout de la colonne (voir src/lib/order-numbers.ts).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    const { ensureOrderNumbers } = await import("@/lib/order-numbers");
    if (await ensureOrderNumbers()) console.log("[order-numbers] commandes numérotées par date");
  } catch (error) {
    // Jamais bloquant : le site démarre quand même, et réessaiera au prochain démarrage.
    console.error("[order-numbers]", error);
  }
}
