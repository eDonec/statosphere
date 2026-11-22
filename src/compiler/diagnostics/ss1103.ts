import type { DiagnosticDefinition } from "./index.ts";

const ss1103 = {
  code: "SS1103",
  severity: "error",
  message: (name: string, count: number) =>
    `\`${name}\` declares ${count} state variables; the limit is 31.\nEach state variable takes one bit of a 32-bit mask.`,
  fix: (_name: string, _count: number) => "Group related values into one state object, or split the component.",
} satisfies DiagnosticDefinition<[name: string, count: number]>;

export default ss1103;
