import type { DiagnosticDefinition } from "./index.ts";

const ss1132 = {
  code: "SS1132",
  severity: "error",
  message: (name: string, variable: string) =>
    `Client code reads \`${name}\`, which comes from \`process.env.${variable}\`.\nCaptured values are in the page source for every visitor.`,
  fix: (_name: string, variable: string) =>
    `Rename the variable to \`PUBLIC_${variable}\` if it is safe to publish; otherwise keep it out of client code.`,
} satisfies DiagnosticDefinition<[name: string, variable: string]>;

export default ss1132;
