import type { DiagnosticDefinition } from "./index.ts";

const ss1003 = {
  code: "SS1003",
  severity: "error",
  message: (name: string) =>
    `Client code reads \`${name}\`, which holds rendered JSX.\nJSX passed to a component is rendered at build time and placed as HTML; the browser has no value to read.`,
  fix: (name: string) => `Render \`{${name}}\` in the JSX and keep it out of handlers and bindings.`,
} satisfies DiagnosticDefinition<[name: string]>;

export default ss1003;
