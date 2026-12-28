import type { DiagnosticDefinition } from "./index.ts";

const inside = (chain: string, path: string, inner: string | undefined): string => {
  if (path === "") return "";
  return inner === undefined ? ` \`${chain}${path}\` is a fourth level of arrays and objects, and three can be written.` : ` \`${chain}${path}\` has the type \`${inner}\`.`;
};

const ss1131 = {
  code: "SS1131",
  severity: "error",
  message: (chain: string, type: string, path: string, inner: string | undefined) =>
    `Client code reads \`${chain}\`, whose type \`${type}\` cannot be written into the page as JSON.${inside(chain, path, inner)}\nCaptured values are serialised into the HTML and parsed back in the browser.`,
  fix: (chain: string, _type: string, path: string, inner: string | undefined) => {
    if (inner === undefined) return `Pass less: leave \`${chain}${path}\` out, or turn it into a text or a number where the array is made.`;
    if (inner === "undefined") return `Give \`${chain}${path}\` a value in every case, such as \`""\` or \`null\`.`;
    return "Read a string, number, boolean, array or plain object; convert other values in the component body first.";
  },
} satisfies DiagnosticDefinition<[chain: string, type: string, path: string, inner: string | undefined]>;

export default ss1131;
