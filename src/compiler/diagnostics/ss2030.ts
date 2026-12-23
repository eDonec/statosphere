import type { DiagnosticDefinition } from "./index.ts";

const ss2030 = {
  code: "SS2030",
  severity: "error",
  message: (component: string, context: string, load: string) =>
    `\`${component}\` uses the live context \`${context}\`, and the component that provides it is loaded with \`${load}\`.\nA provider attaches before the components that read it, so it cannot wait for its strategy.`,
  fix: (_component: string, context: string, _load: string) => `Remove \`load\` where the component that provides \`${context}\` is used.`,
} satisfies DiagnosticDefinition<[component: string, context: string, load: string]>;

export default ss2030;
