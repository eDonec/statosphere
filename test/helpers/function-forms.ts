import { parts } from "./page-functions.ts";

export interface Form {
  name: string;
  give: string;
  top?: string;
  setup?: string;
  refused?: string;
  // The code as `textOf`, where one of the children only writes with it.
  pushed?: string;
}

const fmts = "const fmts = { upper: (one: Country) => one.name.toUpperCase(), };";

const plain = "const fmts = { upper: (one: Country) => one.name };";

export const forms: readonly Form[] = [
  { name: "a constant of the module", give: "upper", top: "const upper = (one: Country) => one.name.toUpperCase();" },
  { name: "an alias of a constant", give: "alias", top: "const upper = (one: Country) => one.name.toUpperCase();\nconst alias = upper;" },
  { name: "an alias of an alias", give: "second", top: "const upper = (one: Country) => one.name.toUpperCase();\nconst first = upper;\nconst second = first;" },
  { name: "an alias in the component", give: "alias", top: "const upper = (one: Country) => one.name.toUpperCase();", setup: "const alias = upper;", refused: "SS1131" },
  { name: "an alias of an import", give: "alias", top: "const alias = upperOf;" },
  { name: "a constant that may be undefined", give: "maybe!", top: "const maybe: ((one: Country) => string) | undefined = (one) => one.name.toUpperCase();" },
  { name: "an alias that may be undefined", give: "maybe!", top: "const maybe: ((one: Country) => string) | undefined = upperOf;" },
  { name: "a function in brackets with a type", give: "(upperOf as (one: Country) => string)" },
  { name: "an import", give: "upperOf" },
  { name: "an import under another name", give: "renamed" },
  { name: "a member of a constant object", give: "fmts.upper", top: fmts },
  { name: "a member of a member", give: "all.text.upper", top: "const all = { text: { upper: (one: Country) => one.name.toUpperCase() } };" },
  { name: "a method of a constant object", give: "fmts.upper", top: "const fmts = { upper(one: Country) { return one.name.toUpperCase(); } };" },
  { name: "a member of an object in the component", give: "fmts.upper", setup: fmts, refused: "SS1131" },
  { name: "a member of an imported object", give: "sharedFmts.upper" },
  { name: "a member that is an import of its module", give: "sharedFmts.other" },
  { name: "a member of an object that is passed on", give: "passedFmts.other" },
  { name: "a member of a namespace", give: "library.upperOf" },
  { name: "a member of an object in a namespace", give: "library.sharedFmts.upper" },
  { name: "a constant beside a condition", give: "countries.length > 1 ? fmts.upper : undefined", top: fmts },
  { name: "a fallback", give: "undefined ?? fmts.upper", top: fmts },
  { name: "a member by a text", give: 'fmts["upper"]', top: fmts, refused: "SS1131" },
  { name: "an item of an array", give: "fns[0]", top: "const fns: [(one: Country) => string] = [(one) => one.name.toUpperCase()];", refused: "SS1131" },
  { name: "a destructured name of the module", give: "upper", top: `${fmts}\nconst { upper } = fmts;`, refused: "SS1131" },
  { name: "a destructured name of the component", give: "upper", top: fmts, setup: "const { upper } = fmts;", refused: "SS1131" },
  { name: "a constant made by a call", give: "marked", top: "const make = () => (one: Country) => one.name.toUpperCase();\nconst marked = make();", refused: "SS1131" },
  { name: "a constant of the component made by a call", give: "marked", top: "const make = () => (one: Country) => one.name.toUpperCase();", setup: "const marked = make();", refused: "SS1131" },
  { name: "an import made by a call", give: "madeOf", refused: "SS1131" },
  { name: "a static method", give: "Fmt.upper", top: "class Fmt { static upper(one: Country) { return one.name.toUpperCase(); } }", refused: "SS1131" },
  { name: "a member of a changed object", give: "fmts.upper", top: "const fmts: Record<string, (one: Country) => string> = {};\nfmts.upper = (one) => one.name.toUpperCase();", refused: "SS1131", pushed: "SS1134" },
  { name: "a member that is set again", give: "fmts.upper", top: "const fmts = { upper: (one: Country) => one.name };\nfmts.upper = (one) => one.name.toUpperCase();", refused: "SS1134" },
  { name: "a member that a spread may replace", give: "fmts.upper", top: "const fmts = { upper: (one: Country) => one.name, ...sharedFmts };", refused: "SS1131" },
  { name: "a value of the type `any`", give: "loose", top: "const loose: any = [upperOf][0];", refused: "SS1131" },
  { name: "a variable", give: "upper", top: "let upper = (one: Country) => one.name;\nupper = (one) => one.name.toUpperCase();", refused: "SS1131", pushed: "SS1134" },
  { name: "a call", give: "make()", top: "const make = () => (one: Country) => one.name.toUpperCase();", refused: "SS1131" },
  { name: "a bound function", give: "upperOf.bind(null)", refused: "SS1131" },
  { name: "a member of a frozen object", give: "fmts.upper", top: "const fmts = Object.freeze({ upper: (one: Country) => one.name.toUpperCase() });" },
  { name: "a constant with a condition", give: "pick", top: `${fmts}\nconst pick = countries.length > 1 ? fmts.upper : upperOf;` },
  { name: "a constant with a condition of two imports", give: "pick", top: "const pick = countries.length > 1 ? sharedFmts.upper : upperOf;" },
  { name: "a function after a comma", give: "(0, upperOf)" },
  { name: "a member that is set under another name", give: "fmts.upper", top: `${plain}\nconst same = fmts;\nsame.upper = (one) => one.name.toUpperCase();`, refused: "SS1134" },
  { name: "a member that is set by a function", give: "fmts.upper", top: `${plain}\nconst arm = (all: typeof fmts) => { all.upper = (one) => one.name.toUpperCase(); };\narm(fmts);`, refused: "SS2020" },
  { name: "a member that is set in a loop", give: "fmts.upper", top: `${plain}\nfor (const one of [fmts]) one.upper = (one) => one.name.toUpperCase();`, refused: "SS2020" },
  { name: "a member that is set by `Reflect.set`", give: "fmts.upper", top: `${plain}\nReflect.set(fmts, "upper", (one: Country) => one.name.toUpperCase());`, refused: "SS1134" },
  { name: "a member that is set by `Object.assign`", give: "fmts.upper", top: `${plain}\nObject.assign(fmts, { upper: (one: Country) => one.name.toUpperCase() });`, refused: "SS1134" },
  { name: "a member that its own module sets, which has no component", give: "ownFmts.upper" },
  { name: "a member of a member that is set under another name", give: "all.text.upper", top: "const text = { upper: (one: Country) => one.name };\nconst all = { text };\nconst same = all.text;\nsame.upper = (one) => one.name.toUpperCase();", refused: "SS1134" },
  { name: "a member that another module sets", give: "setFmts.upper", refused: "SS2020" },
  { name: "an alias of a member that a function sets before it", give: "alias", top: `${plain}\nconst arm = (all: typeof fmts) => { all.upper = (one) => one.name.toUpperCase(); };\narm(fmts);\nconst alias = fmts.upper;`, refused: "SS2020" },
  { name: "a condition with a member that is set by a function", give: "countries.length > 1 ? fmts.upper : undefined", top: `${plain}\nconst arm = (all: typeof fmts) => { all.upper = (one) => one.name.toUpperCase(); };\narm(fmts);`, refused: "SS2020" },
  { name: "a function that reads a variable set later", give: "marked", top: "let mark = \"a-\";\nconst marked = (one: Country) => mark + one.name;\nmark = \"b-\";", refused: "SS1134" },
  { name: "a function that reads an array filled later", give: "counted", top: "const seen: string[] = [];\nseen.push(\"x\");\nconst counted = (one: Country) => one.name + seen.length;", refused: "SS1134" },
  { name: "a condition with a call", give: "countries.length > 1 ? make() : undefined", top: "const make = () => (one: Country) => one.name.toUpperCase();", refused: "SS1131" },
];

