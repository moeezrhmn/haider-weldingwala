#!/usr/bin/env bash
# Runs on the VPS after the code is updated (called by .github/workflows/deploy.yml).
# Can also be run by hand:  bash /var/www/haider-weldingwala/deploy.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOCAL_URL="http://127.0.0.1:3011/"                 # the Node process itself
PUBLIC_URL="https://api.haiderweldingwala.com/"    # the same, through nginx + SSL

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

# Passes only when the backend itself answers {"status":"OK",...} (not just any reply on the port)
backend_ok() {
  curl -fsS -m 5 "$1" 2>/dev/null | grep -q '"status":"OK"'
}

echo "==> Health check"
# The backend connects to MongoDB before it opens the port, so give it up to 30 seconds
up=""
for i in $(seq 1 15); do
  if backend_ok "$LOCAL_URL"; then
    up=1
    break
  fi
  echo "  waiting for backend to start ($i/15)..."
  sleep 2
done
if [ -z "$up" ]; then
  echo "Backend did not answer on $LOCAL_URL" >&2
  pm2 logs weldingwala-backend --lines 30 --nostream || true
  exit 1
fi
echo "Backend is up on port 3011"

if ! backend_ok "$PUBLIC_URL"; then
  echo "Backend runs, but $PUBLIC_URL does not answer. Check nginx: nginx -t && systemctl status nginx" >&2
  exit 1
fi
echo "Backend is reachable at $PUBLIC_URL"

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
