#!/usr/bin/env bash
# Alle Prüfungen der CI lokal nacheinander, vor dem Melden einer Änderung. Läuft auch nach einem
# Fehlschlag weiter und zeigt am Ende eine Übersicht; die vollständigen Ausgaben liegen in
# ausgaben/pruefen/<schritt>.log.
#
# Aufruf: npm run pruefen [-- --schnell] [-- --design <Ordner>]
#   --schnell          ohne WebKit, Image und Image-Prüfung (für Zwischenstände)
#   --design <Ordner>  zusätzlich npm run design:pruefen für einen geladenen Canvas-Stand
#
# E2E und WebKit starten je einen frischen Dev-Server auf :4302 (E2E_PORT), statt einen laufenden auf :4200
# mitzunutzen: Der kann ein veraltetes Bundle liefern oder mitten im Lauf wegfallen.
set -uo pipefail

ORDNER=$(cd "$(dirname "$0")/.." && pwd)
LOGS="$ORDNER/ausgaben/pruefen"
SCHNELL=0
DESIGN=""

while [ $# -gt 0 ]; do
  case "$1" in
    --schnell) SCHNELL=1 ;;
    --design)
      DESIGN="${2:?--design braucht einen Ordner}"
      shift
      ;;
    -h | --help)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unbekanntes Argument: $1" >&2
      exit 2
      ;;
  esac
  shift
done

cd "$ORDNER" || exit 2
rm -rf "$LOGS"
mkdir -p "$LOGS"
export FORCE_COLOR=0 NO_COLOR=1
# Start und Ende des Dev-Servers ins Log, damit ein Wegfall später nachvollziehbar ist.
export DEBUG=pw:webserver
export E2E_PORT=4302

NAMEN=()
ERGEBNISSE=()
ZUSAMMENFASSUNGEN=()
FEHLER=0

# Ohne Farbcodes und Fortschrittszeilen, damit grep die Zusammenfassung findet.
sauber() {
  sed -E 's/\x1b\[[0-9;]*[A-Za-z]//g' "$1" | tr '\r' '\n'
}

# zusammenfassen <log> <schritt>: eine Zeile mit dem Wesentlichen.
zusammenfassen() {
  local log=$1
  case "$2" in
    lint) sauber "$log" | grep -E 'Import-Zyklen unter|Actions ohne festen Commit-SHA|All files pass linting|problems? \(' | tail -1 ;;
    e2e-typen) sauber "$log" | grep -cE 'error TS' | sed -E 's/^0$/keine Typfehler/; s/^([1-9][0-9]*)$/\1 Typfehler/' ;;
    format) sauber "$log" | grep -E 'Prettier code style|Code style issues' | tail -1 ;;
    unit) sauber "$log" | grep -E '^\s*Tests ' | tail -1 | sed -E 's/^\s*Tests\s+//' ;;
    build) sauber "$log" | grep -E 'Initial total|ERROR|WARNING|bundle initial exceeded' | head -2 | tr -s ' ' | paste -sd ';' - ;;
    e2e | webkit | image-pruefen)
      sauber "$log" | grep -E '^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)' | tr -s ' ' | paste -sd ',' - ;;
    image) sauber "$log" | grep -E 'Successfully tagged|COMMIT|Error' | tail -1 ;;
    design) sauber "$log" | tail -1 ;;
  esac
}

schritt() {
  local name=$1
  shift
  local log="$LOGS/$name.log"
  local beginn=$SECONDS
  printf '▶ %-14s %s\n' "$name" "$*"
  "$@" >"$log" 2>&1
  local status=$?
  local dauer=$((SECONDS - beginn))
  NAMEN+=("$name")
  if [ $status -eq 0 ]; then
    ERGEBNISSE+=("ok (${dauer}s)")
  else
    ERGEBNISSE+=("FEHLER (${dauer}s)")
    FEHLER=1
  fi
  ZUSAMMENFASSUNGEN+=("$(zusammenfassen "$log" "$name")")
}

schritt lint npm run -s lint
schritt e2e-typen npm run -s e2e:typen
schritt format npm run -s format:check
schritt unit npm run -s test:ci
schritt build npm run -s build:pruefen
schritt e2e npx playwright test --reporter=line
if [ $SCHNELL -eq 0 ]; then
  schritt webkit npm run -s e2e:webkit -- --reporter=line
  schritt image npm run -s image
  schritt image-pruefen npm run -s image:pruefen
fi
if [ -n "$DESIGN" ]; then
  schritt design npm run -s design:pruefen -- "$DESIGN"
fi

echo
printf '%-14s %-15s %s\n' 'Schritt' 'Ergebnis' 'Zusammenfassung'
for i in "${!NAMEN[@]}"; do
  printf '%-14s %-15s %s\n' "${NAMEN[$i]}" "${ERGEBNISSE[$i]}" "${ZUSAMMENFASSUNGEN[$i]}"
done
[ $SCHNELL -eq 1 ] && echo '(--schnell: WebKit, Image und Image-Prüfung ausgelassen)'
echo "Logs: $LOGS"
exit $FEHLER
