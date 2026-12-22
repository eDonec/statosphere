import type { DiagnosticDefinition } from "./index.ts";

const ss1301 = {
  code: "SS1301",
  severity: "error",
  message: (tag: string) =>
    `The row \`<${tag}>\` of this list has no \`key\`.\nThe key names the row, so the build can check that no two rows are the same one.`,
  fix: (tag: string) => `<${tag} key={item.id}>`,
} satisfies DiagnosticDefinition<[tag: string]>;

export default ss1301;
