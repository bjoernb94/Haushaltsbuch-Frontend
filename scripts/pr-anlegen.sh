#!/usr/bin/env bash
# Legt den PR für den aktuellen Branch an: pusht ihn, setzt Label (nach Präfix), Milestone (aus dem
# Issue) und „Closes #<n>“ und übernimmt die Checkliste aus .github/pull_request_template.md.
#
# Aufruf: scripts/pr-anlegen.sh [Optionen] <datei>
#   <datei>           Text für „Worum geht es?“ (Markdown)
#   -t <titel>        Titel; ohne: Betreff des ersten Commits auf dem Branch
#   -x <stichwort>    Punkt der Checkliste abhaken, der <stichwort> enthält (mehrfach), z. B. -x Tests -x Doku
#   -m <milestone>    Milestone, wenn der Branch keine Issue-Nummer trägt
#   -n <text>         Absatz nach der Checkliste, z. B. zu Screenshots
#   --claude          Hinweis „Generated with Claude Code“ am Ende
#   --trocken         nur Titel, Label, Milestone und Text zeigen, nichts pushen oder anlegen
#
# Label je Präfix (Release Notes): feature/ → enhancement, fix/ → bug, docs/ → documentation,
# chore/ → technisch. „Label und Milestone gesetzt“ hakt das Skript selbst ab.
set -euo pipefail

ORDNER=$(cd "$(dirname "$0")/.." && pwd)
VORLAGE="$ORDNER/.github/pull_request_template.md"

titel=""
milestone=""
nachsatz=""
claude=0
trocken=0
stichworte=()

hilfe() {
  sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    -t) titel=${2:?-t braucht einen Titel}; shift ;;
    -x) stichworte+=("${2:?-x braucht ein Stichwort}"); shift ;;
    -m) milestone=${2:?-m braucht einen Milestone}; shift ;;
    -n) nachsatz=${2:?-n braucht einen Text}; shift ;;
    --claude) claude=1 ;;
    --trocken) trocken=1 ;;
    -h | --help) hilfe; exit 0 ;;
    -*) echo "Unbekannte Option: $1" >&2; exit 2 ;;
    *) break ;;
  esac
  shift
done

datei=${1:-}
if [ -z "$datei" ] || [ ! -f "$datei" ]; then
  hilfe >&2
  exit 2
fi

branch=$(git branch --show-current)
if [ "$branch" = "main" ] || [ -z "$branch" ]; then
  echo 'Nicht auf main: PRs kommen von einem eigenen Branch (CLAUDE.md, Git workflow).' >&2
  exit 1
fi

praefix=${branch%%/*}
case "$praefix" in
  feature) label=enhancement ;;
  fix) label=bug ;;
  docs) label=documentation ;;
  chore) label=technisch ;;
  *) echo "Branch „${branch}“ beginnt nicht mit feature/, fix/, docs/ oder chore/." >&2; exit 1 ;;
esac

issue=""
if [[ "$branch" =~ ^[a-z]+/([0-9]+)- ]]; then
  issue=${BASH_REMATCH[1]}
  if [ -z "$milestone" ]; then
    milestone=$(gh issue view "$issue" --json milestone -q '.milestone.title // ""')
  fi
fi
if [ -z "$milestone" ]; then
  echo 'Kein Milestone: Das Issue hat keinen, oder der Branch trägt keine Issue-Nummer. Mit -m angeben.' >&2
  exit 1
fi

git fetch -q origin main
if [ -z "$(git log --oneline origin/main..HEAD)" ]; then
  echo "Der Branch hat keine Commits gegenüber origin/main." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo 'Hinweis: nicht committete Änderungen bleiben außen vor:' >&2
  git status --short >&2
fi
[ -z "$titel" ] && titel=$(git log --reverse --format=%s origin/main..HEAD | head -1)

# Checkliste aus der Vorlage; Punkte mit einem der Stichwörter und „Label und Milestone“ abgehakt.
checkliste=""
while IFS= read -r zeile; do
  [[ "$zeile" == '- [ ] '* ]] || continue
  haken=0
  [[ "$zeile" == *'Label und Milestone'* ]] && haken=1
  for wort in ${stichworte[@]+"${stichworte[@]}"}; do
    [[ "$zeile" == *"$wort"* ]] && haken=1
  done
  [ $haken -eq 1 ] && zeile="- [x] ${zeile#- \[ \] }"
  checkliste+="$zeile"$'\n'
done <"$VORLAGE"

for wort in ${stichworte[@]+"${stichworte[@]}"}; do
  grep -qF -- "$wort" <<<"$checkliste" || { echo "Kein Punkt der Checkliste enthält „${wort}“." >&2; exit 1; }
done

text="## Worum geht es?"$'\n\n'"$(cat "$datei")"$'\n\n'
[ -n "$issue" ] && text+="Closes #$issue"$'\n\n'
text+="## Checkliste"$'\n\n'"$checkliste"
[ -n "$nachsatz" ] && text+=$'\n'"$nachsatz"$'\n'
[ $claude -eq 1 ] && text+=$'\n''🤖 Generated with [Claude Code](https://claude.com/claude-code)'$'\n'

if [ $trocken -eq 1 ]; then
  printf 'Titel:     %s\nLabel:     %s\nMilestone: %s\n\n%s' "$titel" "$label" "$milestone" "$text"
  exit 0
fi

git push -q -u origin "$branch"
gh pr create --base main --head "$branch" --title "$titel" --label "$label" --milestone "$milestone" \
  --body-file - <<<"$text"
