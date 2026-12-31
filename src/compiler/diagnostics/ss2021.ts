import type { DiagnosticDefinition } from "./index.ts";

const ss2021 = {
  code: "SS2021",
  severity: "warning",
  message: (first: string, second: string) => `\`${second}\` runs before \`${first}\`, and by the order of the imports it is to run after it.\nOne of the two is in a circle of modules that import each other, and a module there waits with a top-level \`await\`. The build keeps such a circle in one file, so a value that they compute as they load may be another one here.`,
  fix: (first: string, second: string) => `Put what \`${first}\` and \`${second}\` do as they load into functions, take the \`await\` out of the top of the module, or break the circle: let its modules import what they share from one that imports none of them.`,
} satisfies DiagnosticDefinition<[first: string, second: string]>;

export default ss2021;
