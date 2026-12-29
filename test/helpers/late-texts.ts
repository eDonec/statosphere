export interface Values {
  id: number;
  n: number;
  s: string;
  z: string | null;
}

const layouts = (one: string, other: string): string[] => [
  `<p>{${one}}<small>x</small></p>`,
  `<p><b>a</b>{${one}}<small>x</small></p>`,
  `<p><small>x</small>{${one}}</p>`,
  `<p>{${one}}<small>x</small>{${other}}</p>`,
  `<p><b>a</b>{${one}}<small>x</small>{${other}}<b>b</b></p>`,
  `<p>{${one}}<font-icon>x</font-icon></p>`,
  `<p>{${one}}{sale && <b>!</b>} items</p>`,
  `<p>{${one}}</p>`,
];

const cells = (from = ""): string => {
  const [n, s, z] = [`${from}n`, `${from}s`, `${from}z ?? ""`];
  return [...layouts(n, n), ...layouts(s, n), ...layouts(z, s)].join("");
};

const written = (value: number | string | null): string => `${value ?? ""}`;

export function expected({ n, s, z }: Values): string {
  const filled = (one: string, other: string): string => layouts("one", "other").join("").replaceAll("{sale && <b>!</b>}", "").replaceAll("{one}", one).replaceAll("{other}", other);
  return filled(written(n), written(n)) + filled(written(s), written(n)) + filled(written(z), written(s));
}

const props = "{ n, s, z }: { n: number; s: string; z: string | null }";
const pass = (from: string): string => `n={${from}.n} s={${from}.s} z={${from}.z}`;

const rows: Readonly<Record<string, string>> = {
  "the elements of a row": `<div class="cells">${cells("item.")}</div>`,
  "a plain component in a row": `<Plain ${pass("item")} />`,
  "a live component in a row": `<Live ${pass("item")} />`,
  "a component in a component of a row": `<Outer ${pass("item")} />`,
  "a component in the children of one": `<Box><Live ${pass("item")} /></Box>`,
  "a list of components in a row": `<div>{item.all.map((inner) => <Live key={inner.id} ${pass("inner")} />)}</div>`,
  "a list of elements in a row": `<div>{item.all.map((inner) => <div key={inner.id} class="cells">${cells("inner.")}</div>)}</div>`,
  "a side of a condition in a row": `<div>{item.on ? <div class="cells">${cells("item.")}</div> : <i>off</i>}</div>`,
  "a live component in a side in a row": `<div>{item.on && <Live ${pass("item")} />}</div>`,
};

const alone: Readonly<Record<string, string>> = {
  "a branch that starts hidden": `<div>{on && <div class="cells">${cells("one.")}</div>}</div>`,
  "a component in a branch that starts hidden": `<div>{on && <Live ${pass("one")} />}</div>`,
  "a component that is passed state in one": `<div>{on ? <Outer ${pass("one")} /> : <i>off</i>}</div>`,
  "a live component in the page": `<div><Live ${pass("one")} /></div>`,
};

export const names: readonly string[] = [...Object.keys(rows), ...Object.keys(alone)];
export const rowed = Object.keys(rows).length;

const appOf = (inside: string, name: string): string => `export function ${name}({ first, second, third }: Start) {
  let items = $state<Item[]>(first);
  let one = $state<Values>(first[0]!);
  let on = $state(false);
  return (
    <section>
      <button type="button" class="two" onClick={() => { items = second; one = second[0]!; on = true; }}>Two</button>
      <button type="button" class="three" onClick={() => { items = third; one = third[0]!; on = true; }}>Three</button>
      <output>{items.length}{one.id}{String(on)}</output>
      ${inside}
    </section>
  );
}
`;

const list = (row: string): string => `<div class="list">{items.map((item) => <div key={item.id} class="row">${row}</div>)}</div>`;

export const cases = [...Object.values(rows).map(list), ...Object.values(alone)];

export const components = `import type { Children } from "statosphere";

const sale: boolean = false;

export interface Values { id: number; n: number; s: string; z: string | null }
export interface Item extends Values { on: boolean; all: Values[] }
interface Start { first: Item[]; second: Item[]; third: Item[] }

function Plain(${props}) {
  return <div class="cells">${cells()}</div>;
}

function Live(${props}) {
  let clicks = $state(0);
  return <div class="cells" title={String(clicks)} onClick={() => clicks++}>${cells()}</div>;
}

function Outer(${props}) {
  return <div><Live n={n} s={s} z={z} /></div>;
}

function Box({ children }: { children: Children }) {
  return <div>{children}</div>;
}

${cases.map((inside, index) => appOf(inside, `Case${index}`)).join("\n")}`;

const values = (id: number, n: number, s: string, z: string | null): Values => ({ id, n, s, z });
const itemOf = (value: Values, on: boolean): object => ({ ...value, on, all: [value] });

export const empty = values(1, 0, "", null);
export const full = values(2, 7, "text", "given");
const [other, refilled] = [values(3, 0, "", null), values(1, 5, "now", "here")];

// The first page shows one row; then rows are new with a text and without one; then each of them changes.
export const steps: readonly (readonly Values[])[] = [[empty], [empty, full, other], [refilled, { ...full, n: 0, s: "", z: null }, { ...other, n: 1, s: "b", z: "c" }]];

const start = steps.map((step, at) => step.map((value, index) => itemOf(value, at > 0 || index > 0)));

export const page = `import { ${cases.map((_, index) => `Case${index}`).join(", ")} } from "../components/cases";
import type { Item } from "../components/cases";

const [first, second, third] = ${JSON.stringify(start)} as [Item[], Item[], Item[]];

export default function Page() {
  return <main>${cases.map((_, index) => `<Case${index} first={first} second={second} third={third} />`).join("")}</main>;
}
`;
