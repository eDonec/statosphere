import type { DiagnosticDefinition } from "./index.ts";

type Kind = "cleanup" | "value" | "expression" | "body";

const ss1150 = {
  code: "SS1150",
  severity: "error",
  message: (_code: string, _kind: Kind) =>
    "A `$client` body returns nothing, and this one returns a value.\nA built page never removes an instance, so nothing would use it, and hot reload undoes by itself what the body set up.",
  fix: (code: string, kind: Kind) => {
    if (kind === "cleanup") return `Delete \`${code}\`.`;
    if (kind === "value") return `Delete \`${code}\`, or write \`return;\` where the body has to end early.`;
    if (kind === "expression") return `Keep the expression as a statement of its own and return after it: \`${code}\`.`;
    return `Give \`$client\` the function that does the work: \`$client(${code})\`.`;
  },
} satisfies DiagnosticDefinition<[code: string, kind: Kind]>;

export default ss1150;
