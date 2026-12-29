import { compilerAttributes } from "../html-tables.ts";
import type { DiagnosticDefinition } from "./index.ts";

const ss1012 = {
  code: "SS1012",
  severity: "error",
  message: (attribute: string) =>
    `\`${attribute}\` is written by the compiler and cannot be written by hand.\nThe compiler finds elements by it, and a second value would break the lookup.`,
  fix: (_attribute: string) => `Use another \`data-*\` name. The compiler keeps these for itself: ${compilerAttributes.join(", ")}, and names that start with data-p- or data-l-.`,
} satisfies DiagnosticDefinition<[attribute: string]>;

export default ss1012;
