#!/usr/bin/env bash
# Production-Build, der auch bei Warnungen scheitert (z. B. überschrittenes Budget unter maximumError).
# ng build scheitert nur bei Fehlern; eine Warnung bliebe sonst in CI und npm run pruefen unbemerkt.
# Die Budget-Grenzen selbst stehen in angular.json.
#
# Aufruf: npm run build:pruefen [-- <Argumente für ng build>]
set -uo pipefail

if [ "${1:-}" = -h ] || [ "${1:-}" = --help ]; then
  sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
fi

log=$(mktemp)
trap 'rm -f "$log"' EXIT

npx ng build "$@" 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if [ "$status" -ne 0 ]; then
  exit "$status"
fi

# Ohne Farbcodes, damit grep die Markierung „[WARNING]“ auch mit Farbe findet.
if sed -E 's/\x1b\[[0-9;]*[A-Za-z]//g' "$log" | grep -q 'WARNING'; then
  echo >&2
  echo 'Der Build meldet Warnungen (siehe oben); sie zählen als Fehler.' >&2
  # In GitHub Actions zusätzlich als Anmerkung am Lauf.
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    echo '::error::Der Build meldet Warnungen; sie zählen als Fehler.'
  fi
  exit 1
fi
