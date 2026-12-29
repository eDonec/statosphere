import type { DiagnosticDefinition } from "./index.ts";

const ss2070 = {
  code: "SS2070",
  severity: "error",
  message: (stack: readonly string[], prop: string, reads: string) =>
    `\`<${stack.at(-1)}>\` is given \`${prop}\`, a function that the build calls with \`${reads}\`, which follows state here.\nThe browser has no copy of what the function makes, so the page would keep the first text. The components from the outermost: ${stack.map((name) => `\`${name}\``).join(" > ")}.`,
  fix: (_stack: readonly string[], prop: string, _reads: string) => `Leave \`${prop}\` out of this use and format the value where the state is, or give the component around it a value that does not change.`,
} satisfies DiagnosticDefinition<[stack: readonly string[], prop: string, reads: string]>;

export default ss2070;
