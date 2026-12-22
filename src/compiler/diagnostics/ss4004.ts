import type { DiagnosticDefinition } from "./index.ts";

const ss4004 = {
  code: "SS4004",
  severity: "warning",
  message: (component: string) =>
    `The script of \`${component}\` needs this element, and the page does not have it inside the component's root.\nThe browser's HTML parser moves an element out of a parent that may not hold it, such as a \`<div>\` out of a \`<p>\`, and a script can remove it.`,
  fix: (_component: string) => "Put the element in a parent that HTML allows for it: for example, use `<div>` where the parent is a `<p>`.",
} satisfies DiagnosticDefinition<[component: string]>;

export default ss4004;