const source = ({ give, top = "", setup = "" }: Form, name: "textOf" | "onText"): string => {
  const given = `${name}={${give}}`;
  const uses = name === "textOf" ? `<Direct value={one} ${given} /><Told value={one} ${given} />` : `<Asked value={one} ${given} />`;
  return `import { Asked } from "../asked";
import { type Country, Direct, Told } from "../parts";
import { madeOf, sharedFmts, upperOf, upperOf as renamed } from "../library.ts";
import * as library from "../library.ts";
import { passedFmts } from "../barrel.ts";
import { ownFmts, setFmts } from "../set.ts";
import "../sets.ts";
const countries: Country[] = [{ code: "US", name: "United States" }, { code: "CA", name: "Canada" }];
${top}
void [Asked, Direct, Told, madeOf, sharedFmts, upperOf, renamed, library, passedFmts, ownFmts, setFmts];
function Example() {
  let one = $state(countries[0] as Country);
  ${setup}
  return <div><button type="button" class="go" onClick={() => (one = countries[1] as Country)}>x</button>${uses}</div>;
}
export default () => <main><Example /></main>;
`;
};

export const filesOf = (form: Form, name: "textOf" | "onText" = "textOf"): Record<string, string> => ({
  "src/asked.tsx": 'import type { Country } from "./parts";\nexport function Asked({ value, onText }: { value: Country; onText?: (one: Country) => string }) {\n  let text = $state("");\n  return <button type="button" class="told" onClick={() => (text = onText?.(value) ?? "none")}>{text}</button>;\n}\n',
  "src/parts.tsx": parts,
  "src/library.ts": 'import type { Country } from "./parts";\nimport { other } from "./other.ts";\nexport function upperOf(one: Country) { return one.name.toUpperCase(); }\nexport const sharedFmts = { upper: (one: Country) => one.name.toUpperCase(), other };\nconst make = () => (one: Country) => one.name.toUpperCase();\nexport const madeOf = make();\n',
  "src/other.ts": 'export const other = (one: { name: string }) => one.name.toUpperCase();\n',
  "src/set.ts": 'import type { Country } from "./parts";\nexport const setFmts = { upper: (one: Country) => one.name };\nexport const ownFmts = { upper: (one: Country) => one.name };\nconst arm = (all: typeof ownFmts) => { all.upper = (one) => one.name.toUpperCase(); };\narm(ownFmts);\n',
  "src/sets.ts": 'import { setFmts } from "./set.ts";\nsetFmts.upper = (one) => one.name.toUpperCase();\n',
  "src/barrel.ts": 'export { sharedFmts as passedFmts } from "./library.ts";\n',
  "src/pages/index.tsx": source(form, name),
});

