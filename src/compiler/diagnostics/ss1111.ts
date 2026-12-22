import type { DiagnosticDefinition } from "./index.ts";

const ss1111 = {
  code: "SS1111",
  severity: "error",
  message: (name: string) =>
    `This code reads the ref \`${name}\`, and the build evaluates it.\nA ref is an element of the page in the browser; at build time there is only HTML text, so \`${name}\` has no value.`,
  fix: (name: string) => `Read \`${name}\` in an event handler, \`$effect\` or \`$client\`, or in a function only they call.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1111;
