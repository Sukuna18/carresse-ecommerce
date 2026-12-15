/** PayPal n'a pas le franc CFA : le montant est payé en euros, à la parité fixe. */
export const XOF_PER_EUR = 655.957;

/** FCFA → euros (2 décimales), arrondi au centime supérieur : la boutique ne reçoit jamais moins. */
export function xofToEur(xof: number) {
  return (Math.ceil((xof / XOF_PER_EUR) * 100) / 100).toFixed(2);
}

/**
 * Montant PayPal (euros, 2 décimales) d'un total dans la devise de la commande : en euros tel quel
 * (au centime supérieur), en FCFA à la parité fixe, en dirhams via le taux du jour de la commande.
 */
export function paypalEurFor(total: number, currency: string | null | undefined, xofRate: number) {
  if (currency === "EUR") return (Math.ceil(total * 100 - 1e-9) / 100).toFixed(2);
  if (currency === "MAD") return xofToEur(total * (xofRate || 1));
  return xofToEur(total);
}
