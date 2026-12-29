import type { DiagnosticDefinition } from "./index.ts";

const inside = (chain: string, path: string, inner: string | undefined): string => {
  if (path === "") return "";
  return inner === undefined ? ` \`${chain}${path}\` has the type of what holds it, so it can go to any depth.` : ` \`${chain}${path}\` has the type \`${inner}\`.`;
};

const ss1131 = {
  code: "SS1131",
  severity: "error",
  message: (chain: string, type: string, path: string, inner: string | undefined, _kind: "function" | "open" | undefined, _context?: string, _isStep?: boolean) =>
    `Client code reads \`${chain}\`, whose type \`${type}\` cannot be written into the page as JSON.${inside(chain, path, inner)}\nCaptured values are serialised into the HTML and parsed back in the browser.`,
  fix: (chain: string, _type: string, path: string, inner: string | undefined, kind: "function" | "open" | undefined, context?: string, isStep = false) => {
    const handler = (name: string): string => (/^on[A-Z]/.test(name) ? name : `on${name.slice(0, 1).toUpperCase()}${name.slice(1)}`);
    if (kind === "function" && context !== undefined) {
      const parts = `${chain}${path}`.split(".");
      const [field = "", from] = [parts.at(-1), parts.length > 1 ? `${parts[0]}.` : ""];
      if (isStep) return `Give a handler prop there, where \`<${context}.Provider>\` stands, \`value={{ ${field === handler(field) ? field : `${field}: ${handler(field)}`} }}\`, or let the function read or assign state of that component. A reader in the browser can call no other function of the provider.`;
      return `Give what it makes as a field of its own, where \`<${context}.Provider>\` stands, \`value={{ text: ${field}(…) }}\`, and read \`${from}text\` here. A reader in the browser can call a function of the provider only where that function reads state.`;
    }
    if (inner === undefined) return `Pass less: leave \`${chain}${path}\` out, or give it a type of its own that ends, such as \`Pick<…>\` of what is shown.`;
    if (inner === "undefined") return `Give \`${chain}${path}\` a value in every case, such as \`""\` or \`null\`.`;
    if (kind === "function" && isStep && /^\w+$/.test(chain)) return `Take it as a handler, whose name starts with \`on\`: \`${handler(chain)}\` in the place of \`${chain}\`.`;
    if (kind === "function") return path === "" ? `Call it in the component body and let client code read the result: \`const result = ${chain}(…);\`. A function that the browser has to call is a handler, and its name starts with \`on\`.` : `Leave \`${chain}${path}\` out: call the function in the component body, and let client code read the result.`;
    if (kind === "open") return `Say what \`${chain}${path}\` is with a type that JSON can hold, such as \`string\` or \`string | null\`, in the place of \`${inner}\`.`;
    return "Read a string, number, boolean, array or plain object; convert other values in the component body first.";
  },
} satisfies DiagnosticDefinition<[chain: string, type: string, path: string, inner: string | undefined, kind: "function" | "open" | undefined, context?: string, isStep?: boolean]>;

export default ss1131;
