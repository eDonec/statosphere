import type { DiagnosticDefinition } from "./index.ts";

const ss1150 = {
  code: "SS1150",
  severity: "error",
  message: (_code: string, _kind: "cleanup" | "value" | "body") =>
    "A `$client` body returns nothing, and this one returns a value.\nA built page never removes an instance, so nothing would use it, and hot reload undoes by itself what the body set up.",
  fix: (code: string, kind: "cleanup" | "value" | "body") =>
    kind === "cleanup"
      ? `Delete \`${code}\`.`
      : kind === "value"
        ? `Delete \`${code}\`, or write \`return;\` where the body has to end early.`
        : `Give \`$client\` the function that does the work: \`$client(${code})\`.`,
} satisfies DiagnosticDefinition<[code: string, kind: "cleanup" | "value" | "body"]>;

export default ss1150;