const go = '<button type="button" class="go" onClick={() => (rows = rows.toReversed())}>x</button>';
const moving = (inner: string): string => `function Example() { let rows = $state(all); return <div>${go}${inner}</div>; }\nexport default () => <main><Example /></main>;\n`;
const still = (inner: string): string => `export default () => <main>${inner}</main>;\n`;
const inRow = (tag: string, give: string): string => moving(`<ul>{rows.map((one) => <li key={one.code}><${tag} value={one} textOf={${give}} /></li>)}</ul>`);
const listed = "{rows.map((one) => <Row key={one.code} value={one} />)}";
const first = "all[0] as Country";

// The places where a function can be given, each with a form that is followed and one that is not.
export const places: readonly { name: string; page: string; refused?: string }[] = [
  { name: "a page with no state", page: still(`<Told value={${first}} textOf={fmts.upper} />`) },
  { name: "a page with no state, not found", page: still(`<Told value={${first}} textOf={fns[0]} />`), refused: "SS1131" },
  { name: "a page with no state, in a spread", page: still(`<Told value={${first}} {...options} />`), refused: "SS1131" },
  { name: "a page with no state, over a spread", page: still(`<Told value={${first}} {...options} textOf={fmts.upper} />`) },
  { name: "a list of the build", page: still("{all.map((one) => ({ one, write: fmts.upper })).map(({ one, write }) => <Told value={one} textOf={write} />)}"), refused: "SS1131" },
  { name: "a component of the build", page: still(`<Still value={${first}} textOf={fns[0]} />`) },
  { name: "a field of a context", page: moving(`<List picked="US" textOf={fmts.upper}>${listed}</List>`) },
  { name: "a field of a context, not found", page: moving(`<List picked="US" textOf={fns[0]}>${listed}</List>`), refused: "SS1131" },
  { name: "a provider", page: moving(`<Root.Provider value={{ picked: "US", textOf: fmts.upper }}>${listed}</Root.Provider>`) },
  { name: "a provider with a member that a function sets", page: moving(`<Root.Provider value={{ picked: "US", textOf: armed.upper }}>${listed}</Root.Provider>`), refused: "SS2020" },
  { name: "a component in a row with a member that a function sets", page: inRow("Told", "armed.upper"), refused: "SS2020" },
  { name: "a provider, not found", page: moving(`<Root.Provider value={{ picked: "US", textOf: fns[0] }}>${listed}</Root.Provider>`), refused: "SS1131" },
  { name: "a provider of a page with no state, not found", page: still(`<Root.Provider value={{ picked: "US", textOf: fns[0] }}><ToldInside value={${first}} /></Root.Provider>`), refused: "SS1131" },
  { name: "a provider with a constant", page: still(`<Root.Provider value={whole}><ToldInside value={${first}} /></Root.Provider>`), refused: "SS2020" },
  { name: "a component in a row", page: inRow("Direct", "fmts.upper") },
  { name: "a component in a row, by an index", page: inRow("Direct", "fns[0]") },
  { name: "a component in a row with a script", page: inRow("Told", "fmts.upper") },
  { name: "a component in a row with a script, not found", page: inRow("Told", "fns[0]"), refused: "SS1131" },
  { name: "a component that passes it on", page: moving("<Through one={rows[0] as Country} write={fmts.upper} />") },
  { name: "a component that passes it on, by an index", page: moving("<Through one={rows[0] as Country} write={fns[0]} />") },
];

