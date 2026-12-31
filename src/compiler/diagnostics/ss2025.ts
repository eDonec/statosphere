import type { DiagnosticDefinition } from "./index.ts";

const ss2025 = {
  code: "SS2025",
  severity: "error",
  message: (prop: string, component?: string) => {
    const use = component === undefined ? "" : ` of this use of \`<${component}>\``;
    if (prop === "children") return `The function between the tags${use} cannot be sent to the browser from here.\nIt is imported, or handed on by another component, and ${component === undefined ? "the browser calls it" : `the script of \`${component}\` calls it`}.`;
    return `The prop \`${prop}\`${use} holds a function the build cannot send to the browser.\n${component === undefined ? "It" : `The script of \`${component}\` takes it, and it`} stands in no script of the page.`;
  },
  fix: (prop: string, _component?: string) =>
    prop === "children"
      ? "Give it under a name of its own, such as `textOf={…}`, and call that."
      : `Write ${/^on/.test(prop) ? "the handler" : "it"} in the component that passes it, such as \`${prop}={${/^on/.test(prop) ? "() => …" : "(…) => …"}}\`.`,
} satisfies DiagnosticDefinition<[prop: string, component?: string]>;

export default ss2025;
