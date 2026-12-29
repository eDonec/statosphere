import type { DiagnosticDefinition } from "./index.ts";

const ss1003 = {
  code: "SS1003",
  severity: "error",
  message: (name: string, path: string) =>
    `Client code reads \`${name}\`, ${path === "" ? "which holds rendered JSX" : `whose \`${name}${path}\` may hold rendered JSX by its type`}.\nJSX passed to a component is rendered at build time and placed as HTML; the browser has no value to read.`,
  fix: (name: string, path: string) =>
    path === "" ? `Render \`{${name}}\` in the JSX and keep it out of handlers and bindings.` : `Give \`${name}${path}\` a type without JSX, such as \`string\`, or take what client code needs out of it in the component body, \`const needed = …;\`, and read that.`,
} satisfies DiagnosticDefinition<[name: string, path: string]>;

export default ss1003;
