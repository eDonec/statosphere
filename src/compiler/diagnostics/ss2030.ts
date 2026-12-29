import type { DiagnosticDefinition } from "./index.ts";

const ss2030 = {
  code: "SS2030",
  severity: "error",
  message: (component: string, context: string) =>
    `\`${component}\` reads the live context \`${context}\` in a row of a client list, and the component that provides it starts later than the list.\nThe list starts its rows, so \`${context}\` would not be there yet.`,
  fix: (_component: string, context: string) => `Read \`${context}\` with \`$use\` in the component that holds the list too, which then waits for the provider, or remove \`load\` from the provider.`,
} satisfies DiagnosticDefinition<[component: string, context: string]>;

export default ss2030;
