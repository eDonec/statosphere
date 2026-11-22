import type { DiagnosticDefinition } from "./index.ts";

const ss1101 = {
  code: "SS1101",
  severity: "error",
  message: (name: string) =>
    `State \`${name}\` is assigned in code that runs at build time.\nThe build runs this once; the assignment would never run in the browser.`,
  fix: (_name: string) => "Move the assignment into a handler, or set the initial value in `$state(…)`.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1101;
