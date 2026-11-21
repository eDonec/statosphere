import type { DiagnosticDefinition } from "./index.ts";

const ss1011 = {
  code: "SS1011",
  severity: "error",
  message: (tag: string) =>
    `\`<${tag}>\` is a void element and cannot have children.\nHTML writes a void element with no closing tag, so a browser would place these children after it, not inside it.`,
  fix: (tag: string) => `Write \`<${tag} />\` and move its children next to it.`,
} satisfies DiagnosticDefinition<[tag: string]>;

export default ss1011;
