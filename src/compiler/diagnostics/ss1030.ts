import type { DiagnosticDefinition } from "./index.ts";

const ss1030 = {
  code: "SS1030",
  severity: "error",
  message: (name: string) =>
    `\`<Head>\` content reads state \`${name}\`.\nThe head is written once at build time and no script updates it.`,
  fix: (_name: string) => "Use a build-time value here.",
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1030;
