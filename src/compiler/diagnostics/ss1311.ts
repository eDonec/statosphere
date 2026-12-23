import type { DiagnosticDefinition } from "./index.ts";

const ss1311 = {
  code: "SS1311",
  severity: "error",
  message: (tag: string) =>
    `\`<${tag}>\` is a live component in a row of a list held in state.\nThe browser makes these rows, and a live component starts from HTML that the build wrote, so a new row would hold one that never starts.`,
  fix: (tag: string) =>
    `Write the elements of \`<${tag}>\` in the row, and keep what each row remembers in the component that owns the list, by key: let expanded = $state<string | null>(null)`,
} satisfies DiagnosticDefinition<[tag: string]>;

export default ss1311;
