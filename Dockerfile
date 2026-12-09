# Image de production de la boutique, construite par GitHub Actions et publiée sur GHCR.
# Le serveur ne fait que la récupérer et la lancer (scripts/vps/shop-update).

# ── 1. Dépendances ────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.29.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ── 2. Build Next.js (autonome) ───────────────────────────────────────────────
FROM deps AS build
COPY . .
# Valeurs publiques intégrées au site au moment du build.
# Adresse publique (variable GitHub NEXT_PUBLIC_APP_URL) ; vide : BRAND.defaultUrl.
ARG NEXT_PUBLIC_APP_URL=
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_TELEMETRY_DISABLED=1 \
    # Jamais de vraie base pendant le build (aucune page ne la lit au build).
    DATABASE_URL=postgresql://build@127.0.0.1:1/build
RUN npx prisma generate && pnpm build

# ── 3. Outil de mise à jour du schéma (prisma db push), lancé avant chaque mise en ligne ──
FROM node:22-bookworm-slim AS migrate
WORKDIR /migrate
RUN npm init -y >/dev/null && npm install --no-audit --no-fund prisma@7.8.0 pg@8 bcryptjs@3
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY prisma.config.ts ./
# Création / réinitialisation d'un compte admin sur le serveur (scripts/vps/install.sh).
COPY scripts/create-admin.mjs ./create-admin.mjs

# ── 4. Image finale ───────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS run
# openssl : requis par le moteur de schéma de Prisma (mises à jour de la base).
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=127.0.0.1
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=migrate --chown=node:node /migrate /migrate
# Photos et reçus stockés sur le serveur (volume monté par le service : /srv/shop/uploads).
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
CMD ["node", "server.js"]
