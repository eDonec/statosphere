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

const chosen = `import type { Children } from "statosphere";
const Size = $context<{ size: string }>();
export function Two({ children }: { children?: Children }) { return <><i class="two" />{children}</>; }
function Provided({ children }: { children?: Children }) { return <Size.Provider value={{ size: "s" }}><i class="two" />{children}</Size.Provider>; }
type Props = { id: string; render?: JSX.Element; children?: Children };
export function Row({ id, render, children }: Props) {
  return render ? <Two>{render}{children}</Two> : <li id={id}>{children}</li>;
}
export function Early(props: Props) {
  if (props.render) return <Provided>{props.render}{props.children}</Provided>;
  return <li id={props.id}>{props.children}</li>;
}
export function Passed({ id, children }: Props) { return <Row id={id}>{children}</Row>; }
export function PassedOn({ id, render, children }: Props) { return <Row id={id} render={render}>{children}</Row>; }
export function Open({ id, closed, children }: Props & { closed?: boolean }) {
  return closed ? <li id={id}>{children}</li> : <Two>{children}</Two>;
}
export function Clicked({ id, render, children }: Props) {
  return render ? <Two>{render}{children}</Two> : <li id={id} onClick={(event) => event.currentTarget.classList.toggle("clicked")}>{children}</li>;
}
`;

// A row whose component returns several elements where it is given `render`: the rows that no `render` reaches, and those that one does.
export const chosenRows: readonly string[] = ["Row", "Early", "Passed", "PassedOn", "Clicked", "Unsettled"];
export const chosenAway: Readonly<Record<string, RegExp>> = {
  '<Row key={id} id={id} render={<b>x</b>}>{id}</Row>': /`<Row>`, which is given `render` here,/,
  '<Early key={id} id={id} render={<b>x</b>}>{id}</Early>': /`<Early>`, which is given `render` here,/,
  '<PassedOn key={id} id={id} render={<b>x</b>}>{id}</PassedOn>': /`<PassedOn>`, which is given `render` here,/,
  "<Open key={id} id={id}>{id}</Open>": /`<Open>`, which is without `closed` here,/,
};

export const chosenFiles = (rows: readonly string[], beside = ""): Record<string, string> => ({
  "src/components/chosen.tsx": chosen,
  "src/components/app.tsx": `import { ${["Clicked", "Early", "Open", "Passed", "PassedOn", "Row"].filter((name) => [...rows, beside].some((text) => text.includes(`<${name} `))).join(", ")} } from "./chosen";
const settings: Record<string, { id: string; render?: JSX.Element }> = {};
const pick = (name: string): { id: string; render?: JSX.Element } => settings[name] ?? { id: name };
const more = pick("m");
export function App() {
  let items = $state(["a"]);
  return <section><button type="button" class="add" onClick={() => (items = [...items, "b"])}>Add</button>${rows.map((row, at) => `<ul class="list${at}">{items.map((id) => ${row})}</ul>`).join("")}${beside}</section>;
}
export const kept = more.id;
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
});

export const rowOfChosen = (name: string): string => (name === "Unsettled" ? '<Row key={id} render={more.render} id={"Unsettled-" + id}>{id}</Row>' : `<${name} key={id} id={"${name}-" + id}>{id}</${name}>`);
export const givenBeside = '<div class="beside"><Row id="s" render={<b>x</b>}>s</Row><Early id="t" render={<b>y</b>}>t</Early><Clicked id="u" render={<b>z</b>}>u</Clicked></div>';

const handing = `import type { Children } from "statosphere";
const Slot = $context<{ name: string; children?: Children } | null>(null);
type Render = JSX.Element | ((props: { children?: Children }) => JSX.Element);
export interface TriggerProps { render?: Render; children?: Children; onMouseDown?: (event: MouseEvent) => void }
function Part({ render, name, children }: { render: Render; name: string; children?: Children }) {
  return typeof render === "function" ? <Slot.Provider value={null}>{render({ children })}</Slot.Provider> : <Offered name={name} content={children} render={render} />;
}
function Offered({ name, content, render }: { name: string; content?: Children; render: JSX.Element }) {
  return <Slot.Provider value={{ name, children: content }}>{render}<Checked name={name} /></Slot.Provider>;
}
function Checked({ name }: { name: string }) {
  if (name === "") throw new Error("no name");
  return null;
}
function ButtonPart({ render, name, children, ...props }: TriggerProps & { name: string }) {
  const slot = $use(Slot);
  return render ? <Part render={render} name={name} children={children} /> : <button type="button" class={name} {...props}><Slot.Provider value={null}>{children ?? slot?.children}</Slot.Provider></button>;
}
export function Trigger(props: TriggerProps) {
  return <ButtonPart name="trigger" {...props} />;
}
`;

interface Elsewhere {
  beside?: string;
  page?: string;
  before?: string;
  after?: string;
}

const heard = (render: string): string => `import { Trigger } from "../components/trigger";
function Heard() {
  let hits = $state(0);
  return <section><Trigger onMouseDown={() => (hits += 1)} render={${render}}>x</Trigger><output>{hits}</output></section>;
}
export default () => <main><Heard /></main>;
`;

// A component that hands on to one with several results, in a side of a condition, where only other uses give the prop that chooses them.
export const handedElsewhere: Readonly<Record<string, Elsewhere>> = {
  "nowhere": {},
  "on another page": { page: "<Trigger render={<b>given</b>}>x</Trigger>" },
  "beside it": { beside: "<Trigger render={<b>given</b>}>x</Trigger>" },
  "with a handler on a page before": { before: heard("<b>given</b>") },
  "with a handler on a page after": { after: heard("<b>given</b>") },
  "as a function with a handler beside it": { beside: `<Trigger onMouseDown={() => (hits += 1)} render={({ children }) => <b>{children}</b>}>given</Trigger>` },
};
export const handedFiles = ({ beside = "", page = "", before, after }: Elsewhere): Record<string, string> => ({
  "src/components/trigger.tsx": handing,
  "src/components/app.tsx": `import { Trigger } from "./trigger";
export function App() {
  let shown = $state(true);
  let hits = $state(0);
  return <section><button type="button" class="toggle" onClick={() => (shown = !shown)}>Toggle</button><output>{hits}</output><div class="side">{shown && <Trigger onMouseDown={() => (hits += 1)}>Goes</Trigger>}</div>${beside}</section>;
}
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
  "src/pages/other.tsx": `import { Trigger } from "../components/trigger";\nexport default () => <main><Trigger>plain</Trigger>${page}</main>;\n`,
  ...(before !== undefined && { "src/pages/before.tsx": before }),
  ...(after !== undefined && { "src/pages/way.tsx": after }),
});

