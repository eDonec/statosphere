import type { DiagnosticDefinition } from "./index.ts";

const ss1134 = {
  code: "SS1134",
  severity: "error",
  message: (what: string, _bare?: string) =>
    `Client code reaches ${what}, which exists only at build time.\nThis code is bundled for the browser, where Node modules and \`process\` do not exist.`,
  fix: (_what: string, bare?: string) =>
    bare === undefined
      ? "Read the value into a local in the component body; it is then captured into the page."
      : `Install a package named \`${bare}\` that runs in the browser (\`npm install ${bare}\`), or remove the import from client code.`,
} satisfies DiagnosticDefinition<[what: string, bare?: string]>;

export default ss1134;
