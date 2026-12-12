#!/usr/bin/env bash
# Screenshots für Desktop (1280 × 800) und Handy (393 px, wie iPhone 16) mit simuliertem Backend, gegen
# einen frischen Dev-Server auf :4301. Szenarien stehen in e2e-screenshots/szenarien.ts.
#
# Aufruf: npm run screenshots -- [-o <ordner>] <szenario|/pfad> …
#         npm run screenshots -- --liste      vorhandene Szenarien
#         npm run screenshots -- alle         jedes Szenario
#   -o <ordner>   Ziel der Bilder (Standard: ausgaben/screenshots); Namen <szenario>-<desktop|mobil>.png
#   Ein Pfad wie /vertraege ohne eigenes Szenario läuft angemeldet mit den Beispielverträgen.
set -euo pipefail

ORDNER=$(cd "$(dirname "$0")/.." && pwd)
ZIEL="$ORDNER/ausgaben/screenshots"
NAMEN=()

while [ $# -gt 0 ]; do
  case "$1" in
    -o)
      # Absolut machen, bevor das Skript den Ordner wechselt; `realpath -m` kennt nur GNU, nicht macOS.
      mkdir -p "${2:?-o braucht einen Ordner}"
      ZIEL=$(cd "$2" && pwd)
      shift
      ;;
    --liste)
      cd "$ORDNER"
      SCREENSHOTS=alle npx playwright test -c playwright.screenshots.config.ts --project=desktop --list |
        sed -nE 's/.*screenshots\.spec\.ts:[0-9]+:[0-9]+ › /  /p'
      exit 0
      ;;
    -h | --help)
      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) NAMEN+=("$1") ;;
  esac
  shift
done

if [ ${#NAMEN[@]} -eq 0 ]; then
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
fi

cd "$ORDNER"
mkdir -p "$ZIEL"
# Im Standardordner nur die Bilder dieses Laufs.
[ "$ZIEL" = "$ORDNER/ausgaben/screenshots" ] && rm -f "$ZIEL"/*.png
SCREENSHOTS=$(IFS=,; echo "${NAMEN[*]}") SCREENSHOT_ZIEL="$ZIEL" \
  npx playwright test -c playwright.screenshots.config.ts
echo
echo "Screenshots in $ZIEL:"
ls -1 "$ZIEL"/*.png | sed 's/^/  /'
