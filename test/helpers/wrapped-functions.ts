const uses = {
  Text: '<Text k={k} fn={(x) => fn(x)} />',
  Pressed: '<Pressed k={k} fn={(x) => fn(x)} />',
  Tested: '<Tested k={k} fn={(x) => fn(x)} />',
  Twice: '<Twice k={k} fn={(x) => fn(x)} />',
  Row: '<ul>{rows.map((row) => <li key={row}><Text k={k} fn={(x) => fn(x)} /></li>)}</ul>',
  RowPressed: '<ul>{rows.map((row) => <li key={row}><Pressed k={k} fn={(x) => fn(x)} /></li>)}</ul>',
  Side: '{open && <Text k={k} fn={(x) => fn(x)} />}',
  Child: "{children({ k, fn: (x) => fn(x) })}",
  Own: "<Text k={k} fn={own} />",
} as const;

export type WrappedForm = keyof typeof uses;
export const wrappedForms = Object.keys(uses) as WrappedForm[];
const isRow = (form: WrappedForm): boolean => form.startsWith("Row");

const given = (form: WrappedForm): string => `
function ${form}Giver({ id, fn${form === "Child" ? ", children" : ""} }: { id: string; fn: Fn${form === "Child" ? "; children: (given: { k: number; fn: Fn }) => Children" : ""} }) {
  let k = $state(0);${isRow(form) ? "\n  let rows = $state([1]);" : ""}${form === "Side" ? "\n  let open = $state(false);" : ""}${form === "Own" ? "\n  const own = (x: number): string => fn(x);" : ""}
  return <section id={id}><button type="button" class="k" onClick={() => (k += 1)}>k</button>${isRow(form) ? '<button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button>' : ""}${form === "Side" ? '<button type="button" class="turn" onClick={() => (open = !open)}>turn</button>' : ""}<div>${uses[form]}</div></section>;
}`;

const use = (form: WrappedForm, name: string, fn: string): string =>
  form === "Child" ? `<ChildGiver id="${name}Child" fn={${fn}}>{({ k, fn }) => <p><b>{fn(k)}</b></p>}</ChildGiver>` : `<${form}Giver id="${name}${form}" fn={${fn}} />`;

export const wrappedPage = `import type { Children } from "statosphere";
type Fn = (x: number) => string;
const Text = ({ k, fn }: { k: number; fn: Fn }) => <p><b>{fn(k)}</b></p>;
function Pressed({ k, fn }: { k: number; fn: Fn }) {
  let said = $state("-");
  return <p><button type="button" class="say" onClick={() => (said = fn(k))}>say</button><b>{said}</b></p>;
}
const Tested = ({ k, fn }: { k: number; fn?: Fn }) => <p><b>{fn ? "has" : "lacks"}</b><i>{k}</i></p>;
const Twice = ({ k, fn }: { k: number; fn: Fn }) => <div><Text k={k} fn={(x) => fn(x)} /></div>;
${wrappedForms.map(given).join("\n")}
export default function Page() {
  let mark = $state("m");
  return <main><button type="button" id="mark" onClick={() => (mark += "!")}>mark</button>
    ${wrappedForms.map((form) => use(form, "state", "(x) => mark + x")).join("\n    ")}
    ${wrappedForms.map((form) => use(form, "pure", '(x) => "p" + x')).join("\n    ")}
  </main>;
}
`;

export const wrappedAlone = (form: WrappedForm): string => {
  const [head = ""] = wrappedPage.split("\nfunction TextGiver");
  return `${head}\n${given(form)}\nexport default function Page() {\n  let mark = $state("m");\n  return <main><button type="button" onClick={() => (mark += "!")}>mark</button>${use(form, "state", "(x) => mark + x")}</main>;\n}\n`;
};
