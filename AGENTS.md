# AGENTS.md — guide pour les IA (Claude, Cursor, Copilot, Codex…)

This guide is for any AI that works on this repository. Read it before you change anything. It
is written in French, the project's language.

## 1. Ce qu'est ce dépôt

C'est une **boutique en ligne en marque blanche**, pensée pour le Sénégal et l'Afrique de l'Ouest :
montants en FCFA, paiement mobile money, commandes souvent suivies sur WhatsApp.

- **Le modèle** (`ecommerce-starter`) reste **générique**. On n'y met jamais rien de propre à un
  client.
- **Chaque client a son propre dépôt**, créé à partir du modèle (« Use this template »). Dans ce
  dépôt, on adapte librement : textes, design, fonctionnalités en plus ou en moins.
- Pour savoir dans lequel des deux tu travailles : `src/config/brand.ts` contient encore
  « Ma Boutique » → c'est le modèle.

Langue : **français** partout (interface, messages d'erreur, commentaires, commits). Le tutoiement
n'est pas utilisé côté client : on vouvoie.

## 2. Pile technique

| Domaine | Choix |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript strict |
| Base | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`), schéma dans `prisma/schema.prisma`, synchronisé par `prisma db push` (pas de migrations) |
| Données côté client | TanStack React Query via les hooks maison de `src/hooks/useApi.ts` |
| HTTP | `myAxios` (admin, JWT en cookie `auth_token`), `customerAxios` (boutique, cookie `customer_token`), base `/api` |
| État global | Zustand (`src/store/` : panier, auth admin, client, favoris, devise) |
| Formulaires | react-hook-form + zod |
| UI | Tailwind v4, composants shadcn (`src/common/components/ui`), icônes lucide |
| Paiement carte | Stripe (Payment Element), activé seulement si les clés sont présentes |
| E-mails | Resend (facultatif) |
| Fichiers | Disque du serveur (`UPLOAD_DIR`), ou Vercel Blob si `BLOB_READ_WRITE_TOKEN` est défini |
| Tests | Vitest (unitaires + intégration sur PGlite), Playwright (bout en bout) |
| Déploiement | Image Docker → GHCR via GitHub Actions → VPS qui se met à jour tout seul |

Gestionnaire de paquets : **pnpm**. N'utilise ni npm ni yarn pour installer.

## 3. Architecture des dossiers

```
src/
  config/brand.ts        ← IDENTITÉ DU CLIENT (nom, couleurs, WhatsApp, textes, modules)
  app/
    (shop)/              ← boutique : accueil, produits, collections, panier, checkout, commande/[ref], compte
    (main-screen)/admin/ ← admin : dashboard, commandes, produits, collections, promos, avis, clients,
                           paniers abandonnés, notifications, logistique, hero/spotlight, réglages
    (full-screen)/       ← connexion admin
    api/                 ← routes API (admin protégées par JWT)
    api/storefront/      ← API publique de la boutique (GET publics ; POST contrôlés route par route)
    files/[...path]/     ← sert les photos stockées sur le disque (/files/uploads/…)
    manifest.ts, admin.webmanifest/  ← PWA boutique / admin, générées depuis BRAND
  common/components/
    shop/                ← composants boutique (CheckoutContent, ManualPayment, ShopHeader…)
    admin/               ← kit admin (kit.tsx), ImageUploader, OrderAlerts
    ui/                  ← shadcn
  hooks/useApi.ts        ← useFetch / useFetchOne / useMutationApi
  lib/                   ← logique métier côté serveur + fonctions pures testées
  store/                 ← stores Zustand
  proxy.ts               ← garde des routes (/admin et /api) — équivalent du middleware
prisma/                  ← schéma, seed (produits de démo), create-admin
scripts/                 ← brand:assets, create-admin.mjs (serveur), vps/ (installation et mises à jour)
tests/                   ← factories, helpers, setup (PGlite + mocks)
e2e/                     ← Playwright
```

## 4. Les conventions à respecter

### Appels API côté client : toujours les hooks maison

```ts
import { useFetch, useFetchOne, useMutationApi } from "@/hooks/useApi";

const { data } = useFetch<Product>("products", "/products?page=1");   // liste normalisée {results, total_elements…}
const { data: order } = useFetchOne<Order>("order", `/orders/${id}`);
const save = useMutationApi<Réponse, Corps>("/settings", "PATCH", { onSuccess: () => … });
save.mutate(body);
```

- N'ajoute **pas** de `fetch()` brut, ni de nouvelle instance axios, ni SWR.
- Une liste renvoyée par l'API suit le format
  `{ results, total_elements, total_pages, page_number, page_size, has_next }`.
- Après une mutation, invalide la clé React Query concernée.

### Routes API

- Protège les routes admin avec `verifyAuth(req)` (`src/lib/auth.ts`). Pour les routes
  `/api/storefront/*`, le GET est public : vérifie toi-même tout POST, PATCH ou DELETE.
- Valide les entrées avec **zod**. Renvoie les erreurs sous la forme `{ message }` en français,
  avec le bon code (400, 401, 404…).
- **Le serveur recalcule toujours les prix**, frais de livraison et remises compris. Il ne fait
  jamais confiance au prix envoyé par le navigateur.
- Lis les réglages avec `getShopSettings()` (`src/lib/shop-settings.ts`). Ne les relis jamais
  directement dans Prisma depuis une page.

### Marque blanche : ne jamais coder un client en dur

- Pas de nom de boutique, de couleur hexadécimale, de numéro ni de domaine en dur : tout passe
  par `BRAND` (`src/config/brand.ts`).
- Les couleurs passent par les classes Tailwind `shop-accent`, `shop-accent-dark`,
  `shop-accent-soft`, `shop-ink` et `bg-background`. Ce sont des variables CSS injectées sur
  `<html>` depuis BRAND.
- Après une modification de `brand.ts` (nom, monogramme, couleurs), lance `pnpm brand:assets`.
  Cela régénère les icônes, le favicon, les écrans de lancement iOS et `offline.html`.
- Les fonctions optionnelles passent par `BRAND.modules` :
  - `importLogistics` : livraison au poids, lots d'import, poids des produits ;
  - `currencySwitcher` : affichage en EUR / DH (dirham, Maroc) ; taux du dirham dans Admin → Réglages.

### Paiements (`src/lib/payments.ts`)

- **Wave** et **Orange Money** sont **manuels** :
  1. Le client paie dans son app : lien marchand Wave avec `?amount=`, ou numéro / lien Orange
     Money.
  2. Il envoie la capture du reçu, qui est stockée chiffrée.
  3. L'admin valide.
  Les réglages se font dans Admin → Réglages. Orange Money peut aussi se payer par **PI-SPI**
  (comme nadirbeauty) : alias à copier et QR code à scanner (`orangeMoneyAlias`, `orangeMoneyQr`),
  avec le rappel « avec frais » dans Max it.
- La **carte (Stripe)** s'affiche uniquement quand `STRIPE_SECRET_KEY` et
  `STRIPE_PUBLISHABLE_KEY` sont définies. Le webhook confirme le paiement.
- **PayPal** (`src/lib/paypal.ts`, repris de nadirbeauty) s'affiche quand `PAYPAL_CLIENT_ID` et
  `PAYPAL_CLIENT_SECRET` sont définies (`PAYPAL_ENV=live` pour les vrais paiements). Le client part
  payer sur PayPal (avec un compte PayPal : pour un vendeur au Sénégal, PayPal n'accepte pas la carte sans compte) **en euros** au taux fixe 655,957, revient sur `/paypal/retour`,
  et le serveur encaisse puis vérifie référence et montant avant de passer la commande payée.
  `PAYPAL_WEBHOOK_ID` (facultatif) active la notification de secours `/api/storefront/paypal/webhook`.
- **Devises (propre à Caresse)** : chaque produit a son prix en FCFA et, facultatifs, `priceMad` / `priceEur`
  saisis dans l'admin, avec leurs prix barrés `compareAtMad` / `compareAtEur` (vides : convertis depuis le FCFA
  et arrondis, prix barré à la même remise ; `productPriceIn()`, `src/lib/currency.ts`).
  La commande est passée, enregistrée et payée **dans la devise du client** (`Order.currency`) ; `Order.xofRate`
  garde le taux du jour pour ramener ventes, clients et export en FCFA (`toXof()`). En DH : PayPal et
  paiement à la livraison ; en € : PayPal seulement (`methodsForCurrency()`) ; Wave, Orange Money et carte restent en FCFA.
  Montants d'une commande : `formatAmount(v, orderCurrency(order))`, jamais « FCFA » en dur.
- `enabledMethods()` décide de ce qui est proposé. La route de commande refuse tout moyen non
  activé.
- **Paiement à la livraison** (`cash`, propre à Caresse, à la demande de la cliente — le modèle ne l'a
  pas) : activable dans Admin → Réglages (`ShopSettings.cashOnDelivery`, actif par défaut). Sans
  frais ; le livreur encaisse, puis l'admin marque la commande payée (facture envoyée à ce moment-là).

### Livraison (`src/lib/delivery.ts`)

Trois modes, réglés dans Admin → Réglages (`ShopSettings.deliveryMode`) :

- `zones` : prix fixe par zone, ajouté au total.
- `whatsapp` : le client choisit sa zone, le site encaisse **seulement les produits**
  (`shipping = 0`). Le prix se règle sur WhatsApp, puis l'admin « marque la livraison payée »
  avec le montant.
- `per_kg` : Express / Fret au poids. Ce mode n'existe que si `BRAND.modules.importLogistics`
  est actif ; sinon, on revient aux zones.

- `courier` (**propre à Caresse**, choisi par la cliente) : la boutique ne gère plus le prix de la
  livraison. Le client choisit « J'envoie mon livreur » (pas d'adresse demandée ; la commande porte
  « Récupérée par le livreur du client ») ou « La boutique m'envoie un livreur » (adresse demandée,
  prix vu directement avec le livreur), ou, pour l'étranger, « Envoi par GP (international) » (adresse
  et **pays** demandés, prix du transport vu avec le GP ; comme nadirbeauty mais **sans frais** : « J'ai déjà
  mon GP » (numéro obligatoire, vérifié) ou « Trouvez-moi un GP » (la boutique écrit au client puis enregistre
  le GP et le prix convenu sur la fiche commande, `src/lib/gp.ts`, `gp-block.tsx`). Aucun prix affiché, `shipping = 0`, pas de « livraison payée »
  côté admin. `courierChoice()` reconnaît ces commandes d'après `Order.livraison`.

`quoteDelivery()` est la seule source du prix de livraison.

### Sécurité des connexions (comme jamal_nadir)

- **Connexion admin en deux étapes** (`src/lib/admin-otp.ts`) : après le mot de passe, un code à
  6 chiffres part par e-mail (10 minutes, 5 essais, gardé haché). « Se souvenir de cet appareil »
  pose un cookie signé de 30 jours qui évite le code sur cet appareil. Active seulement si l'envoi
  d'e-mails est configuré (sinon, mot de passe seul). Destinataire : voir `.env.example`.
- **Sessions annulables** (`src/lib/sessions.ts`) : le jeton (cookie httpOnly) porte un `sid` qui doit
  exister en base. Déconnexion ou changement de mot de passe = session supprimée.
- **Limites d'essais** (`src/lib/rate-limit.ts`) : au Sénégal, presque tous les clients Orange ont la
  **même adresse IP**. On bloque l'appareil (e-mail + IP) ou le numéro de téléphone, jamais un compte
  partout ni une IP avec une limite basse.
- **Mots de passe** : l'admin change le sien dans Admin → Mot de passe (menu ; 12 caractères min.,
  ses autres appareils déconnectés). Côté client, « Mot de passe oublié ? » sous la connexion envoie un
  lien d'une heure, à usage unique (`src/lib/password-reset.ts`, page `/compte/nouveau-mot-de-passe`) ;
  même réponse que le compte existe ou non ; toutes les sessions du compte sont fermées après le
  changement. Il faut l'envoi d'e-mails configuré. Créer un autre admin : `create-admin.mjs` sur le
  serveur ; s'il n'est pas `ADMIN_EMAIL`, il reçoit son code de connexion dans sa propre boîte.

### Commandes côté admin (`src/lib/order-admin.ts`, comme nadirbeauty)

- **Une seule fonction, `applyOrderAction()`**, pour la fiche et les actions groupées : payée /
  non payée / en livraison / livrée / non livrée / annuler (code promo libéré) / rétablir /
  archiver / alertes client (retard, injoignable, mauvais numéro, paiement non reçu). Chaque
  changement est gardé en base (double clic, deux admins). « Payée » envoie la facture
  (`sendInvoiceAfterPayment`) : ne l'appelle nulle part ailleurs côté admin.
- Les prix d'une commande viennent de `priceOrderItems()` (`src/lib/order-pricing.ts`), pour la
  vitrine comme pour « Nouvelle commande » (`/api/orders/new`). Livraison via `quoteDelivery()`,
  frais PayPal via `paymentFeeFor()` — jamais sur une commande saisie « déjà payée ».
- Alertes : visibles sur le suivi du client, envoyées par e-mail si l'envoi est configuré
  (`src/lib/order-alert-email.ts`). Export CSV : `/api/orders/export`.
- Pas de scan d'étiquette ni de QR code sur les étiquettes (choix du client).

### Fichiers (`src/lib/storage.ts`)

- Utilise `storeFile(key, data, contentType, "public" | "private")`. Le résultat vaut
  `/files/uploads/…` pour un fichier public, `local:proofs/…` pour un fichier privé, ou une URL
  Blob.
- Les reçus de paiement sont **privés et chiffrés**. Ils ne passent jamais par une URL publique.
- Vidéos de bannière (`src/lib/banner-video.ts`, `/api/upload/video`) : sur Vercel, le navigateur
  les envoie **directement dans Vercel Blob** (une requête vers les fonctions est limitée à 4,5 Mo) ;
  sans Blob, elles sont stockées sur le disque et servies par `/files/videos/…` (requêtes Range
  gérées pour Safari). La couverture est tirée de la première image, dans le navigateur. Le haut
  de l'accueil affiche les photos qui défilent ou une vidéo selon `ShopSettings.heroMode`.

### UI et UX

- On conçoit **pour le mobile d'abord** : la plupart des clients achètent sur téléphone.
- Les champs de saisie font au moins 16 px, sinon iOS zoome (un test e2e le vérifie).
- Chaque page s'ouvre en haut, sauf au retour arrière (`ScrollToTop`).
- La PWA doit rester installable : manifest, `sw.js`, bannière d'installation, écrans de
  lancement iOS.
- Téléphones (comme nadirbeauty) : champ `PhoneInput` (drapeau, indicatif, liste des pays avec
  recherche, mise en forme pendant la saisie). Le numéro est contrôlé pour son pays
  (`libphonenumber-js`, `src/lib/phone.ts`) dans le navigateur **et** sur le serveur, puis enregistré
  au format international (`+221771234567`) ; `formatPhone()` pour l'afficher. Drapeaux : `public/flags`.
- Ventes, « Total payé » d'un client et VIP : **seulement les commandes payées** (date du paiement), jamais
  une commande passée mais pas encore payée.
- Facture PDF : mentions légales de la société (`BRAND.legal`, 4 lignes) fixées en bas de chaque page. Pas de ville seule
  (la boutique vend au Sénégal comme à l'étranger), et jamais le mot « Maison » (la cliente ne l'aime pas).
- Montants : utilise `formatMoney()` (`src/lib/money.ts`), qui affiche par exemple « 12 500 FCFA ».
- Commandes : on montre le **numéro lisible** « #27 » (`orderLabel()`, `src/lib/order-label.ts`)
  partout où une personne voit la commande (admin, e-mails, facture, WhatsApp, notifications,
  suivi, étiquettes, export « N° »). La `reference` (« CMD-… », non devinable) reste pour les URL,
  les liens signés et les métadonnées de paiement. La recherche admin trouve « 27 » et « #27 ».

## 5. Commandes

```bash
pnpm dev                 # développement (base du .env)
pnpm db:push             # applique prisma/schema.prisma à la base
pnpm db:seed             # produits, collections et visuels de démo
pnpm create-admin        # admin local (admin@eshop.com / Admin2026!) — local uniquement
pnpm brand:assets        # icônes, favicon, écrans iOS depuis brand.ts
pnpm check-types         # TypeScript
pnpm lint
pnpm test                # unitaires + intégration (aucune base à installer : PGlite en mémoire)
pnpm build && pnpm test:e2e   # bout en bout (base du .env, Wave renseigné dans Réglages)
```

## 6. Tests : obligatoires

Toute modification de logique s'accompagne de tests. Avant de dire « terminé », lance au minimum
`pnpm check-types`, `pnpm lint` et `pnpm test`. Si tu touches au parcours d'achat ou à l'interface,
lance aussi le build et l'e2e.

- **Unitaires** `src/**/*.test.ts` : fonctions pures de `src/lib`, sans base de données.
- **Intégration** `src/**/*.int.test.ts` : on appelle directement les handlers de route, sur une
  base PGlite jetable qui utilise le vrai schéma.
  - `tests/factories.ts` fournit `createProduct`, `setShopSettings` (zones et Wave par défaut)
    et `orderBody`.
  - `tests/helpers.ts` fournit `jsonRequest`, `formRequest`, `readJson`, `params`, `flushAfter`
    et `testState`. `testState` enregistre les e-mails et les notifications push au lieu de les
    envoyer.
  - Stripe, Resend, web-push et Blob sont simulés dans `tests/setup/db.ts`. Aucun appel réseau
    réel.
- **E2E** `e2e/*.spec.ts` : achat complet sans compte, pages (404, SEO, zoom), connexion admin.
  Les données créées utilisent des e-mails `e2e+…@example.com` et sont nettoyées ensuite.

Un test qui casse se corrige. On ne le supprime pas et on ne l'affaiblit pas pour le faire
passer.

## 7. Déploiement

- **Un push sur `main`** déclenche GitHub Actions (`.github/workflows/deploy.yml`) : types, tests,
  puis image `ghcr.io/<compte>/<dépôt>` en minuscules. La variable de dépôt
  `NEXT_PUBLIC_APP_URL` fournit l'adresse publique au build.
- **Le VPS** vérifie toutes les 2 minutes s'il y a une nouvelle image (`scripts/vps/shop-update`).
  Si oui : `prisma db push` sans perte de données, redémarrage, vérification, et retour arrière
  automatique en cas d'échec. GitHub ne se connecte jamais au serveur.
- **Nouveau serveur** : `scripts/vps/install.sh root@<IP> <domaine> <email admin>`, avec
  `GHCR_USER` et `GHCR_TOKEN`.
- L'adresse publique se lit à l'exécution : `APP_URL` dans `shop.env` (`siteOrigin()`, `src/lib/site.ts`).
  Passer de l'adresse provisoire (`<ip>.sslip.io`) au vrai domaine = changer `APP_URL`, le Caddyfile,
  puis `systemctl restart shop` ; pas besoin de reconstruire l'image.
- **Sur le serveur** :
  - secrets dans `/srv/shop/shop.env` ;
  - image et domaine dans `/srv/shop/deploy.env` ;
  - fichiers dans `/srv/shop/uploads` ;
  - sauvegardes dans `/srv/shop/backups` (14 jours).
- Comme le schéma est appliqué par `db push` **sans** `--accept-data-loss`, un changement qui
  supprime une colonne contenant des données bloque la mise en ligne. Dans ce cas, prévois la
  transition (nouvelle colonne, copie, puis suppression dans une version suivante).
- Même blocage pour un `@unique` ajouté sur une table qui a déjà des lignes : c'est pourquoi
  `Order.number` est un `autoincrement()` avec un simple index (la séquence suffit à garantir des
  numéros distincts ; les commandes existantes sont numérotées dans l'ordre de création).

## 8. Règles de travail

- **Ne pousse jamais** sur GitHub sans que l'utilisateur le demande explicitement (« push »,
  « pousse »). Un push sur `main` met le site en ligne.
- **Commits** : message en français, au format `feat: …` / `fix: …`, **sans** ligne
  `Co-Authored-By`.
- **Ne commite jamais** `.env*`, sauf `.env.example`, ni `uploads/`, ni de clés : Stripe, Wave,
  jetons.
- Côté client, aucun texte sur l'origine des produits (« Chine », etc.), sauf si le client le
  demande.
- Le modèle doit rester générique : une demande propre à un client va dans **son** dépôt.
- Si une fonctionnalité utile à tous les clients naît dans un dépôt client, propose de la
  reporter dans le modèle. Ce report se fait à la main, il n'y a pas de synchronisation
  automatique.

## 9. Démarrer un nouveau client (résumé ; détails dans README.md)

1. Crée le dépôt depuis le modèle, puis `pnpm install`.
2. Modifie `src/config/brand.ts`, puis lance `pnpm brand:assets`.
3. Remplace les produits de démo du seed par ceux du client, ou supprime-les.
4. Sur GitHub, définis la variable `NEXT_PUBLIC_APP_URL`, puis pousse sur `main`.
5. Sur le VPS : fais pointer le DNS, puis lance `scripts/vps/install.sh`.
6. Dans l'admin, renseigne Wave, Orange Money et la livraison dans Réglages, puis ajoute les
   produits.
7. Pour Stripe, le jour venu : ajoute les clés dans `shop.env`, crée le webhook, puis
   `systemctl restart shop`.
