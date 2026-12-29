import type { DiagnosticDefinition } from "./index.ts";

const ss1105 = {
  code: "SS1105",
  severity: "error",
  message: (declared: string, name: string, _initialiser: string) =>
    `\`${declared}\` reads state \`${name}\` but is a plain declaration.\nIt would be computed once at build time and never updated.`,
  fix: (declared: string, _name: string, initialiser: string) =>
    initialiser.includes("$id()") ? `const made = $id();\nconst ${declared} = $derived(${initialiser.replaceAll("$id()", "made")});` : `const ${declared} = $derived(${initialiser});`,
} satisfies DiagnosticDefinition<[declared: string, name: string, initialiser: string]>;

export default ss1105;
