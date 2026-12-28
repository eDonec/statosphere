import type { DiagnosticDefinition } from "./index.ts";

const ss1020 = {
  code: "SS1020",
  severity: "error",
  message: (name: string, instead: string, why: string, _fix: string) => `\`${name}\` is ${instead}.\n${why}`,
  fix: (_name: string, _instead: string, _why: string, fix: string) => fix,
} satisfies DiagnosticDefinition<[name: string, instead: string, why: string, fix: string]>;

export default ss1020;
