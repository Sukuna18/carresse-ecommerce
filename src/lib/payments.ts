/**
 * Moyens de paiement de la boutique. Tout se paie en ligne :
 *  - mobile money « manuel » (Wave, Orange Money) : le client paie dans son app via
 *    le lien / numéro marchand, envoie la capture du reçu, l'admin valide ;
 *  - carte bancaire (Stripe), si les clés Stripe sont dans .env ;
 *  - PayPal (compte PayPal, payé en euros, frais réglables), si les clés PayPal sont dans .env ;
 *  - paiement à la livraison (« cash ») : le livreur encaisse, l'admin marque la commande payée.
 * Chaque moyen n'apparaît au checkout que s'il est configuré (Admin → Réglages).
 */
export type ManualMethod = "wave" | "orange_money";
export type PaymentMethod = ManualMethod | "card" | "paypal" | "cash";
export const MANUAL_METHODS: ManualMethod[] = ["wave", "orange_money"];

export const PAYMENT_LABELS: Record<string, string> = {
  wave: "Wave",
  orange_money: "Orange Money",
  card: "Carte bancaire",
  paypal: "PayPal",
  cash: "Paiement à la livraison",
};

/** Couleurs et logo de chaque app de mobile money (fenêtre de paiement, boutons). */
export const MANUAL_THEME: Record<ManualMethod, { color: string; dark: string; soft: string; logo: string; app: string }> = {
  wave: { color: "#1DC8F2", dark: "#0a9cc4", soft: "#E8F9FE", logo: "/assets/payments/wave.png", app: "Wave" },
  orange_money: { color: "#FF7900", dark: "#C75E00", soft: "#FFF1E5", logo: "/assets/payments/orange-money.svg", app: "Orange Money / Max it" },
};

export function isManualMethod(value: unknown): value is ManualMethod {
  return value === "wave" || value === "orange_money";
}

/** Coordonnées marchandes (réglages admin). */
export type PaymentSettings = {
  waveUrl: string | null;
  orangeMoneyUrl: string | null;
  orangeMoneyNumber: string | null;
  /** Orange Money par PI-SPI : alias du compte (à copier) et image du QR code (à scanner). */
  orangeMoneyAlias?: string | null;
  orangeMoneyQr?: string | null;
  /** Paiement à la livraison proposé (Admin → Réglages). */
  cashOnDelivery?: boolean;
};

export type ManualPaymentInfo = {
  method: ManualMethod;
  /** Lien qui ouvre l'app (montant pré-rempli pour Wave). */
  link: string | null;
  /** Numéro / code marchand à saisir dans l'app (Orange Money). */
  number: string | null;
  /** Alias PI-SPI à copier dans Max it ou une autre app reliée à PI-SPI (Orange Money). */
  alias?: string | null;
  /** Image du QR code PI-SPI (Orange Money). */
  qr?: string | null;
};

/** Ce que le client utilise pour payer avec ce moyen ; null s'il n'est pas configuré. */
export function manualPaymentInfo(settings: PaymentSettings, method: ManualMethod, amount: number): ManualPaymentInfo | null {
  if (method === "wave") {
    const url = settings.waveUrl?.trim();
    if (!url) return null;
    // Wave accepte ?amount= : le montant exact est pré-rempli.
    return { method, link: `${url}${url.includes("?") ? "&" : "?"}amount=${Math.round(amount)}`, number: null };
  }
  const url = settings.orangeMoneyUrl?.trim() || null;
  const number = settings.orangeMoneyNumber?.trim() || null;
  const alias = settings.orangeMoneyAlias?.trim() || null;
  const qr = settings.orangeMoneyQr?.trim() || null;
  if (!url && !number && !alias && !qr) return null;
  return { method, link: url, number, alias, qr };
}

/** Moyens proposés au checkout, dans l'ordre d'affichage. */
export function enabledMethods(settings: PaymentSettings, cardEnabled: boolean, paypalEnabled = false): PaymentMethod[] {
  const methods: PaymentMethod[] = MANUAL_METHODS.filter((m) => manualPaymentInfo(settings, m, 0) != null);
  if (cardEnabled) methods.push("card");
  if (paypalEnabled) methods.push("paypal");
  if (settings.cashOnDelivery) methods.push("cash");
  return methods;
}

/**
 * Moyens possibles pour une commande dans cette devise : Wave, Orange Money et la carte encaissent
 * en FCFA ; en dirhams, restent PayPal (payé en euros) et le paiement à la livraison ; en euros,
 * PayPal seulement (pas de paiement à la livraison, choix de la cliente).
 */
export function methodsForCurrency(methods: PaymentMethod[], currency: string): PaymentMethod[] {
  if (currency === "XOF") return methods;
  return methods.filter((m) => m === "paypal" || (m === "cash" && currency === "MAD"));
}
