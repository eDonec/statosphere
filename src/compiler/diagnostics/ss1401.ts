import type { DiagnosticDefinition } from "./index.ts";

const ss1401 = {
  code: "SS1401",
  severity: "error",
  message: (field: string, place: string) =>
    `The field \`${field}\` is assigned, and it is read-only.\nIts value belongs to the provider: ${place} gives something other than a \`$state\` that readers may assign.`,
  fix: (field: string) => {
    const name = field.split(".").at(-1) ?? field;
    const on = `on${name.charAt(0).toUpperCase()}${name.slice(1)}Change`;
    return `Give a function in the value too, such as \`value={{ ${name}, ${on} }}\`, call it here with the new value, \`${field.split(".")[0]}.${on}(…)\`, and assign the state in the component that has it. In a \`$context.live\`, a field that is a \`$state\` of every provider can be assigned.`;
  },
} satisfies DiagnosticDefinition<[field: string, place: string]>;

export default ss1401;
