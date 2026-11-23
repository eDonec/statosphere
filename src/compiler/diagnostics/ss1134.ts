import type { DiagnosticDefinition } from "./index.ts";

const ss1134 = {
  code: "SS1134",
  severity: "error",
  message: (what: string) =>
    `Client code reaches ${what}, which exists only at build time.\nThis code is bundled for the browser, where Node modules and \`process\` do not exist.`,
  fix: (_what: string) => "Read the value into a local in the component body; it is then captured into the page.",
} satisfies DiagnosticDefinition<[what: string]>;

export default ss1134;
