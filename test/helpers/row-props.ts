export const parts = `import type { Children } from "statosphere";

const Menu = $context<{ id: string }>();
const Off = $context<boolean>(false);

function MenuRoot({ disabled = false, children }: { disabled?: boolean; children?: Children }) {
  const id = $id();
  const off = $use(Off);
  return <Menu.Provider value={{ id }}><Off.Provider value={disabled || off}>{children}</Off.Provider></Menu.Provider>;
}

export function DropdownMenu(props: { disabled?: boolean; children?: Children }) {
  return <MenuRoot {...props} />;
}

export function DropdownMenuTrigger({ children }: { children?: Children }) {
  const { id } = $use(Menu);
  const off = $use(Off);
  return <button type="button" class="trigger" popovertarget={id} disabled={off}>{children}</button>;
}

export function DropdownMenuContent({ children }: { children?: Children }) {
  const { id } = $use(Menu);
  return <div class="content" popover="auto" id={id}>{children}</div>;
}

export const RowMenu = ({ label }: { label: string }) => (
  <DropdownMenu>
    <DropdownMenuTrigger>Open</DropdownMenuTrigger>
    <DropdownMenuContent>{label}</DropdownMenuContent>
  </DropdownMenu>
);

export function Field({ id, start }: { id: string; start: string }) {
  const first = start.toUpperCase();
  return <input id={id} value={first} />;
}

export function Tone({ tone, children }: { tone: string; children?: Children }) {
  const looks: string[] = [];
  if (tone !== "") looks.push(\`tone-\${tone}\`);
  return <b class={looks.join(" ")}>{children}</b>;
}

export function Toned({ tone, children }: { tone: string; children?: Children }) {
  const looks = $derived(tone === "" ? [] : [\`tone-\${tone}\`]);
  return <b class={looks.join(" ")}>{children}</b>;
}

const Choice = $context<{ first: string | null }>();

export function Select({ defaultValue, children }: { defaultValue?: string; children?: Children }) {
  const first = defaultValue ?? null;
  return <Choice.Provider value={{ first }}><div class="select">{children}</div></Choice.Provider>;
}

export function SelectTrigger({ id }: { id?: string }) {
  const { first } = $use(Choice);
  return <button type="button" id={id} class="chosen">{first ?? "none"}</button>;
}
`;

const list = (row: string): string => `import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Field, RowMenu, Select, SelectTrigger, Tone, Toned } from "./parts";

export function App() {
  let items = $state([{ id: "a", text: "one" }, { id: "b", text: "two" }]);
  return (
    <section>
      <ul>{items.map((item) => <li key={item.id}>${row}</li>)}</ul>
      <button type="button" class="change" onClick={() => (items = items.map((item) => ({ ...item, text: "new" })))}>Change</button>
      <button type="button" class="add" onClick={() => (items = [...items, { id: "c", text: "three" }])}>Add</button>
    </section>
  );
}

export const kept = [DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Field, RowMenu, Select, SelectTrigger, Tone, Toned].length;
`;

// Each: what stands in the row, and the same component where no list is near.
export const rows: Readonly<Record<string, { row: string; still: string; html: RegExp; refused?: RegExp }>> = {
  "a constant made from the prop": { row: '<Field id={"f-" + item.id} start={item.text} />', still: '<Field id="still" start="x" />', html: /<input id="still" value="X">/ },
  "a statement that reads the prop": { row: "<Tone tone={item.text}>{item.text}</Tone>", still: '<Tone tone="x">y</Tone>', html: /<b class="tone-x">y<\/b>/, refused: /SS1104[\s\S]*reads state `tone`[\s\S]*\$derived/ },
  "a value derived from the prop": { row: "<Toned tone={item.text}>{item.text}</Toned>", still: '<Toned tone="x">y</Toned>', html: /<b class="tone-x">y<\/b>/ },
  "a root that is a provider": { row: '<Select defaultValue={item.text}><SelectTrigger id={"s-" + item.id} /></Select>', still: '<Select defaultValue="x"><SelectTrigger id="still" /></Select>', html: /<div class="select"><button type="button" id="still" class="chosen">x<\/button><\/div>/ },
  "a root that is a provider around two elements": { row: "<RowMenu label={item.text} />", still: "<DropdownMenu><DropdownMenuTrigger>x</DropdownMenuTrigger><DropdownMenuContent>x</DropdownMenuContent></DropdownMenu>", html: /<button type="button" class="trigger" popovertarget="s1">x<\/button><div class="content" popover="auto" id="s1">x<\/div>/ },
};

export const filesOf = (row: string, still: string): Record<string, string> => ({
  "src/components/parts.tsx": parts,
  "src/components/app.tsx": list(row),
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
  "src/pages/still.tsx": `import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Field, RowMenu, Select, SelectTrigger, Tone, Toned } from "../components/parts";\nexport const kept = [DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Field, RowMenu, Select, SelectTrigger, Tone, Toned].length;\nexport default () => <main>${still}</main>;\n`,
});

// Live components that return a static one, by what that gives back. A use of each is in a row and beside the list.
const around: Readonly<Record<string, string>> = {
  OneElement: "<DropdownMenu><b>{label}</b></DropdownMenu>",
  AText: "<DropdownMenu>{label}</DropdownMenu>",
  AChoice: '<DropdownMenu>{label === "one" ? <b>{label}</b> : <i>{label}</i>}</DropdownMenu>',
  AList: '<DropdownMenu>{["p", "q"].map((side) => <b key={side}>{label}</b>)}</DropdownMenu>',
  AFragment: "<Through><b>{label}</b><i>x</i></Through>",
  AnotherOne: "<RowMenu label={label} />",
  ItsOwnLive: "<DropdownMenu><Field id=\"none\" start={label} /></DropdownMenu>",
};

