# ecommerce-starter — boutique en marque blanche

Base réutilisable pour chaque nouvelle boutique (parfums, mode, cosmétiques…). Elle reprend
l'architecture d'Aibea : Next.js 16 (App Router) + Prisma/PostgreSQL, React Query (`useFetch`,
`useFetchOne`, `useMutationApi` dans `src/hooks/useApi.ts`), `myAxios`, stores Zustand, admin
complet, PWA installable, tests Vitest et Playwright.

**Principe : un dépôt par client.** On crée le dépôt du client depuis ce modèle, puis on le
modifie librement selon ses préférences. Le modèle ne bouge pas.

## Ce qui se configure

| Où | Quoi |
| --- | --- |
| `src/config/brand.ts` | Nom, logo texte, couleurs, ville, WhatsApp, textes « à propos », bandeau de confiance, modules |
| Admin → **Réglages** | Wave (lien marchand), Orange Money (numéro et/ou lien), mode de livraison, zones et tarifs |
| `.env` / `/srv/shop/shop.env` | Base, secrets, clés Stripe (la carte apparaît dès qu'elles sont là), e-mails |

**Paiements.** Wave et Orange Money sont manuels : le client paie dans son app, puis envoie la
capture du reçu, et l'admin valide. Chaque moyen n'apparaît au checkout qu'une fois renseigné.
La carte Stripe s'active seule quand les clés sont dans l'environnement. Le paiement à la
livraison n'existe pas.

**Livraison** (Admin → Réglages) :

- `zones` : prix fixe par zone, ajouté au total (Dakar, Banlieue, Régions… modifiables) ;
- `whatsapp` : le client choisit sa zone, le prix se règle sur WhatsApp, et l'admin marque
  ensuite la livraison payée ;
- `per_kg` : Express / Fret au poids, uniquement avec le module `importLogistics` (import,
  lots, poids des produits).

## Nouveau client, étape par étape

1. **Créer le dépôt.** Sur GitHub, « Use this template » (ou copie du dossier puis `git init`).
   Ensuite `pnpm install`.
2. **Habiller la marque.** Modifier `src/config/brand.ts`, puis lancer `pnpm brand:assets`. Cela
   régénère les icônes, le favicon, les écrans de lancement iOS et la page hors connexion.
3. **En local.** `cp .env.example .env` (base PostgreSQL), puis `pnpm db:push && pnpm db:seed`
   pour les produits de démo, puis `pnpm dev`.
4. **Variable GitHub.** Settings → Secrets and variables → Actions → Variables :
   `NEXT_PUBLIC_APP_URL=https://<domaine>`. Le premier push sur `main` lance les tests et publie
   l'image `ghcr.io/<compte>/<dépôt>`.
5. **Serveur.** Créer un VPS Ubuntu, faire pointer le DNS (domaine et `www`) vers son IP, puis :
   ```bash
   GHCR_USER=<compte> GHCR_TOKEN=<jeton read:packages> \
     ./scripts/vps/install.sh root@<IP> <domaine> <email admin>
   ```
   Le script installe Docker, PostgreSQL, Caddy (HTTPS), le pare-feu, la sauvegarde quotidienne
   (base + photos, 14 jours) et la mise en ligne automatique. Il affiche le mot de passe admin
   initial.
6. **Dans l'admin** (`/auth/login`) : changer le mot de passe, puis renseigner Wave et Orange
   Money dans Réglages, et ajouter les produits.
7. **Carte bancaire**, le jour où le client a son compte Stripe : mettre les clés dans
   `/srv/shop/shop.env` sur le serveur, créer le webhook
   `https://<domaine>/api/storefront/stripe/webhook`, puis `systemctl restart shop`.

## Mises en ligne

`git push` sur `main` : GitHub Actions fait tourner les tests, construit l'image puis la publie.
Le VPS la récupère tout seul en 2 minutes au plus, met à jour le schéma de la base, redémarre et
vérifie que le site répond. Sinon, il revient de lui-même à la version précédente.

- `VPS=root@<IP> ./scripts/deploy-vps.sh` : vérifier tout de suite ;
- `VPS=root@<IP> ./scripts/deploy-vps.sh rollback` : revenir en arrière ;
- réinitialiser un compte admin sur le serveur :
  `. /srv/shop/deploy.env && docker run --rm --network host --env-file /srv/shop/shop.env -w /migrate $IMAGE:latest node create-admin.mjs <email> <mot de passe>`.

## Tests

```bash
pnpm test         # unitaires + intégration (base PostgreSQL de test, voir vitest.config.mts)
pnpm check-types
pnpm lint
pnpm build && pnpm test:e2e   # bout en bout (base du .env, avec Wave renseigné dans Réglages)
```
