import type { DiagnosticDefinition } from "./index.ts";

const ss1130 = {
  code: "SS1130",
  severity: "error",
  message: (key: string, type: string) =>
    `The key \`${key}\` has the type \`${type}\`, so the compiler cannot tell which fields client code reads.\nOnly the fields that are read are written into the page, and a finite union of string literals names them.`,
  fix: (key: string, type: string) =>
    /^(number|-?[\d.]+)( \||$)/.test(type)
      ? `Read a character of a text with \`.at(${key})\`. Keep other values in an array, which client code reads by number.`
      : `Give \`${key}\` a union type, such as \`"name" | "team"\`.`,
} satisfies DiagnosticDefinition<[key: string, type: string]>;

export default ss1130;
