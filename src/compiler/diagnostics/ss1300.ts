import type { DiagnosticDefinition } from "./index.ts";

const ss1300 = {
  code: "SS1300",
  severity: "error",
  message: (found: string) =>
    `A row of this list is ${found}, not one host element.\nThe browser shows, hides and moves a row as one element that this component wrote.`,
  fix: (_found: string) => "Return one host element with a `key` from the callback, and put the rest inside it: `<li key={item.id}>…</li>`.",
} satisfies DiagnosticDefinition<[found: string]>;

export default ss1300;
