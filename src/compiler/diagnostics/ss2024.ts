import type { DiagnosticDefinition } from "./index.ts";
import { byName } from "./words.ts";

const ss2024 = {
  code: "SS2024",
  severity: "warning",
  message: (name: string, _part?: string) => `Client code reads \`${name}\`, which a timer or a promise changed in the build after its module had loaded.\nWhen that happens in the browser, if it does at all, is not known, so the page may show another value than the browser has.`,
  fix: (name: string, part?: string) => `Let the module wait for the value before it ends, \`export const ${name} = await …;\`, and give it to the component as a prop. Or let client code ask for it, in an \`$effect\` or a \`$resource\`.${byName(part)}`,
} satisfies DiagnosticDefinition<[name: string, part?: string]>;

export default ss2024;
