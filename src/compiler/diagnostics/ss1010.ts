import type { DiagnosticDefinition } from "./index.ts";

const ss1010 = {
  code: "SS1010",
  severity: "error",
  message: (name: string, html: string, _written: string) =>
    `\`${name}\` is React's name for an attribute; HTML calls it \`${html}\`.\nStatoSphere writes attributes as HTML names them, so \`${name}\` would reach the page as an attribute no browser reads.`,
  fix: (_name: string, _html: string, written: string) => written,
} satisfies DiagnosticDefinition<[name: string, html: string, written: string]>;

export default ss1010;
