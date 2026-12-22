import type { DiagnosticDefinition } from "./index.ts";

const ss1120 = {
  code: "SS1120",
  severity: "error",
  message: (name: string, found: string) =>
    `\`<${name}>\` is a branch of a condition on state, and its output is not exactly one element: found ${found}.\nThe browser moves a branch in and out of the page as one element, so the rest would be left behind.`,
  fix: (name: string, _found: string) => `<div><${name} /></div>`,
} satisfies DiagnosticDefinition<[name: string, found: string]>;

export default ss1120;
