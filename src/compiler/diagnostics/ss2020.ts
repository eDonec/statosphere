import type { DiagnosticDefinition } from "./index.ts";

type Open = readonly [prop: string, place: string | undefined];

interface Moves {
  component: string;
  context: string;
  field: string;
  place: string;
}

// A value of the module scope that a statement changes, by the values in the build.
interface Loaded {
  name: string;
  text: string;
  line: number;
  isDeclaration: boolean;
  inProgram?: boolean;
  part?: string | undefined;
}

// One that changed later, by no statement at the top of a module.
type Late = Pick<Loaded, "name" | "inProgram" | "part"> & { text?: undefined; isLoading?: boolean };

// A function that a use gives and that no script has: `component` is the one that calls it, where it is known.
interface Unsent {
  prop: string;
  component?: string | undefined;
}

// Two modules that do not run in the order of the imports: the one that is to run first, then the other.
type Circle = readonly [first: string, second: string];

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
const unsentText = ({ prop, component }: Unsent): string => {
  const use = component === undefined ? "" : ` of this use of \`<${component}>\``;
  if (prop === "children") return `The function between the tags${use} cannot be sent to the browser from here.\nIt is imported, or handed on by another component, and ${component === undefined ? "the browser calls it" : `the script of \`${component}\` calls it`}.`;
  return `The prop \`${prop}\`${use} holds a function the build cannot send to the browser.\n${component === undefined ? "It" : `The script of \`${component}\` takes it, and it`} stands in no script of the page.`;
};
const isFunction = (found: string): boolean => found.startsWith("the function ") || found === "a function";
const functionName = (found: string): string => (found.startsWith("the function ") ? found.slice("the function ".length) : "it");
const isNamed = (base: string): boolean => /^[\w$.]+$/.test(base);

const byName = (part: string | undefined): string => (part === undefined ? "" : ` What did not change can be read by its name: \`${part}\`.`);

const ss2020 = {
  code: "SS2020",
  severity: "error",
  message: (found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }, loaded?: Loaded | Late, unsent?: Unsent, circle?: Circle) =>
    circle !== undefined
      ? `\`${circle[1]}\` runs before \`${circle[0]}\`, and by the order of the imports it is to run after it.\nOne of the two is in a circle of modules that import each other. A circle stays in one file and in one order, so a value that they compute as they load may be another one in the browser.`
      : unsent !== undefined
      ? unsentText(unsent)
      : loaded?.text === undefined && loaded !== undefined
      ? loaded.isLoading === true
        ? `Client code reads \`${loaded.name}\`, which changed ${loaded.inProgram === true ? "in the program" : "in the build"} while the modules were loading.\nSome module waits, so it is not known which one changed it. The browser does not run it and has the value as it is declared.`
        : loaded.inProgram === true
        ? `Client code reads \`${loaded.name}\`, which this program changed after its module had loaded.\nThe browser has the value as it is declared, whatever the page shows.`
        : `Client code reads \`${loaded.name}\`, which changed in the build after its module had loaded.\nThat was as a page was rendered, or by a timer or a promise. The browser does none of it and has the value as it is declared.`
      : loaded !== undefined
      ? `Client code reads \`${loaded.name}\`, which ${loaded.text === "" || loaded.text.includes("`") ? `the statement in line ${loaded.line}` : `\`${loaded.text}\` in line ${loaded.line}`} changed as the module loaded.\n${loaded.isDeclaration ? `The ${loaded.inProgram === true ? "program" : "build"} runs this declaration and the browser does not, since no client code there reads what it declares` : `A statement that stands alone at the top of such a module runs ${loaded.inProgram === true ? "in the program" : "at build time"} only`}, so the browser would have the value from before it.`
      : held !== undefined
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
  fix: (found: string, _path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }, loaded?: Loaded | Late, unsent?: Unsent, circle?: Circle) =>
    circle !== undefined
      ? `Put what \`${circle[0]}\` and \`${circle[1]}\` do as they load into functions, or break the circle: let its modules import what they share from one that imports none of them.`
      : unsent !== undefined
      ? unsent.prop === "children"
        ? "Give it under a name of its own, such as `textOf={…}`, and call that."
        : `Write ${/^on/.test(unsent.prop) ? "the handler" : "it"} in the component that passes it, such as \`${unsent.prop}={${/^on/.test(unsent.prop) ? "() => …" : "(…) => …"}}\`.`
      : loaded?.text === undefined && loaded !== undefined && loaded.isLoading !== true
      ? `Give the component what the build worked out as a prop or as the first value of a state, \`$state(…)\`. Or let client code work it out.${byName(loaded.part)}`
      : loaded !== undefined
      ? `Declare \`${loaded.name}\` with its final value, or let a function make it: \`const ${loaded.name} = make();\`.${byName(loaded.part)}`
      : held !== undefined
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
} satisfies DiagnosticDefinition<[found: string, path: string, component?: string, open?: Open, moves?: Moves, changed?: Changed, held?: Held & { prop: string }, loaded?: Loaded | Late, unsent?: Unsent, circle?: Circle]>;

export default ss2020;
