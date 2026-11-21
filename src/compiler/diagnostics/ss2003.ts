import type { DiagnosticDefinition } from "./index.ts";

type Clash = { kind: "params"; params: string } | { kind: "file"; url: string; output: string; other: string };

const ss2003 = {
  code: "SS2003",
  severity: "error",
  message: (file: string, clash: Clash) =>
    clash.kind === "params"
      ? `\`paths\` in \`${file}\` returns the params ${clash.params} more than once.\nBoth entries would build the same page, so one of them would overwrite the other.`
      : `The page \`${clash.url}\` of \`${file}\` writes \`${clash.output}\`, which \`${clash.other}\` also writes.\nOne page would overwrite the other.`,
  fix: (file: string, clash: Clash) =>
    clash.kind === "params"
      ? `Give each entry of \`paths\` in \`${file}\` its own params, or remove the repeated entry.`
      : `Leave the entry for \`${clash.url}\` out of \`paths\` in \`${file}\`, or move one of the two routes.`,
} satisfies DiagnosticDefinition<[file: string, clash: Clash]>;

export default ss2003;
