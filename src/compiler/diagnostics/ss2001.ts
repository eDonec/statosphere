import type { DiagnosticDefinition } from "./index.ts";
import { built } from "./print.ts";

const ss2001 = {
  code: "SS2001",
  severity: "error",
  message: (first: string, second: string, route: string) =>
    `\`${first}\` and \`${second}\` both have the route \`${route}\`.\nBoth would build the same ${built(second)}, so one of them would overwrite the other.`,
  fix: (_first: string, second: string, _route: string) =>
    `Rename, move or delete \`${second}\`, so each route has one file.`,
} satisfies DiagnosticDefinition<[first: string, second: string, route: string]>;

export default ss2001;
