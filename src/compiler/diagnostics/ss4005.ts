import type { DiagnosticDefinition } from "./index.ts";

const ss4005 = {
  code: "SS4005",
  severity: "warning",
  message: (key: string) =>
    `${key.startsWith('"') ? `Two rows of this list have the key ${key}` : `A row of this list has the key \`${key}\``}.\nThe browser finds each row by its key, so a row that shares one can be made again at every change and lose the focus and what was typed in it.`,
  fix: (_key: string) => "Use a field that every item has and that is unique in the list, such as an id.",
} satisfies DiagnosticDefinition<[key: string]>;

export default ss4005;
