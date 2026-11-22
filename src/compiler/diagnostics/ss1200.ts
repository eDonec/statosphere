import type { DiagnosticDefinition } from "./index.ts";

const ss1200 = {
  code: "SS1200",
  severity: "error",
  message: (attribute: string) =>
    `\`${attribute}\` must be an inline function or the name of a client function.\nThe compiler has to see the handler's code to compile it.`,
  fix: (attribute: string) => `${attribute}={() => …}`,
} satisfies DiagnosticDefinition<[attribute: string]>;

export default ss1200;
