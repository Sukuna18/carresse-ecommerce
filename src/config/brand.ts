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
  name: "Caresse",
  /** Nom court sous l'icône de l'app (12 caractères max conseillés). */
  shortName: "Caresse",
  /** Logo texte : `wordmark` suivi d'un point de la couleur d'accent (« maboutique. »). */
  wordmark: "CARESSE",
  /** Afficher le point d'accent après le logo texte et le monogramme. */
  wordmarkDot: false,
  /**
   * Logo image (facultatif, null pour le logo texte). Fichiers PNG transparents d'une seule
   * couleur dans public/ : le site les teinte lui-même (doré, blanc sur fond sombre).
   */
  logo: { emblem: "/brand/emblem.png", wordmark: "/brand/wordmark.png" } as { emblem: string; wordmark: string } | null,
  /** Lettre(s) de l'icône d'app (« m. »). */
  monogram: "C",
  /** Accroche (page d'accueil, écran de lancement, partage). */
  tagline: "L’art de sublimer la féminité",
  /** Phrase sous le nom sur l'écran de lancement de l'app (iPhone/iPad) ; sinon l'accroche. */
  splashTagline: "Caresse, l’art de sublimer la féminité.",
  /** Description SEO par défaut. */
  description: "Caresse, l’art de sublimer la féminité : une beauté intime et sensorielle pour prendre soin de soi. Payez par Wave, PayPal ou à la livraison.",
  /** Présentation courte (pied de page). */
  about: "Caresse incarne une vision intime et sensorielle de la beauté, où chaque création est une invitation à prendre soin de soi, à révéler sa féminité et à savourer l’élégance dans ses moindres détails.",

  /**
   * Mentions légales imprimées en pied de facture, dans cet ordre. La ville n'est plus affichée
   * seule : la boutique livre au Sénégal comme à l'étranger.
   */
  legal: [
    { label: "Marque", value: "CARESSE" },
    { label: "Raison sociale", value: "AURA CARESSE SARLAU" },
    { label: "Siège social", value: "77, rue Mohamed Smiha, 8ème étage, Casablanca, Maroc" },
    { label: "RC Casablanca", value: "756861" },
    { label: "ICE", value: "004041057000068" },
    { label: "Identifiant fiscal", value: "74517345" },
    { label: "Taxe professionnelle", value: "32111807" },
    { label: "Capital social", value: "100 000 MAD" },
  ],
  locale: "fr_SN",
  /** Indicatif utilisé pour les numéros à 9 chiffres (WhatsApp). */
  phoneCountryCode: "221",
  /** WhatsApp de la boutique (remplaçable par NEXT_PUBLIC_SHOP_WHATSAPP). */
  whatsapp: "+221 78 660 44 67",
  /** Adresse publique par défaut (remplaçable par NEXT_PUBLIC_APP_URL). */
  defaultUrl: "https://auracaresse.com",

  /** Couleurs de la boutique (boutons, prix promo, badges…). */
  colors: {
    /** Couleur d'accent : vieux rose (boutons, éléments interactifs, promos). */
    accent: "#916477",
    accentDark: "#74505f",
    /** Rose poudré : couleur principale de la marque (fonds doux, badges). */
    accentSoft: "#f2dde2",
    /** Encre : brun profond (textes, boutons principaux, pied de page, icône d'app). */
    ink: "#453438",
    /** Fond des pages : blanc ivoire. */
    background: "#faf7f2",
    /** Doré champagne : logo, détails et finitions. */
    gold: "#b39772",
    /** Beige nude : sections secondaires. */
    nude: "#e8d9ce",
  },

  /**
   * Modules activables selon le métier du client.
   * importLogistics : import depuis l'étranger (poids des produits, transport au kilo,
   *   lots d'import groupés dans Admin → Logistique). Désactivé : ni poids ni lots.
   * currencySwitcher : affichage des prix en FCFA / € / DH (Maroc) selon le pays du visiteur.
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
