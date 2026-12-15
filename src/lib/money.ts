/**
 * Montants : en FCFA par défaut ; une commande en euros ou en dirhams passe sa devise
 * (`formatMoney(order.total, orderCurrency(order))`).
 */
import { formatAmount, type Currency } from "@/lib/currency";

export const CURRENCY_LABEL = "FCFA";

export function formatMoney(value: number | string | null | undefined, currency: Currency = "XOF"): string {
  return formatAmount(value, currency);
}
