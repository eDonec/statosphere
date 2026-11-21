#!/usr/bin/env bash
set -uo pipefail

[ -n "${STATOSPHERE_SKIP_CONTEXT:-}" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -f SPEC.md ] || exit 0

SECTIONS="1 2 3 26 28"

echo "Below are the sections of SPEC.md that frame every task: 1 (Principles), 2 (Goals and non-goals), 3 (Glossary), 26 (Milestones) and 28 (Open questions). SPEC.md binds behaviour and the rest of it is NOT loaded: read in full the sections a task implements, section 20 for its diagnostic codes and section 25 for its ceilings. How it is built is in docs/designs/statosphere-1.0.md; each milestone's tasks are in its file under docs/milestones/."
echo

awk -v wanted="$SECTIONS" '
  BEGIN { n = split(wanted, list, " "); for (i = 1; i <= n; i++) keep[list[i]] = 1 }
  /^```/ { fenced = !fenced }
  !fenced && /^## / {
    number = $2
    sub(/\.$/, "", number)
    printing = (number in keep)
  }
  printing { print }
' SPEC.md

echo
echo "Below is the current Architecture.md. It describes what is built and binds nothing:"
echo
cat Architecture.md 2>/dev/null || echo "(Architecture.md does not exist yet: nothing is built.)"
exit 0