// Components that choose a fragment or a row by a test of a prop, with a use that comes to the row and one that does not.
const two = "<Two>{children}</Two>";
const one = "<li id={id} onKeyDown={onKeyDown} onClick={(event) => event.currentTarget.classList.add(\"clicked\")}>{children}</li>";
const testing: Readonly<Record<string, readonly [body: string, one: string, two: string]>> = {
  NotEarly: [`if (!render) return ${one};\n  return ${two};`, "", " render={<b>x</b>}"],
  Undefined: [`return render === undefined ? ${one} : ${two};`, "", " render={<b>x</b>}"],
  Defined: [`return render !== undefined ? ${two} : ${one};`, "", " render={<b>x</b>}"],
  NotNull: [`return render != null ? ${two} : ${one};`, "", " render={<b>x</b>}"],
  Both: [`return render && kind ? ${two} : ${one};`, " render={<b>x</b>}", ' render={<b>x</b>} kind="k"'],
  Kind: [`return kind === "group" ? ${two} : ${one};`, ' kind="item"', ' kind="group"'],
  KindLeft: [`return kind === "group" ? ${two} : ${one};`, "", ' kind="group"'],
  Switched: [`switch (kind) {\n    case "group":\n      return ${two};\n    default:\n      return ${one};\n  }`, ' kind="item"', ' kind="group"'],
  Plain: [`return kind ? ${one} : ${two};`, ' kind="item"', ""],
  Unread: [`const isGroup = kind?.startsWith("g") === true;\n  return isGroup ? ${two} : ${one};`, ' kind="item"', ' kind="group"'],
};
export const tested = Object.keys(testing);
const wrapping: Readonly<Record<string, string>> = {
  Around: "({ ...props }: Props) {\n  return <Inner {...props} />;\n}",
  Named: "({ id, render, kind, children, onKeyDown }: Props) {\n  return <Inner onKeyDown={onKeyDown} id={id} render={render} kind={kind}>{children}</Inner>;\n}",
  Fallen: "({ id, render, kind, children, onKeyDown }: Props) {\n  return <Inner onKeyDown={onKeyDown} id={id} render={render ?? undefined} kind={kind ?? undefined}>{children}</Inner>;\n}",
  Kept: "({ id, render, kind, children, onKeyDown }: Props) {\n  const given = render;\n  const named = kind;\n  return <Inner onKeyDown={onKeyDown} id={id} render={given} kind={named}>{children}</Inner>;\n}",
  Made: "({ id, render, kind, children, onKeyDown }: Props) {\n  return <Inner onKeyDown={onKeyDown} id={id} render={render ? <b>made</b> : undefined} kind={kind === \"\" ? undefined : kind}>{children}</Inner>;\n}",
};
const wrappers = Object.keys(wrapping);
// `Unread` and what wraps it give one element or not by a test that is no plain one, so no use may give it several.
export const testedFiles = (handler: boolean, isBeside: boolean): Record<string, string> => {
  const parts = Object.entries(testing).flatMap(([name, [body]]) => [
    `export function ${name}({ id, render, kind, children, onKeyDown }: Props) {\n  ${body}\n}`,
    ...wrappers.map((wrapper) => `export function ${wrapper}${name}${wrapping[wrapper]?.replaceAll("Inner", name)}`),
  ]);
  const names = testedNames;
  const given = (name: string) => testing[name.replace(new RegExp(`^(${wrappers.join("|")})`), "")] ?? ["", "", ""];
  const beside = names.filter((name) => !name.endsWith("Unread")).map((name) => `<div class="beside"><${name} id="${name}-beside"${given(name)[2]}${handler ? " onKeyDown={() => (hits += 1)}" : ""}>x</${name}></div>`);
  return {
    "src/components/tested.tsx": `import type { Children } from "statosphere";\ninterface Props { id?: string; render?: JSX.Element; kind?: string; children?: Children; onKeyDown?: () => void }\nconst Two = ({ children }: { children?: Children }) => <><i>two</i>{children}</>;\n${parts.join("\n")}\n`,
    "src/components/app.tsx": `import { ${names.join(", ")} } from "./tested";
export function App() {
  let items = $state([{ id: "a" }]);
  let shown = $state(true);
  let hits = $state(0);
  return <section><output>{hits}</output><button type="button" class="add" onClick={() => (items = [...items, { id: "b" }])}>Add</button><button type="button" class="toggle" onClick={() => (shown = !shown)}>Toggle</button>${names.map((name) => `<ul class="${name}">{items.map((item) => <${name} key={item.id} id={"${name}-" + item.id}${given(name)[1]}>{item.id}</${name}>)}</ul><ul class="side-${name}">{shown && <${name}${given(name)[1]}>s</${name}>}</ul>`).join("")}${isBeside ? beside.join("") : ""}</section>;
}
`,
    "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
  };
};
export const testedNames = tested.flatMap((name) => [name, ...wrappers.map((wrapper) => wrapper + name)]);

