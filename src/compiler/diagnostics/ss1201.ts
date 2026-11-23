import type { DiagnosticDefinition } from "./index.ts";

const ss1201 = {
  code: "SS1201",
  severity: "error",
  message: (name: string, prop: string) =>
    `A handler is passed to the component \`<${name}>\` as \`${prop}\`.\nTwo components compile separately, so a function cannot cross from one script to the other in version 1.`,
  fix: (_name: string, _prop: string) => "Handle the event on an element of this component.",
} satisfies DiagnosticDefinition<[name: string, prop: string]>;

export default ss1201;
