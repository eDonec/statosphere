import type { DiagnosticDefinition } from "./index.ts";

const ss1142 = {
  code: "SS1142",
  severity: "error",
  message: (attribute: string, type: string, _prop?: string) =>
    `\`${attribute}\` is bound to a value of type \`${type}\`, which the control cannot hold.\n${attribute === "checked" ? "`checked` is `true` or `false`" : "A control's `value` is always text"}, so the state and the control would disagree.`,
  fix: (attribute: string, _type: string, prop?: string) =>
    prop !== undefined
      ? `Give the prop \`${prop}\` ${attribute === "checked" ? `the type \`boolean\`, such as \`${prop}?: boolean\`` : `a type that is a \`string\` or a \`number\`, without \`null\`, such as \`${prop}?: string\``}. A use that has no value passes \`undefined\`, and the control stays as it is.`
      : attribute === "checked" ? "Bind a `boolean`, such as `checked={value === true}`." : 'Bind a `string` or a `number`: give the state a first value of that type, such as `$state(initial ?? "")`.',
} satisfies DiagnosticDefinition<[attribute: string, type: string, prop?: string]>;

export default ss1142;
