#!/usr/bin/env bash
set -uo pipefail

[ -n "${STATOSPHERE_SKIP_CONTEXT:-}" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -f SPEC.md ] || exit 0

milestone="$(ls docs/milestones/m*.md | sort -V | tail -1)"

echo "AGENTS.md holds the rules. Nothing of SPEC.md or Architecture.md is loaded; read what the task needs."
echo
echo "Current milestone file: $milestone"
echo
echo "Sections of SPEC.md, as line and title (sed -n 'from,top' SPEC.md prints one):"
grep -nE '^## [0-9]+\.' SPEC.md | sed 's/:## /  /'
echo
echo "Rules of a file before you change it: npm run notes -- <file>"
