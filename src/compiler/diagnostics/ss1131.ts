import type { DiagnosticDefinition } from "./index.ts";

const inside = (chain: string, path: string, inner: string | undefined): string => {
  if (path === "") return "";
  return inner === undefined ? ` \`${chain}${path}\` has the type of what holds it, so it can go to any depth.` : ` \`${chain}${path}\` has the type \`${inner}\`.`;
};

const ss1131 = {
  code: "SS1131",
  severity: "error",
  message: (chain: string, type: string, path: string, inner: string | undefined, _kind?: "function" | "open", context?: string, given?: boolean | "function" | "state") =>
    given === "function"
      ? `The compiler cannot find the function that \`${chain}\` is, given to \`<${context}>\` as \`${path}\`.\n\`<${context}>\` runs in the browser here too and calls it there, where only a function is known that is written in place, or named by a constant, a member of a constant object or an import.`
      : given === true
      ? `The ${chain} is given \`${type}\`, which cannot be written into the page as JSON.\nIt is declared \`unknown\` and follows state, so each use says what the browser gets.`
      : `Client code reads \`${chain}\`, whose type \`${type}\` cannot be written into the page as JSON.${inside(chain, path, inner)}\nCaptured values are serialised into the HTML and parsed back in the browser.`,
  fix: (chain: string, _type: string, path: string, inner: string | undefined, kind?: "function" | "open", context?: string, given?: boolean | "function" | "state") => {
    if (given === "function") return chain.startsWith("...") ? `Give it by its name, beside the rest: \`${path}={…}\`.` : `Write one in place that calls it, \`${path}={(value) => ${chain}(value)}\`, and make it at module scope if a component makes it.`;
    if (given === "state" && kind === "function" && path === "") return `Call it where its result is read, \`{${chain}(…)}\`, and not in a constant or a function of the component. Where a use gives it from a live context, write a function in place there, \`${chain}={(value) => context.${chain}(value)}\`. Or give what it returns as a prop of its own, and call it where the state is.`;
    if (given === true) return "Pass a string, number, boolean, array or plain object, with a type that says so; convert other values first, such as `date.toISOString()`.";
    if (kind === "function" && context !== undefined) {
      const name = `${chain}${path}`.split(".").at(-1);
      return `Give the function by its name in an object literal, \`<${context}.Provider value={{ ${name} }}>\`, and take it from the context itself, \`const { ${name} } = $use(${context});\`. The browser can then call it.`;
    }
    if (inner === undefined) return `Pass less: leave \`${chain}${path}\` out, or give it a type of its own that ends, such as \`Pick<…>\` of what is shown.`;
    if (inner === "undefined") return `Give \`${chain}${path}\` a value in every case, such as \`""\` or \`null\`.`;
    if (kind === "function") return path === "" ? `Call it in the component body and let client code read the result: \`const result = ${chain}(…);\`. Where the browser has to call it, write it where it is read, or give it as a prop by its name.` : `Leave \`${chain}${path}\` out: call the function in the component body, and let client code read the result.`;
    if (kind === "open") return `Say what \`${chain}${path}\` is with a type that JSON can hold, such as \`string\` or \`string | null\`, in the place of \`${inner}\`.`;
    return "Read a string, number, boolean, array or plain object; convert other values in the component body first.";
  },
} satisfies DiagnosticDefinition<[chain: string, type: string, path: string, inner: string | undefined, kind?: "function" | "open", context?: string, given?: boolean | "function" | "state"]>;

export default ss1131;
