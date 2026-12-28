import type { DiagnosticDefinition } from "./index.ts";

const ss1900 = {
  code: "SS1900",
  severity: "error",
  message: (what: string, why: string, _fix: string) => `${what} is not supported.\n${why}`,
  fix: (_what: string, _why: string, fix: string) => fix,
} satisfies DiagnosticDefinition<[what: string, why: string, fix: string]>;

export default ss1900;
