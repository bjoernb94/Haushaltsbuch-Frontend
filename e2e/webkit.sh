#!/usr/bin/env bash
# E2E-Tests in WebKit (Desktop Safari, Mobile Safari) im offiziellen Playwright-Image, denn Playwright
# unterstützt WebKit nur unter Ubuntu und Debian. Argumente gehen an Playwright, z. B. --project=webkit.
# Läuft der Dev-Server auf :4200, nutzen die Tests ihn (Netz des Hosts), sonst starten sie ihn im Container;
# mit E2E_PORT immer einen frischen auf diesem Port (playwright.config.ts). Unter macOS ist das Netz des
# Hosts das der Podman-VM, dort startet der Dev-Server also immer im Container.
#
# node_modules und der Angular-Cache liegen in eigenen Podman-Volumes: Das node_modules des Hosts hat die
# nativen Pakete seines Systems (unter macOS fehlen dem Container dann z. B. die von esbuild und Rollup).
# npm ci läuft im Container nur, wenn sich package-lock.json oder Node geändert haben.
set -euo pipefail

ORDNER=$(cd "$(dirname "$0")/.." && pwd)
# Muss genau zu Playwright im Lockfile passen, sonst fehlen dem Image die Browser (wie in der CI).
VERSION=$(node -p "require('$ORDNER/package-lock.json').packages['node_modules/playwright-core'].version")
PROJEKTE=(--project=webkit --project=mobile-safari)
for argument in "$@"; do
  [[ "$argument" == --project* ]] && PROJEKTE=()
done

# Im Container: node_modules für Linux bei Bedarf neu installieren, dann Playwright mit allen Argumenten.
IM_CONTAINER='
stempel="$(sha256sum package-lock.json | cut -d " " -f 1) $(node -v)"
if [[ "$(cat node_modules/.stempel-container 2>/dev/null)" != "$stempel" ]]; then
  echo "npm ci im Container (eigenes node_modules für Linux) …"
  npm ci --no-audit --no-fund
  echo "$stempel" > node_modules/.stempel-container
fi
exec npx playwright test "$@"
'

exec podman run --rm --init --network host --security-opt label=disable --ipc host \
  -v "$ORDNER:/w" -v haushaltsbuch-webkit-node-modules:/w/node_modules \
  -v haushaltsbuch-webkit-angular-cache:/w/.angular/cache -w /w \
  -e E2E_WEBKIT=1 -e HOME=/root -e DEBUG -e E2E_PORT \
  "mcr.microsoft.com/playwright:v$VERSION-noble" bash -c "$IM_CONTAINER" bash ${PROJEKTE[@]+"${PROJEKTE[@]}"} "$@"
