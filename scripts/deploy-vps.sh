#!/usr/bin/env bash
# Mise en ligne : il suffit de pousser sur main.
#   git push  →  GitHub Actions : tests + image Docker (ghcr.io/<compte>/<dépôt>)
#             →  le VPS la récupère tout seul en ≤ 2 min (shop-update.timer), met à jour
#                le schéma de la base, redémarre et vérifie (retour arrière automatique).
#
# Ce script sert à vérifier tout de suite au lieu d'attendre le prochain passage :
#   VPS=root@<IP> ./scripts/deploy-vps.sh            → lance la vérification et affiche le journal
#   VPS=root@<IP> ./scripts/deploy-vps.sh rollback   → revient à la version précédente
set -euo pipefail
VPS="${VPS:?Indique le serveur : VPS=root@<IP> ./scripts/deploy-vps.sh}"
cd "$(dirname "$0")/.."

if [ "${1:-}" = "rollback" ]; then
  ssh "$VPS" shop-rollback
  exit 0
fi

if [ -n "$(git status --porcelain)" ]; then echo "⚠ Modifications locales non commitées : elles ne seront pas en ligne."; fi
echo "→ Version locale : $(git log --oneline -1)"
echo "  (l'image n'existe qu'après le passage de GitHub Actions : tests + build, ~5 min après le push)"
ssh "$VPS" '. /srv/shop/deploy.env; systemctl start shop-update; journalctl -u shop-update --since "-10 min" --no-pager -o cat | grep shop-update | tail -5; echo; docker image inspect -f "En ligne : {{index .Config.Labels \"org.opencontainers.image.revision\"}}" "$IMAGE:latest" | cut -c1-19'
