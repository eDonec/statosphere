#!/usr/bin/env bash
set -uo pipefail

MAX_ATTEMPTS=5

input="$(cat)"
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0

git rev-parse --verify HEAD >/dev/null 2>&1 || exit 0
[ -f biome.json ] || exit 0
[ -e node_modules/.bin/biome ] || exit 0

sid="$(printf '%s' "$input" | grep -o '"session_id"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*"\([^"]*\)"$/\1/')"
[ -z "$sid" ] && sid="default"
counter="${TMPDIR:-/tmp}/stato-lintfix-${sid//[^A-Za-z0-9_.-]/_}.cnt"
reset_counter() { rm -f "$counter" 2>/dev/null || true; }

changed="$(git status --porcelain --untracked-files=all 2>/dev/null)" || { reset_counter; exit 0; }
[ -z "$changed" ] && { reset_counter; exit 0; }

lint_files=()
while IFS= read -r line; do
  [ -z "$line" ] && continue
  path="${line:3}"
  case "$path" in *" -> "*) path="${path##* -> }" ;; esac
  path="${path%\"}"; path="${path#\"}"
  [ -f "$path" ] || continue
  case "$path" in
    fixtures/*|dist/*|node_modules/*|src/types/jsx.d.ts) continue ;;
  esac
  case "$path" in
    *.ts|*.tsx|*.js|*.mjs|*.cjs) lint_files+=("$path") ;;
  esac
done <<EOF
$changed
EOF

[ ${#lint_files[@]} -eq 0 ] && { reset_counter; exit 0; }

if eout="$(npx --no-install biome lint --write --no-errors-on-unmatched "${lint_files[@]}" 2>&1)"; then
  reset_counter
  exit 0
fi

attempts=0
[ -f "$counter" ] && attempts="$(cat "$counter" 2>/dev/null || echo 0)"
case "$attempts" in ''|*[!0-9]*) attempts=0 ;; esac
attempts=$((attempts + 1))

if [ "$attempts" -ge "$MAX_ATTEMPTS" ]; then
  reset_counter
  {
    echo "lint-fix hook: still failing after ${attempts} attempts, not blocking again so you are not stuck."
    echo "Remaining problems (resolve them or tell the user):"
    echo
    printf '%s\n' "$eout"
  } >&2
  exit 0
fi

printf '%s' "$attempts" > "$counter"
{
  echo "Biome lint --write ran on the changed files, but problems remain that need a manual fix before you finish:"
  echo
  printf '%s\n' "$eout"
  echo
  echo "Fix the errors above, then finish again; this hook will re-verify."
  echo "Files under fixtures/ are never linted or rewritten: expected output is compared byte for byte."
} >&2
exit 2
