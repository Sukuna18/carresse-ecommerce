/**
 * Numéro de commande lisible, comme nadirbeauty : « #27 ». C'est lui qu'on montre partout
 * (admin, e-mails, factures, WhatsApp, étiquettes). La référence (« CMD-… ») reste celle des
 * liens et des liens signés : elle n'est pas devinable, le numéro si.
 * Sans numéro (ancienne donnée gardée sur un téléphone…), on affiche la référence.
 */
export function orderLabel(order: { number?: number | null; reference: string }) {
  return order.number ? `#${order.number}` : order.reference;
}

/** Pour un nom de fichier (« facture-27.pdf ») : le numéro sans « # ». */
export function orderFileId(order: { number?: number | null; reference: string }) {
  return order.number ? String(order.number) : order.reference;
}

/** Recherche : « 27 » ou « #27 » retrouve la commande n° 27. */
export function matchesOrderNumber(order: { number?: number | null }, query: string) {
  const digits = query.trim().replace(/^#/, "");
  return /^\d+$/.test(digits) && order.number != null && String(order.number) === digits;
}
