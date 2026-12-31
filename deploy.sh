#!/usr/bin/env bash
# Deploys the app on the VPS. Called by .github/workflows/deploy.yml after the code is updated.
# Can also be run by hand:  bash /var/www/haider-weldingwala/deploy.sh
#
# Nothing private goes to the log: no pm2 table of other apps, no app logs, no env values.
set -euo pipefail

# ---------- Settings ----------
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="weldingwala-backend"                     # name in ecosystem.config.cjs
LOCAL_URL="http://127.0.0.1:3011/"                 # the Node process itself
PUBLIC_URL="https://api.haiderweldingwala.com/"    # the same, through nginx + SSL
WAIT_TRIES=15                                      # x 2 seconds for the backend to start

# node, npm and pm2 come from nvm, which a non-interactive SSH session does not load
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"

# ---------- Helpers ----------
step() { echo; echo "==> $*"; }
fail() { echo "ERROR: $*" >&2; exit 1; }

# True only when the backend itself answers {"status":"OK",...}, not just any reply
backend_ok() {
  curl -fsS -m 5 "$1" 2>/dev/null | grep -q '"status":"OK"'
}

# One line about this app. pm2 jlist holds every app's env (secrets included),
# so only a few fields of this app are read and printed.
show_app() {
  pm2 jlist 2>/dev/null | APP_NAME="$APP_NAME" node -e '
    let d = "";
    process.stdin.on("data", (c) => (d += c)).on("end", () => {
      try {
        const p = JSON.parse(d.slice(d.indexOf("["))).find((a) => a.name === process.env.APP_NAME);
        if (!p) return console.log(`pm2: ${process.env.APP_NAME} not found`);
        const e = p.pm2_env;
        const up = Math.max(0, Math.round((Date.now() - e.pm_uptime) / 1000));
        const mb = ((p.monit?.memory || 0) / 1048576).toFixed(1);
        console.log(`pm2: ${p.name} | ${e.status} | pid ${p.pid} | restarts ${e.restart_time} | ${mb} MB | up ${up}s`);
      } catch {
        console.log("pm2: status unavailable");
      }
    });' || true
}

# ---------- Steps ----------
deploy_backend() {
  step "Backend"
  cd "$APP_DIR/backend"
  npm ci --omit=dev --no-audit --no-fund
  mkdir -p uploads

  # pm2 prints a table of every app on the server, so its output is kept out of the log.
  # On failure only pm2's own error lines are shown.
  cd "$APP_DIR"
  local out
  out="$(mktemp)"
  if ! { pm2 startOrReload ecosystem.config.cjs --update-env && pm2 save; } >"$out" 2>&1; then
    grep -v '[│┌└├]' "$out" | grep -iE 'error|fail' >&2 || true
    rm -f "$out"
    fail "pm2 could not restart $APP_NAME"
  fi
  rm -f "$out"
  echo "Backend restarted"
}

check_backend() {
  step "Health check"
  # The backend connects to MongoDB before it opens the port
  local i
  for ((i = 1; i <= WAIT_TRIES; i++)); do
    backend_ok "$LOCAL_URL" && break
    ((i == WAIT_TRIES)) && fail "Backend did not answer on $LOCAL_URL. See the logs on the server: pm2 logs $APP_NAME --lines 50"
    echo "  waiting for backend to start ($i/$WAIT_TRIES)..."
    sleep 2
  done
  echo "Backend is up on $LOCAL_URL"

  backend_ok "$PUBLIC_URL" || fail "Backend runs, but $PUBLIC_URL does not answer. Check nginx: nginx -t && systemctl status nginx"
  echo "Backend is reachable at $PUBLIC_URL"
  show_app
}

deploy_frontend() {
  step "Frontend"
  cd "$APP_DIR/frontend"
  npm ci --no-audit --no-fund

  # Build next to the live folder, then swap, so nginx never serves a half-built dist/
  rm -rf dist-new dist-old
  npm run build -- --outDir dist-new --emptyOutDir
  if [ -d dist ]; then mv dist dist-old; fi
  mv dist-new dist
  rm -rf dist-old
  echo "Frontend published"
}

# ---------- Main ----------
deploy_backend
check_backend
deploy_frontend
step "Deployed $(git -C "$APP_DIR" log --oneline -1)"
