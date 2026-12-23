import type { DiagnosticDefinition } from "./index.ts";

const ss1140 = {
  code: "SS1140",
  severity: "error",
  message: (prop: string, tag: string) =>
    `The prop \`${prop}\` of \`<${tag}>\` reads state, and \`${tag}\` does not declare it live.\nIt would be written once by the build and never change when the state does.`,
  fix: (prop: string, tag: string) =>
    `Declare it as \`${prop}: Live<…>\` in the props type of \`${tag}\`, with \`import type { Live } from "statosphere"\`.`,
} satisfies DiagnosticDefinition<[prop: string, tag: string]>;

export default ss1140;
