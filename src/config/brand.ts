/**
 * ─── Marque de la boutique ─────────────────────────────────────────────
 * LE fichier à modifier pour chaque nouveau client (avec .env et l'admin).
 * Tout le site en dépend : en-tête, pied de page, factures, e-mails,
 * étiquettes, app installable (icônes, écrans de lancement), SEO.
 *
 * Après modification du nom, du logo ou des couleurs, régénérer les icônes :
 *   pnpm brand:assets
 *
 * Ce qui se règle ailleurs, sans toucher au code :
 *   - .env : domaine, base de données, clés Stripe, stockage, e-mails.
 *   - Admin → Réglages : liens Wave / Orange Money, livraison (zones, prix).
 */
export const BRAND = {
  /** Nom affiché partout (titre des pages, factures, app installée). */
  name: "Carresse",
  /** Nom court sous l'icône de l'app (12 caractères max conseillés). */
  shortName: "Carresse",
  /** Logo texte : `wordmark` suivi d'un point de la couleur d'accent (« maboutique. »). */
  wordmark: "carresse",
  /** Lettre(s) de l'icône d'app (« m. »). */
  monogram: "c",
  /** Accroche (page d'accueil, écran de lancement, partage). */
  tagline: "Parfums et senteurs, livrés chez vous",
  /** Description SEO par défaut. */
  description: "Parfums, eaux de parfum et senteurs : commandez en quelques clics, payez par Wave, Orange Money ou carte, livraison rapide.",
  /** Présentation courte (pied de page). */
  about: "Des parfums sélectionnés pour vous et livrés chez vous. Commandez en quelques clics, suivez votre colis en temps réel.",

  /** Ville et pays (factures, étiquettes, pied de page). */
  city: "Dakar, Sénégal",
  locale: "fr_SN",
  /** Indicatif utilisé pour les numéros à 9 chiffres (WhatsApp). */
  phoneCountryCode: "221",
  /** WhatsApp de la boutique (remplaçable par NEXT_PUBLIC_SHOP_WHATSAPP). */
  whatsapp: "+221 77 000 00 00",
  /** Adresse publique par défaut (remplaçable par NEXT_PUBLIC_APP_URL). */
  defaultUrl: "https://example.com",

  /** Couleurs de la boutique (boutons, prix promo, badges…). */
  colors: {
    /** Couleur d'accent (logo, promos, boutons secondaires). */
    accent: "#e8432e",
    accentDark: "#c9331f",
    accentSoft: "#fdece9",
    /** Encre : textes, boutons principaux, pied de page, icône d'app. */
    ink: "#111111",
    /** Fond des pages. */
    background: "#f5f5f3",
  },

  /**
   * Modules activables selon le métier du client.
   * importLogistics : import depuis l'étranger (poids des produits, transport au kilo,
   *   lots d'import groupés dans Admin → Logistique). Désactivé : ni poids ni lots.
   * currencySwitcher : affichage des prix en FCFA / € / $ selon le pays du visiteur.
   */
  modules: {
    importLogistics: false,
    currencySwitcher: true,
  },

  /** Arguments affichés en bas de page (icônes : truck, wallet, shield, chat). */
  trust: [
    { icon: "truck", title: "Livraison suivie", text: "Suivi de commande en temps réel" },
    { icon: "wallet", title: "Wave & Orange Money", text: "Payez depuis votre téléphone" },
    { icon: "shield", title: "Paiement sécurisé", text: "Carte bancaire acceptée" },
    { icon: "chat", title: "Service client", text: "WhatsApp" },
  ],
} as const;

export type Brand = typeof BRAND;
