import type { DiagnosticDefinition } from "./index.ts";

const ss1100 = {
  code: "SS1100",
  severity: "error",
  message: (rune: "$state" | "$derived", _name: string, _value: string) =>
    `\`${rune}\` must be declared with \`${rune === "$state" ? "let" : "const"}\` at the top level of a component.\nThe compiler turns the declaration into a variable of the script and has to find it in one place.`,
  fix: (rune: "$state" | "$derived", name: string, value: string) =>
    `${rune === "$state" ? "let" : "const"} ${name} = ${rune}(${value});`,
} satisfies DiagnosticDefinition<[rune: "$state" | "$derived", name: string, value: string]>;

export default ss1100;
