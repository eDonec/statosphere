import type { DiagnosticDefinition } from "./index.ts";

const ss1410 = {
  code: "SS1410",
  severity: "error",
  message: (component: string) =>
    `\`use\` is on the root of the live component \`${component}\`.\nThat element already starts the component's own script, and one root can start only one.`,
  fix: (component: string) => `Put \`use\` on an element inside the root, or on an element around \`<${component}>\`.`,
} satisfies DiagnosticDefinition<[component: string]>;

export default ss1410;
