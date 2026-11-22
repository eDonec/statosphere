import type { DiagnosticDefinition } from "./index.ts";

const ss1012 = {
  code: "SS1012",
  severity: "error",
  message: (attribute: string) =>
    `\`${attribute}\` is written by the compiler and cannot be written by hand.\nThe compiler finds elements by it, and a second value would break the lookup.`,
  fix: (_attribute: string) => "Use a `data-*` name outside the list of SPEC.md section 7.5.",
} satisfies DiagnosticDefinition<[attribute: string]>;

export default ss1012;