export const placeFiles = (page: string): Record<string, string> => ({
  "src/parts.tsx": parts,
  "src/pages/index.tsx": `import { type Country, Direct, List, Root, Row, Still, Through, Told, ToldInside } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }, { code: "CA", name: "Canada" }];
const fmts = { upper: (one: Country) => one.name.toUpperCase() };
const fns = [fmts.upper] as const;
const armed = { upper: (one: Country) => one.name };
const arm = (all: typeof armed) => { all.upper = fmts.upper; };
arm(armed);
const options = { textOf: fmts.upper };
const whole = { picked: "US", textOf: fmts.upper };
void [Direct, List, Root, Row, Still, Through, Told, ToldInside, fns, options, whole];
${page}`,
});

const sample = "const Sample = ({ root }: { root?: BoxProps }) => <section><Box {...root} /></section>;";
const byName = "const Sample = ({ root }: { root?: BoxProps }) => <section><Box {...root} onPick={root?.onPick} textOf={root?.textOf} /></section>;";
const beside = "const Sample = ({ root, onPick, textOf }: { root?: BoxProps } & Pick<BoxProps, \"onPick\" | \"textOf\">) => <section><Box {...root} onPick={onPick} textOf={textOf} /></section>;";
const upper = "(text) => text.toUpperCase()";

// An object whose type may hold a function, judged by what each use gives. `refused` is the text that the error stands at.
export const optional: readonly { name: string; page: string; refused?: string; fix?: RegExp }[] = [
  { name: "an object of options in a prop", page: `${sample}\nexport default () => <main><Sample root={{ open: true, label: "CANADA" }} /></main>;` },
  { name: "an object of options that no use gives", page: `${sample}\nexport default () => <main><Sample /></main>;` },
  { name: "a constant object of options", page: 'const options = { open: true, label: "CANADA" };\nexport default () => <main><Box {...options} /></main>;' },
  { name: "a constant object of options with a type", page: 'const options: BoxProps = { open: true, label: "CANADA" };\nexport default () => <main><Box {...options} /></main>;' },
  { name: "a member of an object of options", page: `${byName}\nexport default () => <main><Sample root={{ label: "CANADA" }} /></main>;` },
  { name: "an object of options with a handler", page: `${sample}\nexport default () => <main><Sample root={{ label: "CANADA", onPick: (text) => console.log(text) }} /></main>;`, refused: "{", fix: /^Give it to `<Sample>` as a prop of its own, `onPick=\{…\}`, and hand that on beside the object: `<Box \{\.\.\.root\} onPick=\{onPick\}>`\.$/ },
  { name: "an object of options with a function", page: `${sample}\nexport default () => <main><Sample root={{ label: "CANADA", textOf: ${upper} }} /></main>;`, refused: "{" },
  { name: "an object of options from a constant with a function", page: `${sample}\nconst options: BoxProps = { textOf: ${upper} };\nexport default () => <main><Sample root={options} /></main>;`, refused: "options}" },
  { name: "a constant object with a type and a function", page: `const options: BoxProps = { textOf: ${upper} };\nexport default () => <main><Box {...options} /></main>;`, refused: "options}", fix: /^Give it by its name, beside the object: `<Box \{\.\.\.options\} textOf=\{options\.textOf\}>`\.$/ },
  { name: "a member of an object of options that is a function", page: `${byName}\nexport default () => <main><Sample root={{ textOf: ${upper} }} /></main>;`, refused: "{" },
  { name: "a function in a use beside one without", page: `${sample}\nexport default () => <main><Sample root={{ label: "a" }} /><Sample root={{ textOf: ${upper} }} /></main>;`, refused: "{" },
  { name: "an object of options in a helper that is no component", page: 'const inline = (root: BoxProps) => <section><Box {...root} /></section>;\nexport default () => <main>{inline({ open: true, label: "CANADA" })}</main>;' },
  { name: "an object of options with a function in such a helper", page: `const inline = (root: BoxProps) => <section><Box {...root} /></section>;\nexport default () => <main>{inline({ label: "CANADA", textOf: ${upper} })}</main>;`, refused: "root}" },
  { name: "what the fix for a prop says", page: `${beside}\nexport default () => <main><Sample root={{ label: "canada" }} onPick={(text) => console.log(text)} textOf={${upper}} /></main>;` },
  { name: "what the fix for a constant says", page: `const options: BoxProps = { label: "canada", textOf: ${upper} };\nexport default () => <main><Box {...options} textOf={options.textOf} /></main>;` },
];

