import type { DiagnosticDefinition } from "./index.ts";

const ss1104 = {
  code: "SS1104",
  severity: "error",
  message: (name: string) =>
    `This statement reads state \`${name}\` in the component body.\nThe body runs once at build time, so the statement never runs again when \`${name}\` changes.`,
  fix: (_name: string) => "Put the logic in `$derived(…)` or in a handler.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1104;
