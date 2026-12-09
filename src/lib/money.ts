/**
 * Devise de la boutique : franc CFA (XOF), sans décimales.
 * Tous les montants affichés passent par `formatMoney`.
 */
export const CURRENCY_LABEL = "FCFA";

const numberFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function formatMoney(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return `${numberFormat.format(Number.isFinite(n) ? Math.round(n) : 0)} ${CURRENCY_LABEL}`;
}
