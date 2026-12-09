/**
 * Alertes de livraison / paiement signalées par l'admin sur une commande.
 * Le client les voit sur sa page de suivi et les reçoit par e-mail (si l'envoi est configuré).
 * Logique pure, partagée par l'admin, l'API et la vitrine.
 */
export const ORDER_ALERTS = ["delay", "unreachable", "wrong_phone", "payment_missing"] as const;
export type OrderAlert = (typeof ORDER_ALERTS)[number];

export function isOrderAlert(value: unknown): value is OrderAlert {
  return typeof value === "string" && (ORDER_ALERTS as readonly string[]).includes(value);
}

/** Libellés côté admin. */
export const ORDER_ALERT_LABELS: Record<OrderAlert, string> = {
  delay: "Livraison retardée",
  unreachable: "Client injoignable",
  wrong_phone: "Numéro incorrect",
  payment_missing: "Paiement non reçu",
};

export const ORDER_ALERT_ICONS: Record<OrderAlert, string> = {
  delay: "⏳",
  unreachable: "📵",
  wrong_phone: "☎️",
  payment_missing: "💸",
};

/** Ce que voit le client sur sa page de suivi. */
export const ORDER_ALERT_CUSTOMER: Record<OrderAlert, { title: string; text: string }> = {
  delay: {
    title: "Votre livraison prend un peu de retard",
    text: "Nous faisons le nécessaire pour vous livrer au plus vite. Merci pour votre patience.",
  },
  unreachable: {
    title: "Le livreur n'arrive pas à vous joindre",
    text: "Contactez-nous sur WhatsApp pour convenir de la livraison.",
  },
  wrong_phone: {
    title: "Votre numéro de téléphone semble incorrect",
    text: "Envoyez-nous votre bon numéro sur WhatsApp pour que le livreur puisse vous joindre.",
  },
  payment_missing: {
    title: "Paiement non reçu",
    text: "Nous n'avons pas trouvé votre paiement. Vérifiez votre reçu puis renvoyez la capture depuis cette page ou sur WhatsApp.",
  },
};

/** Incidents comptés sur la fiche client (à vérifier avant d'expédier). */
export const INCIDENT_ALERTS: OrderAlert[] = ["unreachable", "wrong_phone"];

/** Message WhatsApp prêt à envoyer au client pour une alerte. */
/** `reference` : le numéro lisible de la commande (« #27 », voir orderLabel). */
export function alertWhatsAppText(alert: OrderAlert, reference: string, prenom: string, message?: string | null) {
  const hello = `Bonjour ${prenom}`.trim();
  const extra = message?.trim() ? `\n${message.trim()}` : "";
  switch (alert) {
    case "delay":
      return `${hello}, votre commande ${reference} prend un peu de retard, désolé pour l'attente.${extra}`;
    case "unreachable":
      return `${hello}, notre livreur n'arrive pas à vous joindre pour la commande ${reference}. Quand peut-il vous appeler ?${extra}`;
    case "wrong_phone":
      return `${hello}, le numéro donné pour la commande ${reference} semble incorrect. Pouvez-vous nous envoyer le bon numéro ?${extra}`;
    case "payment_missing":
      return `${hello}, nous n'avons pas encore reçu le paiement de la commande ${reference}. Pouvez-vous vérifier et nous renvoyer la capture du reçu ?${extra}`;
  }
}
