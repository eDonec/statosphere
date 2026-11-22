import type { DiagnosticDefinition } from "./index.ts";

const ss1102 = {
  code: "SS1102",
  severity: "error",
  message: (name: string, method: string, _assignment: string) =>
    `State \`${name}\` is changed in place by ${method}.\nThe page is updated when a state variable is assigned; a change inside its value is not seen.`,
  fix: (_name: string, _method: string, assignment: string) => assignment,
} satisfies DiagnosticDefinition<[name: string, method: string, assignment: string]>;

export default ss1102;
