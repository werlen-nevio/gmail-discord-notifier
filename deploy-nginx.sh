#!/usr/bin/env bash
# ============================================================
#  notifier.nevio.dev — Deployment abschließen
#  Voraussetzung: DNS A-Record notifier.nevio.dev -> Server-IP
#  Ausführen als root: bash deploy-nginx.sh
# ============================================================
set -euo pipefail

DOMAIN="notifier.nevio.dev"
EMAIL="nevio.werlen@gmail.com"

echo "── 1/5  DNS prüfen ─────────────────────────────────────"
if ! getent hosts "$DOMAIN" >/dev/null; then
  echo "FEHLER: $DOMAIN löst nicht auf. Bitte zuerst den A-Record setzen."
  exit 1
fi
echo "OK: $DOMAIN -> $(getent hosts "$DOMAIN" | awk '{print $1}')"

echo "── 2/5  Zertifikat holen (certbot webroot) ─────────────"
# Temporär nur den HTTP-Block aktivieren wäre sauberer; certbot --nginx
# kann aber direkt gegen die laufende nginx arbeiten:
certbot certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$EMAIL" --agree-tos --non-interactive

echo "── 3/5  nginx-Site aktivieren ──────────────────────────"
ln -sf /etc/nginx/sites-available/notifier.nevio.dev.conf \
       /etc/nginx/sites-enabled/notifier.nevio.dev.conf
nginx -t

echo "── 4/5  nginx neu laden ────────────────────────────────"
systemctl reload nginx

echo "── 5/5  App-Service starten ────────────────────────────"
systemctl daemon-reload
systemctl enable --now gmail-discord-notifier
systemctl status gmail-discord-notifier --no-pager -l | head -12

echo
echo "FERTIG → https://$DOMAIN"
echo "WICHTIG: In der Google Cloud Console diese Redirect-URI eintragen:"
echo "         https://$DOMAIN/oauth/callback"
