import type { DiagnosticDefinition } from "./index.ts";

const ss1400 = {
  code: "SS1400",
  severity: "error",
  message: (context: string, field: string | undefined) =>
    `${field === undefined ? "The value" : `The field \`${field}\` of the value`} of \`<${context}.Provider>\` is not state of this component.\nConsumers read and assign the state behind each field, so the compiler has to see which variable that is.`,
  fix: (context: string, field: string | undefined) =>
    `Write an object literal of \`$state\` variables, such as \`<${context}.Provider value={{ ${field ?? "size"} }}>\` with \`let ${field ?? "size"} = $state(…)\`.`,
} satisfies DiagnosticDefinition<[context: string, field: string | undefined]>;

export default ss1400;
