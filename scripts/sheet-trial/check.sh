#!/usr/bin/env bash
set -euo pipefail
export NODE_PATH="$HOME/piano-invaders/node_modules"
export PLAYWRIGHT_CORE_PATH="$NODE_PATH/playwright-core"
export CHROMIUM_PATH="$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell"
export OPENBLAS_NUM_THREADS=1
dir="${TRIAL_DIR:-$(mktemp -d)}"
echo "Fixtures in $dir"
scripts=scripts/sheet-trial
npx vite build --config "$scripts/vite.config.mjs" --outDir "$dir/site" --emptyOutDir
if [[ ! -f "$dir/fixtures.json" ]]; then
  node "$scripts/fixtures.mjs" "$dir/ruled" ruled
  node "$scripts/fixtures.mjs" "$dir"
fi
if [[ ! -f "$dir/tune/cases.json" ]]; then
  python3 "$scripts/photos.py" "$dir" tune
fi
mode="${1:-score}"
if [[ ! -f "$dir/compatibility.json" ]]; then
  python3 "$scripts/compatibility.py" "$dir"
fi
if [[ $mode == score && ! -f "$dir/score/cases.json" ]]; then
  python3 "$scripts/photos.py" "$dir" score
fi

if [[ $mode == timing ]]; then
  node "$scripts/timing.mjs" "$dir"
  exit
fi

# A throwaway HTTPS origin and HOME. No tests can see or add owner uploads.
tmp=$(mktemp -d)
state=.local/state/drumlet-0033-trial
mkdir -p "$tmp/$state"
cp -r "$dir/site" "$tmp/$state/"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 1 -subj /CN=localhost \
  -keyout "$tmp/key.pem" -out "$tmp/cert.pem" 2>/dev/null
HOME="$tmp" python3 -u "$scripts/serve.py" --host 127.0.0.1 --port 5531 --cert "$tmp/cert.pem" --key "$tmp/key.pem" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -rf "$tmp"' EXIT
for _ in {1..40}; do
  kill -0 "$pid"
  if curl -kfs https://127.0.0.1:5531/ >/dev/null; then break; fi
  sleep .1
done
kill -0 "$pid"
node "$scripts/check.mjs" "$dir" "$tmp/$state" "$mode"
