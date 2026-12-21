import type { DiagnosticDefinition } from "./index.ts";

const ss4003 = {
  code: "SS4003",
  severity: "warning",
  message: (display: string) =>
    `This element is hidden, but it is still displayed: a stylesheet gives it \`display: ${display}\`.\nThe \`hidden\` attribute loses to any \`display\` rule of the site.`,
  fix: (_display: string) => "[hidden] { display: none !important; }",
} satisfies DiagnosticDefinition<[display: string]>;

export default ss4003;
