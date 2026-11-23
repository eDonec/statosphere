import type { DiagnosticDefinition } from "./index.ts";

const ss1002 = {
  code: "SS1002",
  severity: "error",
  message: (name: string) =>
    `Client code reads \`${name}\`, a promise.\nOnly JSON values can be written into the page for the browser to read.`,
  fix: (_name: string) => "`await` it in the component body and read the result.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1002;
