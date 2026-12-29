import type { DiagnosticDefinition } from "./index.ts";

const ss1400 = {
  code: "SS1400",
  severity: "error",
  message: (context: string, entry: boolean) =>
    `${entry ? "This entry in the value" : "The value"} of \`<${context}.Provider>\` ${entry ? "has no name the compiler can read" : "is not an object literal"}.\nReaders in the browser follow the fields one by one, so the compiler has to see the name and the value of each.`,
  fix: (context: string) =>
    `Write an object literal with a name for each field, such as \`<${context}.Provider value={{ size, onSizeChange }}>\`. An expression is a field like any other: \`{ label: open ? "Close" : "Open" }\`.`,
} satisfies DiagnosticDefinition<[context: string, entry: boolean]>;

export default ss1400;
