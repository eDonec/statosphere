import type { DiagnosticDefinition } from "./index.ts";
import { built } from "./print.ts";

const ss2002 = {
  code: "SS2002",
  severity: "error",
  message: (file: string, route: string, _params: readonly string[]) =>
    `\`${file}\` has the dynamic route \`${route}\` but exports no \`paths\` function.\nWithout \`paths\` the build cannot know which ${built(file)}s the route has, so it would build none.`,
  fix: (_file: string, _route: string, params: readonly string[]) =>
    `export const paths = async () => [{ params: { ${params.map((name) => `${/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)}: "..."`).join(", ")} } }];`,
} satisfies DiagnosticDefinition<[file: string, route: string, params: readonly string[]]>;

export default ss2002;
