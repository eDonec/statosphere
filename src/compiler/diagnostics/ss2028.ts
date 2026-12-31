import type { DiagnosticDefinition } from "./index.ts";

interface Unrun {
  name: string;
  text: string;
  line: number;
  file: string;
  component: string;
  shown: string;
  copy?: string | undefined;
}

const ss2028 = {
  code: "SS2028",
  severity: "warning",
  message: ({ name, text, line, file, component, shown, copy }: Unrun) =>
    `The page shows \`${name}\` without the change of ${text === "" || text.includes("`") ? "the statement" : `\`${text}\``} in line ${line}, which only the browser runs.\nOnly client code of \`<${component}>\` needs ${file}, such as a handler, and the build does not run such a module. So \`<${shown}>\`${copy === undefined ? "" : `, by \`${copy}\`,`} may show one value first and another as soon as it changes.`,
  fix: ({ name, file }: Unrun) => `Declare \`${name}\` with its final value. Or import ${file} for its effect in the page, \`import "…";\`, before what reads \`${name}\`: the build then runs it too, so it may not need the browser as it loads.`,
} satisfies DiagnosticDefinition<[one: Unrun]>;

export default ss2028;
