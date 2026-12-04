#!/usr/bin/env bash
# One tracking issue for a scheduled check, instead of a red run nobody opens.
#
#   scripts/track-issue.sh fail <title> <body-file>   open it, or replace its body
#   scripts/track-issue.sh pass <title>               close it again
#
# The issue is identified by its exact title plus the marker this script writes into the body, so
# an issue a person opened with the same title is never edited or closed. The label is for triage.
# The lookup searches by title and falls back to the open list, so a tracker with more open issues
# than one page cannot hide the issue and produce a duplicate.
# A passing run leaves the issue open when its most recent reopen was by a person.
#
# `gh` is authenticated by GH_TOKEN, which the workflow passes from `github.token`; the body file is
# whatever the caller wrote (the size report, or a short note with the run link).
set -euo pipefail

mode=${1:-}
title=${2:-}
body=${3:-}
case "$mode" in
  fail|pass) ;;
  *) echo "usage: track-issue.sh <fail|pass> <title> [body-file]" >&2; exit 2 ;;
esac
[ -n "$title" ] || { echo "track-issue: a title is required" >&2; exit 2; }
if [ "$mode" = fail ] && { [ -z "$body" ] || [ ! -f "$body" ]; }; then
  echo "track-issue: fail needs a body file" >&2
  exit 2
fi

label=${TRACK_LABEL:-ci-tracking}
marker='<!-- aurora-track -->'
run_url="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-unknown}"

escaped=${title//\\/\\\\}
escaped=${escaped//\"/\\\"}
# The marker, not the title alone, decides what belongs to this script. The lookup asks GitHub to
# search rather than paging the tracker: a busy repository has more open issues than any --limit.
query=$(printf '%s' "$title" | tr -d '"\\')
number=$(gh issue list --state open --search "\"$query\" in:title" --limit 50 --json number,title,body \
  --jq ".[] | select(.title == \"$escaped\" and (.body | contains(\"$marker\"))) | .number" \
  2>/dev/null | head -1 || true)
if [ -z "$number" ]; then
  # Search is fuzzy and can miss a punctuation-heavy title, so fall back to the open list.
  number=$(gh issue list --state open --limit 200 --json number,title,body \
    --jq ".[] | select(.title == \"$escaped\" and (.body | contains(\"$marker\"))) | .number" \
    2>/dev/null | head -1 || true)
fi

if [ "$mode" = fail ]; then
  tmp=$(mktemp)
  trap 'rm -f "$tmp"' EXIT
  if grep -qF "$marker" "$body"; then
    cp "$body" "$tmp"
  else
    { printf '%s\n' "$marker"; cat "$body"; } > "$tmp"
  fi
  if [ -n "$number" ]; then
    gh issue edit "$number" --body-file "$tmp"
    echo "track-issue: updated #$number"
  else
    gh label create "$label" --color 0e8a16 \
      --description "Opened by a scheduled workflow; closed when it passes" >/dev/null 2>&1 || true
    gh issue create --title "$title" --body-file "$tmp" --label "$label"
    echo "track-issue: opened the tracking issue"
  fi
  exit 0
fi

if [ -z "$number" ]; then
  echo "track-issue: no open tracking issue"
  exit 0
fi

# The timeline is oldest first and paginated, so the last reopened event is the current owner.
# (`--slurp` cannot be combined with `--jq`; per-page output still concatenates in order.)
reopened=$(gh api --paginate "repos/${GITHUB_REPOSITORY:-}/issues/$number/timeline?per_page=100" \
  --jq '.[] | select(.event == "reopened") | .actor.type' 2>/dev/null | tail -1 || true)
if [ "$reopened" = "User" ]; then
  gh issue comment "$number" --body "The scheduled run passes again: $run_url. This issue was reopened by a person, so it is left open."
  echo "track-issue: #$number was reopened by a person; left open"
  exit 0
fi

gh issue close "$number" --comment "The scheduled run passes again: $run_url"
echo "track-issue: closed #$number"
