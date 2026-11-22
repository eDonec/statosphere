import type { DiagnosticDefinition } from "./index.ts";

const ss1131 = {
  code: "SS1131",
  severity: "error",
  message: (chain: string, type: string) =>
    `Client code reads \`${chain}\`, whose type \`${type}\` cannot be written into the page as JSON.\nCaptured values are serialised into the HTML and parsed back in the browser.`,
  fix: (_chain: string, _type: string) =>
    "Read a string, number, boolean, array or plain object; convert other values in the component body first.",
} satisfies DiagnosticDefinition<[chain: string, type: string]>;

export default ss1131;
