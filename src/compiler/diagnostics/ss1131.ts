import type { DiagnosticDefinition } from "./index.ts";

const inside = (chain: string, path: string, inner: string | undefined): string => {
  if (path === "") return "";
  return inner === undefined ? ` \`${chain}${path}\` has the type of what holds it, so it can go to any depth.` : ` \`${chain}${path}\` has the type \`${inner}\`.`;
};

const ss1131 = {
  code: "SS1131",
  severity: "error",
  message: (chain: string, type: string, path: string, inner: string | undefined) =>
    `Client code reads \`${chain}\`, whose type \`${type}\` cannot be written into the page as JSON.${inside(chain, path, inner)}\nCaptured values are serialised into the HTML and parsed back in the browser.`,
  fix: (chain: string, _type: string, path: string, inner: string | undefined) => {
    if (inner === undefined) return `Pass less: leave \`${chain}${path}\` out, or give it a type of its own that ends, such as \`Pick<…>\` of what is shown.`;
    if (inner === "undefined") return `Give \`${chain}${path}\` a value in every case, such as \`""\` or \`null\`.`;
    return "Read a string, number, boolean, array or plain object; convert other values in the component body first.";
  },
} satisfies DiagnosticDefinition<[chain: string, type: string, path: string, inner: string | undefined]>;

export default ss1131;
