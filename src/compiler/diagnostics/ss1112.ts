import type { DiagnosticDefinition } from "./index.ts";

const ss1112 = {
  code: "SS1112",
  severity: "error",
  message: (name: string) =>
    `The ref \`${name}\` is placed on no element.\nNothing in the page would match it, so \`${name}\` would have no value in the browser.`,
  fix: (name: string) => `Add \`ref={${name}}\` to an element of this component, or remove \`${name}\`.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1112;
