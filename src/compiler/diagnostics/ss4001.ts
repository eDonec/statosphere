import type { DiagnosticDefinition } from "./index.ts";

const ss4001 = {
  code: "SS4001",
  severity: "warning",
  message: (server: string, browser: string) =>
    `The browser computes ${JSON.stringify(browser)} here from the initial state, but the server HTML has ${JSON.stringify(server)}.\nThe two must agree, because attaching never rewrites the HTML: the page would keep the server's value until the state changes.`,
  fix: (_server: string, _browser: string) =>
    "Use only state, props and constants in the expression. Read the clock, the locale or `navigator` in an event handler and assign the result to state.",
} satisfies DiagnosticDefinition<[server: string, browser: string]>;

export default ss4001;
