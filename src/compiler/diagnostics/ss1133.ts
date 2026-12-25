import type { DiagnosticDefinition } from "./index.ts";

const ss1133 = {
  code: "SS1133",
  severity: "error",
  message: (name: string, _initial: string | undefined) =>
    `Client code assigns to \`${name}\`, a build-time value.\nThe browser holds a copy read from the page; assigning to it updates nothing.`,
  fix: (name: string, initial: string | undefined) => (initial === undefined ? `let ${name}State = $state(${name});` : `let ${name} = $state(${initial});`),
} satisfies DiagnosticDefinition<[name: string, initial: string | undefined]>;

export default ss1133;
