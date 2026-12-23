import type { DiagnosticDefinition } from "./index.ts";

const ss1311 = {
  code: "SS1311",
  severity: "error",
  message: (tag: string, what: string) =>
    `\`<${tag}>\` ${what}, and it is in a row of a list held in state.\nThe browser removes such a row when its item goes, and a row has no clean-up for what this needs.`,
  fix: (tag: string) =>
    `Do this in the component that owns the list, and pass \`<${tag}>\` what it shows as props. State, derived constants and handlers may stay in \`<${tag}>\`, and a handler may call a function that the module of a store exports.`,
} satisfies DiagnosticDefinition<[tag: string, what: string]>;

export default ss1311;
