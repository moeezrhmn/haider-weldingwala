#!/usr/bin/env bash
# Runs on the VPS after the code is updated (called by .github/workflows/deploy.yml).
# Can also be run by hand:  bash /var/www/haider-weldingwala/deploy.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HEALTH_URL="http://127.0.0.1:3011/"

# node, npm and pm2 come from nvm, which a non-interactive SSH session does not load
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"

echo "==> Backend"
cd "$APP_DIR/backend"
npm ci --omit=dev
mkdir -p uploads
cd "$APP_DIR"
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "==> Health check"
for i in $(seq 1 15); do
  if curl -fsS "$HEALTH_URL" >/dev/null; then
    echo "Backend is up"
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "Backend did not answer on $HEALTH_URL" >&2
    pm2 logs weldingwala-backend --lines 30 --nostream || true
    exit 1
  fi
  sleep 2
done

echo "==> Frontend"
cd "$APP_DIR/frontend"
npm ci
# Build next to the live folder, then swap, so nginx never serves a half-built dist/
rm -rf dist-new dist-old
npm run build -- --outDir dist-new --emptyOutDir
[ -d dist ] && mv dist dist-old
mv dist-new dist
rm -rf dist-old

echo "==> Deployed $(git -C "$APP_DIR" log --oneline -1)"
