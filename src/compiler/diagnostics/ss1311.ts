import type { DiagnosticDefinition } from "./index.ts";

const ss1311 = {
  code: "SS1311",
  severity: "error",
  message: (tag: string) =>
    `\`<${tag}>\` calls \`$client\`, and it is in a row of a list held in state.\nThe browser removes such a row when its item goes, and a \`$client\` body has no cleanup, so nothing would stop what it started.`,
  fix: (tag: string) => `Use \`$effect\` in \`<${tag}>\` and return a function that stops what it starts, or do this in the component that owns the list.`,
} satisfies DiagnosticDefinition<[tag: string]>;

export default ss1311;
