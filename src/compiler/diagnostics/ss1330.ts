import type { DiagnosticDefinition } from "./index.ts";

const ss1330 = {
  code: "SS1330",
  severity: "error",
  message: (name: string) =>
    `A \`load\` on \`<${name}>\` stands in a row or a side that the browser makes, where the component shows what follows state.\nThe browser has the first values when it makes the row or the side, and the component would show them only once its script has come.`,
  fix: (name: string) =>
    `Remove the \`load\` from \`<${name}>\`, or write it on a component that holds the whole row or side, or the list.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1330;
