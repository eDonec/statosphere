import type { DiagnosticDefinition } from "./index.ts";

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string) =>
    `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (_found: string, _path: string) => "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string]>;

export default ss2020;
