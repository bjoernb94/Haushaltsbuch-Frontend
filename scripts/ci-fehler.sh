#!/usr/bin/env bash
# Zeigt, woran die CI eines PRs oder Branches gescheitert ist: je fehlgeschlagenem Job die gescheiterten
# Schritte und nur die aussagekräftigen Zeilen des Logs (fehlgeschlagene Tests mit Meldung, Compiler-,
# npm- und GitHub-Fehler), ohne die Stacktraces, die Tests absichtlich ins Log schreiben.
#
# Aufruf: scripts/ci-fehler.sh [-n <zeilen>] [<pr-nummer>|<branch>]
#         scripts/ci-fehler.sh [-n <zeilen>] -l <lauf-id>
#   ohne Argument      der aktuelle Branch
#   -l <lauf-id>       genau diesen Lauf auswerten (z. B. einen älteren aus gh run list)
#   -n <zeilen>        höchstens so viele Zeilen je Job (Standard 60)
#
# Geprüft werden alle Läufe zum letzten Commit des PRs bzw. Branches. Die vollständigen Logs liegen in
# target/ci-fehler/ (Backend) bzw. ausgaben/ci-fehler/ (Frontend).
set -euo pipefail

ORDNER=$(cd "$(dirname "$0")/.." && pwd)
if [ -f "$ORDNER/pom.xml" ]; then AUSGABE="$ORDNER/target/ci-fehler"; else AUSGABE="$ORDNER/ausgaben/ci-fehler"; fi
MAX=60
LAUF=""

hilfe() {
  sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    -n) MAX=${2:?-n braucht eine Zahl}; shift ;;
    -l) LAUF=${2:?-l braucht eine Lauf-ID}; shift ;;
    -h | --help) hilfe; exit 0 ;;
    -*) echo "Unbekannte Option: $1" >&2; exit 2 ;;
    *) break ;;
  esac
  shift
done

# Fehlgeschlagene Läufe zum letzten Commit des PRs bzw. Branches in $fehlgeschlagen; zeigt alle Läufe.
laeufe_suchen() {
  local ziel=$1 branch sha laeufe id workflow status ergebnis
  if [[ "$ziel" =~ ^[0-9]+$ ]]; then
    read -r branch sha < <(gh pr view "$ziel" --json headRefName,headRefOid -q '"\(.headRefName) \(.headRefOid)"')
    echo "PR #$ziel ($branch, ${sha:0:7})"
  else
    sha=$(gh api "repos/{owner}/{repo}/commits/$ziel" -q .sha)
    echo "Branch $ziel (${sha:0:7})"
  fi
  laeufe=$(gh run list --commit "$sha" --limit 50 --json databaseId,workflowName,status,conclusion \
    -q '.[] | [.databaseId, .workflowName, .status, (.conclusion // "")] | @tsv')
  [ -z "$laeufe" ] && { echo '  (keine CI-Läufe zu diesem Commit)'; return; }
  while IFS=$'\t' read -r id workflow status ergebnis; do
    printf '  %-12s %-20s %s\n' "$id" "$workflow" "${ergebnis:-$status}"
    # if statt &&: Als letzter Befehl der Schleife beendete ein falsches && das Skript (set -e).
    if [ "$ergebnis" = failure ]; then fehlgeschlagen+=("$id"); fi
  done <<<"$laeufe"
}

fehlgeschlagen=()
if [ -n "$LAUF" ]; then
  fehlgeschlagen=("$LAUF")
else
  laeufe_suchen "${1:-$(git -C "$ORDNER" branch --show-current)}"
fi
if [ ${#fehlgeschlagen[@]} -eq 0 ]; then
  echo 'Kein fehlgeschlagener Lauf.'
  exit 0
fi

# Aussagekräftige Zeilen aus dem Log eines Jobs (ohne Job, Schritt und Zeitstempel):
# - Maven: der Block „Failures:“/„Errors:“ der Testzusammenfassung, Compilerfehler, BUILD FAILURE-Grund
# - Frontend: Vitest „FAIL“, Playwright-Fehlschläge, ESLint- und Prettier-Meldungen, npm-Fehler, Assertions
# - GitHub: ##[error]
auszug() {
  awk '
    /\[ERROR\] (Failures|Errors): *$/ { block = 1 }
    block && /\[ERROR\] Tests run:/ { print; block = 0; next }
    block && /^ *(\[INFO\])? *$/ { next }
    block { print; next }
    /npm error A complete log/ { next }
    (/##\[error\]/ ||
    /\[ERROR\] .*\.java:\[[0-9]+,[0-9]+\]/ ||
    /\[ERROR\] Failed to execute goal/ ||
    /npm error (code|Invalid|Missing|[A-Za-z ]+:)/ ||
    /^ *(FAIL|×|✘) / ||
    /^ +[0-9]+\) \[/ ||
    /^(E|Error): / ||
    /^\[warn\] / ||
    /^ +[0-9]+:[0-9]+ +error / ||
    /(AssertionError|Expected:|Received:|Timeout of)/) && !gesehen[$0]++ { print }
  ' | uniq
}

# Nur „Process completed with exit code“ gefunden: dann die letzten Zeilen davor als Zusammenhang.
ohne_meldung() {
  ! grep -qv 'Process completed with exit code' <<<"$1"
}

mkdir -p "$AUSGABE"
for id in "${fehlgeschlagen[@]}"; do
  echo
  echo "════ Lauf $id ════"
  # Zwei Listen statt declare -A: Die Bash von macOS (3.2) kennt keine assoziativen Arrays.
  jobs=()
  schritte=()
  while IFS=$'\t' read -r job namen; do
    jobs+=("$job")
    schritte+=("$namen")
  done < <(gh run view "$id" --json jobs -q '.jobs[] | select(.conclusion == "failure") |
      "\(.name)\t\([.steps[] | select(.conclusion == "failure") | .name] | join(", "))"')
  log="$AUSGABE/$id.log"
  gh run view "$id" --log-failed >"$log" 2>/dev/null || true
  vorige=""
  vorige_jobs=""
  for ((i = 0; i < ${#jobs[@]}; i++)); do
    job=${jobs[i]}
    echo
    echo "── $job (Schritt: ${schritte[i]:-?})"
    text=$(awk -F'\t' -v j="$job" '$1 == j' "$log" | cut -f3- |
      sed -E 's/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z ?//; s/(\x1b|\^\[)\[[0-9;]*[A-Za-z]//g')
    if [ -z "$text" ]; then
      echo '  (kein Log, z. B. ein Job, der nur Ergebnisse anderer Jobs auswertet)'
      continue
    fi
    zeilen=$(auszug <<<"$text")
    if [ -z "$zeilen" ] || ohne_meldung "$zeilen"; then
      zeilen=$(grep -v '^\s*$' <<<"$text" | grep -B12 -m1 'Process completed with exit code' || tail -12 <<<"$text")
    fi
    if [ "$zeilen" = "$vorige" ]; then
      echo "  wie $vorige_jobs"
      continue
    fi
    vorige=$zeilen
    vorige_jobs=$job
    anzahl=$(wc -l <<<"$zeilen")
    head -n "$MAX" <<<"$zeilen" | sed 's/^/  /'
    [ "$anzahl" -gt "$MAX" ] && echo "  … $((anzahl - MAX)) weitere Zeilen (-n für mehr)"
  done
  echo
  echo "Vollständiges Log: $log"
done
exit 1
