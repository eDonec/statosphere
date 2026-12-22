import type { DiagnosticDefinition } from "./index.ts";

const ss1102 = {
  code: "SS1102",
  severity: "error",
  message: (name: string | undefined, method: string, _assignment: string) =>
    name === undefined ? `The array of this list is changed in place by ${method}.\nThe browser finds the rows by the order the build read, and a call that changes the array loses it.` :
    `State \`${name}\` is changed in place by ${method}.\nThe page is updated when a state variable is assigned; a change inside its value is not seen.`,
  fix: (_name: string | undefined, _method: string, assignment: string) => assignment,
} satisfies DiagnosticDefinition<[name: string | undefined, method: string, assignment: string]>;

export default ss1102;