// A component with state of its own, whose uses come to its own element and to a template, in one page.
export const bothWays: Readonly<Record<string, string>> = {
  "src/components/count.tsx": `import type { Children } from "statosphere";
interface Props { id: string; wide?: boolean; label: string; children?: Children }
const Two = ({ children }: { children?: Children }) => <><i>two</i>{children}</>;
function Frame({ id, kind, children }: { id: string; kind: string; children?: Children }) {
  return kind === "wide" ? <Two>{children}</Two> : <div id={id}>{children}</div>;
}
function Panel({ id, wide, label, children }: Props) {
  let hits = $state(0);
  return <Frame id={id} kind={wide ? "wide" : "small"}><button type="button" class={"own-" + id} onClick={() => (hits += 1)}>{hits}</button><b>{label}</b>{children}</Frame>;
}
function Chosen({ id, wide, label, children }: Props) {
  let hits = $state(0);
  return wide ? <Two><button type="button" class={"own-" + id} onClick={() => (hits += 1)}>{hits}</button><b>{label}</b>{children}</Two> : <div id={id}><button type="button" class={"own-" + id} onClick={() => (hits += 1)}>{hits}</button><b>{label}</b>{children}</div>;
}
export const Middle = ({ ...props }: Props) => <Chosen {...props} />;
export function Outer({ id, wide, label, children }: Props) {
  let hits = $state(0);
  return <Middle id={id} wide={wide} label={label}><button type="button" class={"outer-" + id} onClick={() => (hits += 1)}>{hits}</button>{children}</Middle>;
}
export { Panel };
`,
  "src/components/app.tsx": `import { Middle, Outer, Panel } from "./count";
export function App() {
  let label = $state("first");
  let shown = $state(true);
  return <section><button type="button" class="change" onClick={() => { label = "second"; shown = !shown; }}>Change</button><div class="wide"><Outer id="wide" wide label={label} /></div><div class="small">{shown && <Outer id="small" label={label} />}</div><div class="kept"><Outer id="kept" label={label}><i>in</i></Outer></div><Middle id="middle" wide label="static" /><Middle id="follows" label={label} /><div class="panel"><Panel id="panel" wide label={label} /></div></section>;
}
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <main><App /></main>;\n',
};
