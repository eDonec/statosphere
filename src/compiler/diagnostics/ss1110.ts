import type { DiagnosticDefinition } from "./index.ts";

const ss1110 = {
  code: "SS1110",
  severity: "error",
  message: (name: string, where: "loop" | "second") =>
    where === "loop"
      ? `\`${name}\` is a \`$ref\` on an element inside a \`.map()\` callback.\nThe loop renders the element any number of times, and a \`$ref\` names one element, so all but one would be lost.`
      : `\`${name}\` is a \`$ref\` on more than one element.\nA \`$ref\` names one element, so the others would be lost.`,
  fix: (name: string, _where: "loop" | "second") => `const ${name} = $ref.all();`,
} satisfies DiagnosticDefinition<[name: string, where: "loop" | "second"]>;

export default ss1110;
