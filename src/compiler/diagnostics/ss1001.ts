import type { DiagnosticDefinition } from "./index.ts";

const ss1001 = {
  code: "SS1001",
  severity: "error",
  message: (name: string) =>
    `\`${name}\` is a live component and must return one HTML element.\nThe root element is where the instance lives: the compiler writes its id there and the script attaches to it.`,
  fix: (_name: string) => "Wrap what it returns in one element, for example `<div>…</div>`.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1001;
