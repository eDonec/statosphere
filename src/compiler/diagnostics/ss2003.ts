import type { DiagnosticDefinition } from "./index.ts";
import { built } from "./print.ts";

type Clash =
  | { kind: "params"; params: string }
  | { kind: "file"; url: string; output: string; other: string; otherOutput: string; dynamic: boolean };

const ss2003 = {
  code: "SS2003",
  severity: "error",
  message: (file: string, clash: Clash) =>
    clash.kind === "params"
      ? `\`paths\` in \`${file}\` returns the params ${clash.params} more than once.\nBoth entries would build the same ${built(file)}, so one of them would overwrite the other.`
      : clash.output === clash.otherOutput
        ? `The ${built(file)} \`${clash.url}\` of \`${file}\` writes \`${clash.output}\`, which \`${clash.other}\` also writes.\nOne ${built(file)} would overwrite the other.`
        : `The ${built(file)} \`${clash.url}\` of \`${file}\` writes \`${clash.output}\`, and \`${clash.other}\` writes \`${clash.otherOutput}\`.\nThe two differ only in case, so they are one file on Windows and macOS, where one would overwrite the other.`,
  fix: (file: string, clash: Clash) =>
    clash.kind === "params"
      ? `Give each entry of \`paths\` in \`${file}\` its own params, or remove the repeated entry.`
      : !clash.dynamic
        ? `Rename, move or delete \`${file}\`, so each output file has one route.`
        : clash.output !== clash.otherOutput
          ? `Give the entry for \`${clash.url}\` in \`${file}\` params that differ in more than case, or leave it out of \`paths\`.`
          : `Leave the entry for \`${clash.url}\` out of \`paths\` in \`${file}\`, or move one of the two routes.`,
} satisfies DiagnosticDefinition<[file: string, clash: Clash]>;

export default ss2003;
