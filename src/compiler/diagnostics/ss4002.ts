import type { DiagnosticDefinition } from "./index.ts";

const ss4002 = {
  code: "SS4002",
  severity: "warning",
  message: (component: string) =>
    `This effect of \`${component}\` keeps assigning state that an effect reads: one flush ran 100 passes and was ended.\nEach new value runs the effects again, so a build, which has no such limit, would hang the page here.`,
  fix: (_component: string) => "Assign the state only when its value has to change, or compute the value with `$derived(…)`.",
} satisfies DiagnosticDefinition<[component: string]>;

export default ss4002;
