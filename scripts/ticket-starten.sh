#!/usr/bin/env bash
# Beginnt die Arbeit an einem Ticket: Branch vom aktuellen main, dann Issue samt Kommentaren und dem
# Stand aller darin genannten Issues und PRs (auch im Backend).
#
# Aufruf: scripts/ticket-starten.sh <typ> [<issue>] <kurzname>
#           typ: feature | fix | docs | chore; Branch <typ>/<issue>-<kurzname> bzw. <typ>/<kurzname>
#         scripts/ticket-starten.sh --zeigen <issue>   nur anzeigen, kein Branch
#
# Der Branch entsteht ohne Upstream (--no-track): Mit origin/main als Upstream ginge ein späteres
# git push direkt nach main.
set -euo pipefail

TYPEN='feature|fix|docs|chore'

hilfe() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
}

# Status einer Referenz wie "#12" oder "inhaber/repo#12": Issue oder PR, Zustand, Milestone, Titel.
status_zeigen() {
  local repo=$1 nummer=$2
  gh api "repos/$repo/issues/$nummer" --jq \
    '[(if .pull_request then "PR" else "Issue" end), (.state | ascii_upcase),
      (.milestone.title // "–"), .title] | @tsv' 2>/dev/null |
    awk -F'\t' -v ref="$3" '{ printf "  %-40s %-5s %-6s %-8s %s\n", ref, $1, $2, $3, $4 }' ||
    printf '  %-40s (nicht gefunden)\n' "$3"
}

# Schreibt Verweise auf GitHub-Issues und -PRs als "inhaber/repo#12" bzw. "#12" (eigenes Repo), damit sie zum
# richtigen Repo aufgelöst werden: Links (der Linktext wie "Frontend #216" fiele sonst als "#216" ins eigene Repo),
# nackte URLs und "Frontend #12"/"Backend #12" ohne Link (Repos inhaber/Haushaltsbuch-Frontend bzw. -Backend).
# Gleich im Backend und im Frontend.
referenzen_vereinheitlichen() {
  local repo=$1
  local basis=${repo%-*}
  sed -E \
    -e 's#\[[^]]*\]\(https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/(issues|pull)/([0-9]+)[^)]*\)#\1\#\3#g' \
    -e 's#https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/(issues|pull)/([0-9]+)#\1\#\3#g' \
    -e "s#(Frontend|Backend) \\#([0-9]+)#$basis-\\1\\#\\2#g" \
    -e "s#(^|[^A-Za-z0-9_.-])$repo\\##\\1\\##g"
}

issue_zeigen() {
  local nummer=$1
  local repo
  repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
  gh issue view "$nummer" --json number,title,state,milestone,labels,body -q \
    '"#\(.number) \(.title)\nStatus: \(.state)  Milestone: \(.milestone.title // "–")  Labels: \([.labels[].name] | join(", "))\n\n\(.body)"'
  echo
  echo '──── Kommentare ────'
  gh issue view "$nummer" --json comments -q \
    '.comments[] | "\n— \(.author.login), \(.createdAt[:10]):\n\(.body)"'
  echo
  echo '──── Genannte Issues und PRs ────'
  local text
  text=$(gh issue view "$nummer" --json body,comments -q '.body, .comments[].body' | referenzen_vereinheitlichen "$repo")
  local referenzen
  referenzen=$(grep -oE '([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)?#[0-9]+\b' <<<"$text" | sort -u || true)
  if [ -z "$referenzen" ]; then
    echo '  (keine)'
    return
  fi
  local ref ziel_repo ziel_nummer
  for ref in $referenzen; do
    ziel_nummer=${ref##*#}
    ziel_repo=${ref%#*}
    [ -z "$ziel_repo" ] && ziel_repo=$repo
    [ "$ziel_repo" = "$repo" ] && [ "$ziel_nummer" = "$nummer" ] && continue
    status_zeigen "$ziel_repo" "$ziel_nummer" "$ref"
  done
}

if [ "${1:-}" = "--zeigen" ]; then
  issue_zeigen "${2:?Issue-Nummer fehlt}"
  exit 0
fi
if [ $# -lt 2 ] || [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  hilfe
  exit 2
fi

typ=$1
if ! [[ "$typ" =~ ^($TYPEN)$ ]]; then
  echo "Typ muss $TYPEN sein, nicht „${typ}“." >&2
  exit 2
fi
if [ $# -eq 3 ]; then
  issue=$2
  kurzname=$3
  [[ "$issue" =~ ^[0-9]+$ ]] || { echo "Issue-Nummer „${issue}“ ist keine Zahl." >&2; exit 2; }
  branch="$typ/$issue-$kurzname"
else
  issue=""
  kurzname=$2
  branch="$typ/$kurzname"
fi
[[ "$kurzname" =~ ^[a-z0-9][a-z0-9-]*$ ]] || {
  echo "Kurzname nur aus Kleinbuchstaben, Ziffern und Bindestrichen: „${kurzname}“." >&2
  exit 2
}

if [ -n "$(git status --porcelain)" ]; then
  echo 'Das Arbeitsverzeichnis hat Änderungen; erst committen oder sichern.' >&2
  git status --short >&2
  exit 1
fi

git fetch -q origin
git switch -q main
git pull -q --ff-only origin main
git switch -q --no-track -c "$branch"
echo "Branch $branch von main ($(git log -1 --format='%h %s'))"

if [ -n "$issue" ]; then
  echo
  issue_zeigen "$issue"
fi
