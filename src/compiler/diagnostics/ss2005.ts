import type { DiagnosticDefinition } from "./index.ts";

const ss2005 = {
  code: "SS2005",
  severity: "error",
  message: (file: string, output: string, builtBy: string) =>
    `\`${file}\` has the output path \`${output}\`, which ${builtBy} also writes.\nThe built file would replace the public one, so the public file would never be served.`,
  fix: (file: string, output: string, builtBy: string) =>
    `Rename or remove \`${file}\`, so that only ${builtBy} writes \`${output}\`.`,
} satisfies DiagnosticDefinition<[file: string, output: string, builtBy: string]>;

export default ss2005;