export const shapes: readonly string[] = [...Object.keys(around), "ItsChildren"];

const useOf = (name: string, label: string): string => (name === "ItsChildren" ? `<${name} label={${label}}><b>a</b><i>{${label}}</i></${name}>` : `<${name} label={${label}} />`);

export const shapeFiles = (row = (name: string): string => `<li key={item.id}>${useOf(name, "item.text")}</li>`): Record<string, string> => ({
  "src/components/parts.tsx": `${parts}
export const Through = ({ children }: { children?: Children }) => <>{children}</>;
export const Still = ({ label }: { label: string }) => {
  $effect(() => void (document.title = label));
  return <DropdownMenu><b class="still">still</b></DropdownMenu>;
};
export const ItsChildren = ({ label, ...rest }: { label: string; children?: Children }) => {
  $effect(() => void (document.title = label));
  return <DropdownMenu {...rest} />;
};
${Object.entries(around).map(([name, html]) => `export const ${name} = ({ label }: { label: string }) => ${html};`).join("\n")}
`,
  "src/components/app.tsx": `import { ${[...shapes, "Still"].join(", ")} } from "./parts";

export function App() {
  let items = $state([{ id: "a", text: "one" }, { id: "b", text: "two" }]);
  return (
    <section>
${shapes.map((name) => `      <ul class="${name}">{items.map((item) => ${row(name)})}</ul>\n      <div class="${name}">${useOf(name, 'items[0]?.text ?? ""')}</div>`).join("\n")}
      <div class="Still"><Still label={items[0]?.text ?? ""} /></div>
      <button type="button" class="change" onClick={() => (items = items.map((item) => ({ ...item, text: "new" })))}>Change</button>
      <button type="button" class="add" onClick={() => (items = [...items, { id: "c", text: "three" }])}>Add</button>
    </section>
  );
}
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
  "src/pages/still.tsx": 'import { DropdownMenu } from "../components/parts";\nexport default () => <main><DropdownMenu><b>1</b><i>2</i></DropdownMenu><DropdownMenu><b>3</b></DropdownMenu></main>;\n',
});

export const asRow = (name: string): string => useOf(name, "item.text").replace(" label", " key={item.id} label");

// Components that only return the one that reads the prop, by where they stand: what is in the row, and whether that is the row itself.
const returning: Readonly<Record<string, (props: string) => string>> = {
  Named: (props) => `<li key={item.id}><Named ${props} /></li>`,
  Spread: (props) => `<li key={item.id}><Spread ${props} /></li>`,
  Two: (props) => `<li key={item.id}><Two ${props} /></li>`,
  OtherFile: (props) => `<li key={item.id}><OtherFile ${props} /></li>`,
  Itself: (props) => `<Itself key={item.id} ${props} />`,
  Side: (props) => `<li key={item.id}>{on && <Named ${props} />}</li>`,
  Packaged: (props) => `<li key={item.id}><Packaged ${props} /></li>`,
};

export const returned: readonly string[] = Object.keys(returning);

const reader = (name: string, tag = "input"): string => `export function ${name}({ id, start }: Props) {
  const first = start.toUpperCase();
  return ${tag === "input" ? "<input id={id} value={first} />" : "<li><input id={id} value={first} /></li>"};
}`;
const props = "type Props = { id: string; start: string };";

export const returnedFiles: Record<string, string> = {
  "node_modules/fields/package.json": JSON.stringify({ name: "fields", type: "module", exports: "./index.tsx", statosphere: true }),
  "node_modules/fields/index.tsx": `${props}\n${reader("Inner")}\nexport function Packaged({ id, start }: Props) { return <Inner id={id} start={start} />; }\n`,
  "src/components/field.tsx": `${props}\n${reader("Field")}\n${reader("Row", "li")}\n`,
  "src/components/around.tsx": `import { Field, Row } from "./field";
${props}
${reader("Near")}
export function Named({ id, start }: Props) { return <Near id={id} start={start} />; }
export function Spread(props: Props) { return <Near {...props} />; }
export function Two({ id, start }: Props) { return <Named id={id} start={start} />; }
export function OtherFile({ id, start }: Props) { return <Field id={id} start={start} />; }
export function Itself({ id, start }: Props) { return <Row id={id} start={start} />; }
`,
  "src/components/app.tsx": `import { Itself, Named, OtherFile, Spread, Two } from "./around";
import { Packaged } from "fields";
export function App() {
  let items = $state([{ id: "a", text: "one" }, { id: "b", text: "two" }]);
  let on = $state(false);
  return (
    <section>
${Object.entries(returning).map(([name, row]) => `      <ul class="${name}">{items.map((item) => ${row(`id={"${name}-" + item.id} start={item.text}`)})}</ul>`).join("\n")}
      <button type="button" class="on" onClick={() => (on = true)}>On</button>
      <button type="button" class="change" onClick={() => (items = items.map((item) => ({ ...item, text: "new" })))}>Change</button>
      <button type="button" class="add" onClick={() => (items = [...items, { id: "c", text: "three" }])}>Add</button>
    </section>
  );
}
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
};
