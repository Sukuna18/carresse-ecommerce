#!/usr/bin/env bash
# ─── Installation d'une boutique sur un VPS neuf (Ubuntu 24.04+) ─────────────
# Lancé depuis ta machine, à la racine du dépôt du client :
#
#   GHCR_USER=<compte GitHub> GHCR_TOKEN=<jeton classique read:packages> \
#   ./scripts/vps/install.sh root@<IP> <domaine> <email admin>
#
# Prérequis : le DNS du domaine (et de www) pointe vers l'IP, et GitHub Actions a
# déjà publié l'image (premier push sur main). Le script peut être relancé : il ne
# remplace ni les secrets ni la base existants.
#
# Ce qu'il installe : Docker, PostgreSQL, Caddy (HTTPS automatique), pare-feu,
# swap, sauvegarde quotidienne (base + photos), mise en ligne automatique des
# nouvelles images (toutes les 2 min, retour arrière si le site ne répond pas).
set -euo pipefail
VPS="${1:?Usage : install.sh root@<IP> <domaine> <email admin>}"
DOMAIN="${2:?domaine manquant (ex. boutique.com)}"
ADMIN_EMAIL="${3:?email admin manquant}"
# GHCR_USER / GHCR_TOKEN : facultatifs si l'image a déjà été construite sur le serveur
# (docker build -t ghcr.io/<compte>/<dépôt>:latest) ; nécessaires pour les mises à jour automatiques.
GHCR_USER="${GHCR_USER:-}"
GHCR_TOKEN="${GHCR_TOKEN:-}"
cd "$(dirname "$0")/../.."

# Image publiée par GitHub Actions : ghcr.io/<compte>/<dépôt> (en minuscules).
REMOTE=$(git remote get-url origin)
REPO=$(basename -s .git "$REMOTE")
OWNER=$(echo "$REMOTE" | sed -E 's#.*[:/]([^/]+)/[^/]+$#\1#')
IMAGE="ghcr.io/$(echo "$OWNER/$REPO" | tr '[:upper:]' '[:lower:]')"
echo "→ Serveur $VPS · domaine $DOMAIN · image $IMAGE"

# Fichiers du serveur (services, scripts) envoyés dans /tmp/shop-install.
ssh "$VPS" "rm -rf /tmp/shop-install && mkdir -p /tmp/shop-install"
scp -q scripts/vps/shop.service scripts/vps/shop-update scripts/vps/shop-rollback \
  scripts/vps/shop-update.service scripts/vps/shop-update.timer "$VPS:/tmp/shop-install/"

ssh "$VPS" DOMAIN="$DOMAIN" IMAGE="$IMAGE" ADMIN_EMAIL="$ADMIN_EMAIL" GHCR_USER="$GHCR_USER" GHCR_TOKEN="$GHCR_TOKEN" bash -s <<'REMOTE'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
say() { echo "→ $*"; }

say "Paquets (Docker, PostgreSQL, Caddy, pare-feu)"
apt-get update -qq
apt-get install -y -qq docker.io postgresql caddy ufw curl openssl >/dev/null
systemctl enable --now docker postgresql >/dev/null

if ! swapon --show | grep -q .; then
  say "Swap de 2 Go (les builds et Prisma aiment la mémoire)"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Pare-feu : SSH, HTTP, HTTPS"
ufw allow OpenSSH >/dev/null && ufw allow 80 >/dev/null && ufw allow 443 >/dev/null && ufw --force enable >/dev/null

mkdir -p /srv/shop/uploads /srv/shop/backups
chown 1000:1000 /srv/shop/uploads   # utilisateur « node » de l'image
chmod 700 /srv/shop/backups
printf 'IMAGE=%s\nDOMAIN=%s\n' "$IMAGE" "$DOMAIN" > /srv/shop/deploy.env

if [ ! -f /srv/shop/shop.env ]; then
  say "Base PostgreSQL « shop » et secrets"
  DB_PASS=$(openssl rand -hex 24)
  sudo -u postgres psql -qc "CREATE ROLE shop LOGIN PASSWORD '$DB_PASS';"
  sudo -u postgres psql -qc "CREATE DATABASE shop OWNER shop;"
  umask 077
  cat > /srv/shop/shop.env <<ENV
# Secrets de la boutique (lus par le conteneur ; jamais dans l'image ni sur GitHub).
# Après modification : systemctl restart shop
DATABASE_URL=postgresql://shop:$DB_PASS@127.0.0.1:5432/shop
JWT_SECRET=$(openssl rand -hex 32)
NEXT_PUBLIC_APP_URL=https://$DOMAIN
# Adresse lue à l'exécution (liens des e-mails, PayPal, WhatsApp) : changer de domaine = la modifier ici + redémarrer.
APP_URL=https://$DOMAIN
# Paiement par carte : clés Stripe du client (restreinte rk_… + publiable pk_…), puis
# webhook https://$DOMAIN/api/storefront/stripe/webhook → STRIPE_WEBHOOK_SECRET.
STRIPE_SECRET_KEY=
STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CURRENCY=xof
# E-mails (facultatif) : clé Resend + expéditeur vérifié.
RESEND_API_KEY=
MAIL_FROM=
ADMIN_ALERT_EMAIL=
ENV
  chmod 600 /srv/shop/shop.env
