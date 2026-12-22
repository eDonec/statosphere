import type { DiagnosticDefinition } from "./index.ts";

const ss1142 = {
  code: "SS1142",
  severity: "error",
  message: (attribute: string, type: string) =>
    `\`${attribute}\` is bound to a value of type \`${type}\`, which the control cannot hold.\n${attribute === "checked" ? "`checked` is `true` or `false`" : "A control's `value` is always text"}, so the state and the control would disagree.`,
  fix: (attribute: string, _type: string) =>
    attribute === "checked" ? "Bind a `boolean`, such as `checked={value === true}`." : 'Bind a `string` or a `number`: give the state a first value of that type, such as `$state(initial ?? "")`.',
} satisfies DiagnosticDefinition<[attribute: string, type: string]>;

export default ss1142;