export const optionalFiles = (page: string): Record<string, string> => ({
  "src/parts.tsx": `export interface BoxProps { open?: boolean; label?: string; onPick?: (text: string) => void; textOf?: (text: string) => string }
export function Box({ open = false, label = "CANADA", onPick, textOf }: BoxProps) {
  let shown = $state(open);
  let text = $state("-");
  return <p title={shown ? "open" : "shut"}><button type="button" class="told" onClick={() => { shown = !shown; onPick?.(label); text = textOf ? textOf(label) : label; }}>{text}</button></p>;
}
`,
  "src/pages/index.tsx": `import { Box, type BoxProps } from "../parts";\n${page}\n`,
});

const armed = "const fmts = { pick: () => 1 };\nconst arm = (all: typeof fmts) => { all.pick = () => 2; };\narm(fmts);\n";
const clicked = (handler: string): string => `function Example() { let n = $state(0); const got = (one: number) => { n = one; }; return <button type="button" onClick={${handler}}>{n}</button>; }\nexport default () => <main><Example /></main>;\n`;
const called = (text: string): string => `The function \`${text}\`, called in \`onClick\` of \`<button>\`, is not the one that the object is declared with.`;

export const handlers: readonly { name: string; page: string; message?: string }[] = [
  { name: "given by a page", page: `import { Press } from "../press.tsx";\n${armed}export default () => <main><Press onPick={fmts.pick} /></main>;\n`, message: "The function `fmts.pick`, given to `<Press>` as `onPick`, is not the one that the object is declared with." },
  { name: "that calls a member", page: `${armed}${clicked("() => got(fmts.pick())")}`, message: called("fmts.pick") },
  { name: "that calls a member under another name", page: `${armed}const pick = fmts.pick;\n${clicked("() => got(pick())")}`, message: called("pick") },
  { name: "that calls a member of a member", page: `const inner = { pick: () => 1 };\nconst all = { inner };\nconst arm = (all: typeof inner) => { all.pick = () => 2; };\narm(inner);\n${clicked("() => got(all.inner.pick())")}`, message: called("all.inner.pick") },
  { name: "that calls a member of an import which the build reads too", page: `import { setPicks } from "../picks.ts";\nimport "../sets-picks.ts";\n${clicked("() => got(setPicks.pick())").replace("<main>", "<main>{typeof setPicks}")}`, message: called("setPicks.pick") },
  { name: "that calls a member nothing sets", page: `const fmts = { pick: () => 1 };\n${clicked("() => got(fmts.pick())")}` },
  { name: "beside a member that only the build calls", page: `${armed}${clicked("() => got(1)").replace("<main>", "<main>{fmts.pick()}")}` },
  { name: "that calls a member with another function for the build alone", page: `const fmts = { pick: () => 1 };\nconst arm = (all: typeof fmts) => { all.pick = () => 2; };\nif (typeof window === "undefined") arm(fmts);\n${clicked("() => got(fmts.pick())")}` },
  { name: "with a parameter of the same name", page: `${armed}${clicked("() => [{ pick: () => 3 }].forEach((fmts) => got(fmts.pick()))")}` },
  { name: "from a module that only a browser can run", page: `import { api } from "../browser.ts";\n${clicked("() => got(api.pick())")}` },
  { name: "of a page, from a module that only a browser can run", page: `import { api } from "../browser.ts";\nimport { Press } from "../press.tsx";\nexport default () => <main><Press onPick={api.pick} /></main>;\n` },
];

export const handlerFiles = (page: string): Record<string, string> => ({
  "src/picks.ts": "export const setPicks = { pick: () => 1 };\n",
  "src/sets-picks.ts": 'import { setPicks } from "./picks.ts";\nsetPicks.pick = () => 2;\n',
  "src/browser.ts": "const width = window.innerWidth;\nexport const api = { pick: () => width };\n",
  "src/press.tsx": 'export function Press({ onPick }: { onPick: () => void }) { return <button type="button" onClick={onPick}>x</button>; }\n',
  "src/pages/index.tsx": page,
});
