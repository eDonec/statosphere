#!/usr/bin/env bash
set -euo pipefail

input="$(cat)"

if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true

git rev-parse --verify HEAD >/dev/null 2>&1 || exit 0

changed="$(git status --porcelain 2>/dev/null)" || exit 0
[ -z "$changed" ] && exit 0

relevant=0
arch_touched=0

while IFS= read -r line; do
  [ -z "$line" ] && continue
  code="${line:0:2}"
  path="${line:3}"
  case "$path" in *" -> "*) path="${path##* -> }" ;; esac
  path="${path%\"}"; path="${path#\"}"

  case "$path" in
    Architecture.md|README.md|examples/*/README.md)
      arch_touched=1
      continue ;;
  esac

  case "$path" in
    package.json|examples/*/package.json)
      relevant=1 ;;
    tsconfig.json|tsconfig.check.json|src/client/tsconfig.json|src/dev/browser/tsconfig.json|biome.json|playwright.config.ts)
      relevant=1 ;;
    .github/workflows/*)
      relevant=1 ;;
  esac

  case "$code" in
    "??")
      case "$path" in
        src/|src/*/|examples/|examples/*/|lint-rules/|scripts/|test/|fixtures/) relevant=1 ;;
      esac ;;
    *D*|*R*)
      case "$path" in
        src/*) relevant=1 ;;
      esac ;;
  esac
done <<EOF2
$changed
EOF2

[ "$arch_touched" -eq 1 ] && exit 0
[ "$relevant" -eq 0 ] && exit 0

cat <<'JSON'
{"decision":"block","reason":"Boundary files changed (a package.json, a tsconfig.json, biome.json, playwright.config.ts or a GitHub workflow), a new folder appeared under src/, examples/ or the repository root, or a module was removed or renamed under src/, but neither Architecture.md nor a README was updated. Update Architecture.md when a part, a process, a build graph, a public entry point, a dependency or a data flow changed (the keep-architecture-updated skill), and README.md when a command or setup step changed. If neither needs a change, state that briefly and stop."}
JSON
exit 0
