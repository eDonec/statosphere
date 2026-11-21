#!/usr/bin/env bash
set -euo pipefail

input="$(cat)"

if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true

git rev-parse --verify HEAD >/dev/null 2>&1 || exit 0

changed="$(git status --porcelain --untracked-files=all 2>/dev/null)" || exit 0
[ -z "$changed" ] && exit 0

relevant=0
notes_touched=0

while IFS= read -r line; do
  [ -z "$line" ] && continue
  path="${line:3}"
  case "$path" in *" -> "*) path="${path##* -> }" ;; esac
  path="${path%\"}"; path="${path#\"}"

  case "$path" in
    docs/code-notes.md) notes_touched=1 ;;
    biome.json|lint-rules/*) relevant=1 ;;
    test/invariants.test.ts|test/sizes.test.ts|test/lint-rule.test.ts) relevant=1 ;;
  esac
done <<EOF2
$changed
EOF2

[ "$notes_touched" -eq 1 ] && exit 0
[ "$relevant" -eq 0 ] && exit 0

cat <<'JSON'
{"decision":"block","reason":"Rule-bearing files changed (biome.json, lint-rules/**, test/invariants.test.ts, test/sizes.test.ts or test/lint-rule.test.ts) but docs/code-notes.md was not updated. Source files carry almost no comments, so the rule, gotcha or invariant behind this change lives in docs/code-notes.md under the matching section. Add or amend the bullet now (use the add-invariant skill when the change introduces or alters an enforced invariant). A changed byte ceiling is an owner decision that changes SPEC.md section 25.1 first. If this change genuinely alters no rule, state that briefly and stop."}
JSON
exit 0
