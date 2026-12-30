import type { DiagnosticDefinition } from "./index.ts";

type Open = readonly [prop: string, place: string | undefined];

interface Moves {
  component: string;
  context: string;
  field: string;
  place: string;
}

interface Changed {
  text: string;
  tag: string;
  prop: string;
  isCalled: boolean;
}

export interface Held {
  props: readonly string[];
  tag: string;
  spread: boolean;
  base: string;
  own: boolean;
}

const inTag = ({ tag, spread, base }: Held, prop: string, value: string): string => `\`<${tag} ${spread ? `{...${base}} ` : ""}${prop}={${value}}>\``;
const isFunction = (found: string): boolean => found.startsWith("the function ") || found === "a function";
const functionName = (found: string): string => (found.startsWith("the function ") ? found.slice("the function ".length) : "it");
const isNamed = (base: string): boolean => /^[\w$.]+$/.test(base);

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }) =>
    held !== undefined
      ? `The object \`${held.base}\`, ${held.spread ? "spread on" : "read for"} \`<${held.tag}>\` in \`<${component}>\`, holds a function at \`${held.prop}\` in this use.\nThe browser calls \`${held.prop}\`, and has no function that an object of the build holds.`
      : changed !== undefined
      ? `The function \`${changed.text}\`, ${changed.isCalled ? `called in \`${changed.prop}\` of \`<${changed.tag}>\`` : `given to \`<${changed.tag}>\` as \`${changed.prop}\``}, is not the one that the object is declared with.\nIt was set again while the modules of the build loaded. ${/^on/i.test(changed.prop) ? "A handler runs in the browser, which" : `The browser calls \`${changed.prop}\` too, and`} has the function of the declaration.`
      : moves !== undefined
      ? `The field \`${moves.field}\` of \`${moves.context}\` holds a function in this use of \`<${moves.component}>\`, which is not JSON.\nNothing around this use follows state, but another provider does, on this page or another: ${moves.place}. The script of \`${moves.component}\` then takes the first value of each use from the page, which holds it as JSON.`
      : open !== undefined
        ? `The prop \`${open[0]}\` of a use of \`<${component}>\` holds ${found}${path === "" ? "" : ` at \`${path}\``}, which is not JSON.\n${open[1] === undefined ? `The script of \`${component}\` reads \`${open[0]}\`, so it takes` : `This use passes no state, but another does: ${open[1]} makes \`${open[0]}\` follow state on every page. The script of \`${component}\` then reads`} the first value of each use from the page, which holds it as JSON.`
        : isFunction(found)
        ? `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nThe script of \`${component}\` takes the first value of each use from the page, which cannot hold a function.`
        : `The value captured here is not JSON: found ${found}${path === "" ? "" : ` at \`${path}\``}.\nIts type allowed it, but the value at build time cannot be written into the page.`,
  fix: (found: string, _path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }) =>
    held !== undefined
      ? held.own
        ? `Give it to \`<${component}>\` as a prop of its own, \`${held.prop}={…}\`, and hand that on${held.spread ? " beside the object" : ""}: ${inTag(held, held.prop, held.prop)}.`
        : `Give it by its name, beside the object: ${inTag(held, held.prop, isNamed(held.base) ? `${held.base}.${held.prop}` : "…")}.`
      : changed !== undefined
      ? `Declare the object with the function that \`${changed.text}\` is to be, and leave out the code that sets it.`
      : moves !== undefined
      ? `Give \`${moves.context}\` a field with the result of \`${moves.field}\` in place of the function, or let a component with state provide it here too.`
      : open !== undefined
        ? `Pass \`<${component}>\` a value that JSON can hold in this use, such as \`date.toISOString()\`.`
        : isFunction(found)
        ? `Call ${functionName(found)} where it is given, and pass its result in place of the function.`
        : "Convert it in the component body before client code reads it.",
} satisfies DiagnosticDefinition<[found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }]>;

export default ss2020;