else
  say "Secrets existants conservés (/srv/shop/shop.env)"
fi

if [ -n "$GHCR_TOKEN" ]; then
  say "Connexion au registre GitHub (GHCR)"
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null
  chmod 600 /root/.docker/config.json
  docker pull -q "$IMAGE:latest" >/dev/null
elif docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
  say "Image construite sur ce serveur (sans registre : mises à jour automatiques après docker login ghcr.io)"
else
  echo "✗ Ni GHCR_TOKEN ni image locale $IMAGE:latest" >&2; exit 1
fi

if ! grep -q '^VAPID_PUBLIC_KEY=' /srv/shop/shop.env; then
  say "Clés des notifications push (VAPID)"
  docker run --rm "$IMAGE:latest" node -e '
    const c = require("crypto");
    const k = c.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const pub = k.publicKey.export({ format: "jwk" }), priv = k.privateKey.export({ format: "jwk" });
    const b = (s) => Buffer.from(s, "base64url");
    console.log("VAPID_PUBLIC_KEY=" + Buffer.concat([Buffer.from([4]), b(pub.x), b(pub.y)]).toString("base64url"));
    console.log("VAPID_PRIVATE_KEY=" + priv.d);
    console.log("VAPID_SUBJECT=mailto:'"$ADMIN_EMAIL"'");
  ' >> /srv/shop/shop.env
fi

say "Schéma de la base"
docker run --rm --network host --env-file /srv/shop/shop.env -w /migrate "$IMAGE:latest" npx prisma db push >/dev/null

if [ "$(sudo -u postgres psql -d shop -tAc 'select count(*) from users')" = "0" ]; then
  ADMIN_PASS=$(openssl rand -base64 12 | tr -d '/+=' | cut -c1-14)
  docker run --rm --network host --env-file /srv/shop/shop.env -w /migrate "$IMAGE:latest" node create-admin.mjs "$ADMIN_EMAIL" "$ADMIN_PASS" >/dev/null
  echo "ADMIN_PASSWORD_INITIAL=$ADMIN_PASS" > /srv/shop/admin-initial.txt && chmod 600 /srv/shop/admin-initial.txt
fi

say "Services : site, mise en ligne automatique, retour arrière"
install -m 755 /tmp/shop-install/shop-update /tmp/shop-install/shop-rollback /usr/local/bin/
install -m 644 /tmp/shop-install/shop.service /tmp/shop-install/shop-update.service /tmp/shop-install/shop-update.timer /etc/systemd/system/
cat > /usr/local/bin/shop-backup <<'BK'
#!/bin/sh
# Sauvegarde quotidienne : base + photos/reçus, gardée 14 jours.
set -e
d=/srv/shop/backups
sudo -u postgres pg_dump --format=custom shop > "$d/shop-$(date +%F).dump"
tar -C /srv/shop -czf "$d/uploads-$(date +%F).tar.gz" uploads
chmod 600 "$d"/*
find "$d" -name 'shop-*.dump' -mtime +14 -delete
find "$d" -name 'uploads-*.tar.gz' -mtime +14 -delete
BK
chmod 755 /usr/local/bin/shop-backup
echo "0 3 * * * root /usr/local/bin/shop-backup" > /etc/cron.d/shop-backup
systemctl daemon-reload
systemctl enable --now shop >/dev/null
systemctl enable --now shop-update.timer >/dev/null

say "HTTPS (Caddy) pour $DOMAIN"
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode zstd gzip
	# Photos et vidéos de bannière servies directement depuis le disque (comme Aibea), sans passer par
	# Next.js. Seuls uploads/ et videos/ sont exposés : les reçus (proofs/) ne le sont jamais.
	@media path /files/uploads/* /files/videos/*
	handle @media {
		uri strip_prefix /files
		root * /srv/shop/uploads
		header Cache-Control "public, max-age=31536000, immutable"
		header X-Content-Type-Options nosniff
		file_server
	}

	# Tout est stocké sur ce serveur (pas de Vercel Blob) : vidéos de bannière jusqu'à 80 Mo, le reste 20 Mo.
	@video path /api/upload/video
	request_body @video {
		max_size 100MB
	}
	@other not path /api/upload/video
	request_body @other {
		max_size 20MB
	}
	reverse_proxy 127.0.0.1:3000
}

www.$DOMAIN {
	redir https://$DOMAIN{uri} permanent
}
CADDY
systemctl reload caddy || systemctl restart caddy

for _ in $(seq 1 45); do curl -fsS -o /dev/null http://127.0.0.1:3000/api/storefront/settings && break; sleep 2; done
curl -fsS -o /dev/null http://127.0.0.1:3000/api/storefront/settings && say "Site en marche ✓" || say "⚠ le site ne répond pas encore : journalctl -u shop -n 50"
rm -rf /tmp/shop-install
REMOTE

echo
echo "✓ Boutique installée : https://$DOMAIN  (admin : https://$DOMAIN/auth/login)"
ssh "$VPS" "cat /srv/shop/admin-initial.txt 2>/dev/null && echo '  (mot de passe initial de $ADMIN_EMAIL : à changer, puis rm /srv/shop/admin-initial.txt)'" || true
