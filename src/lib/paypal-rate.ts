/** PayPal n'a pas le franc CFA : le montant est payé en euros, à la parité fixe. */
export const XOF_PER_EUR = 655.957;

/** FCFA → euros (2 décimales), arrondi au centime supérieur : la boutique ne reçoit jamais moins. */
export function xofToEur(xof: number) {
  return (Math.ceil((xof / XOF_PER_EUR) * 100) / 100).toFixed(2);
}
