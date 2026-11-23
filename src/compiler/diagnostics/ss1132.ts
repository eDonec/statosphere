import type { DiagnosticDefinition } from "./index.ts";

const source = (variable: string): string => (variable === "" ? "process.env" : `process.env.${variable}`);

const ss1132 = {
  code: "SS1132",
  severity: "error",
  message: (name: string, variable: string) =>
    `Client code reads \`${name}\`, which comes from \`${source(variable)}\`.\nCaptured values are in the page source for every visitor.`,
  fix: (_name: string, variable: string) =>
    variable === ""
      ? "Read each variable client code needs by name from `process.env`, named with `PUBLIC_` if it is safe to publish; keep the rest out of client code."
      : `Rename the variable to \`PUBLIC_${variable}\` if it is safe to publish; otherwise keep it out of client code.`,
} satisfies DiagnosticDefinition<[name: string, variable: string]>;

export default ss1132;
