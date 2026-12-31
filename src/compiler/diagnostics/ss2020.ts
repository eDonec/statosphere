import type { DiagnosticDefinition } from "./index.ts";

type Open = readonly [prop: string, place: string | undefined];

interface Moves {
  component: string;
  context: string;
  field: string;
  place: string;
}

const isFunction = (found: string): boolean => found.startsWith("the function ") || found === "a function";
const functionName = (found: string): string => (found.startsWith("the function ") ? found.slice("the function ".length) : "it");

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, component?: string, open?: Open, moves?: Moves) =>
    moves !== undefined
      ? `The field \`${moves.field}\` of \`${moves.context}\` holds a function in this use of \`<${moves.component}>\`, which is not JSON.\nNothing around this use follows state, but another provider does, on this page or another: ${moves.place}. The script of \`${moves.component}\` then takes the first value of each use from the page, which holds it as JSON.`
      : open !== undefined
        ? `The prop \`${open[0]}\` of a use of \`<${component}>\` holds ${found}${path === "" ? "" : ` at \`${path}\``}, which is not JSON.\n${open[1] === undefined ? `The script of \`${component}\` reads \`${open[0]}\`, so it takes` : `This use passes no state, but another does: ${open[1]} makes \`${open[0]}\` follow state on every page. The script of \`${component}\` then reads`} the first value of each use from the page, which holds it as JSON.`
        : isFunction(found)
        ? `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nThe script of \`${component}\` takes the first value of each use from the page, which cannot hold a function.`
        : `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (found: string, _path: string, component?: string, open?: Open, moves?: Moves) =>
    moves !== undefined
      ? `Give \`${moves.context}\` a field with the result of \`${moves.field}\` in place of the function, or let a component with state provide it here too.`
      : open !== undefined
        ? `Pass \`<${component}>\` a value that JSON can hold in this use, such as \`date.toISOString()\`.`
        : isFunction(found)
        ? `Call ${functionName(found)} where it is given, and pass its result in place of the function.`
        : "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string, component?: string, open?: Open, moves?: Moves]>;

export default ss2020;
