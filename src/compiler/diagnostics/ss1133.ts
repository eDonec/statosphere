import type { DiagnosticDefinition } from "./index.ts";

const ss1133 = {
  code: "SS1133",
  severity: "error",
  message: (name: string) =>
    `Client code assigns to \`${name}\`, a build-time value.\nThe browser holds a copy read from the page; assigning to it updates nothing.`,
  fix: (name: string) => `let ${name}State = $state(${name});`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1133;
