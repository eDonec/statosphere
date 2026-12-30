export const parts = `
import type { Children } from "statosphere";
export interface Country { code: string; name: string }
type TextOf = (one: Country) => string;
export const Root = $context<{ picked: string; textOf?: TextOf }>();

export function List({ picked, textOf, children }: { picked: string; textOf?: TextOf; children: Children }) {
  return <div role="listbox"><Root.Provider value={{ picked, textOf }}>{children}</Root.Provider></div>;
}
export function Row({ value }: { value: Country }) {
  const { picked, textOf } = $use(Root);
  return <div role="option" aria-selected={value.code === picked}>{textOf ? textOf(value) : value.code}</div>;
}
export const Direct = ({ value, textOf }: { value: Country; textOf?: TextOf }) => <p class="direct">{textOf ? textOf(value) : value.code}</p>;
export const Through = ({ one, write }: { one: Country; write?: TextOf }) => <section><Direct value={one} textOf={write} /></section>;
export function Told({ value, textOf }: { value: Country; textOf: TextOf }) {
  let text = $state("");
  return <button type="button" class="told" onClick={() => (text = textOf(value))}>{text}</button>;
}
export function ToldInside({ value }: { value: Country }) {
  const { textOf } = $use(Root);
  let text = $state("");
  return <button type="button" class="told-inside" onClick={() => (text = textOf?.(value) ?? "none")}>{text}</button>;
}
export function Unused({ value }: { value: Country }) {
  const { textOf } = $use(Needed);
  return <button type="button" onClick={() => (document.title = textOf(value))}>x</button>;
}
const Needed = $context<{ textOf: TextOf }>();
export function Still({ value, textOf }: { value: Country; textOf: TextOf }) {
  return <b class="still">{textOf(value)}</b>;
}
`;

export const page = `
import { type Country, Direct, List, Root, Row, Still, Through, Told, ToldInside } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }, { code: "CA", name: "Canada" }];
const nameOf = (one: Country) => one.name;

function Rows({ mark }: { mark: string }) {
  let rows = $state(all);
  return (
    <div>
      <button type="button" onClick={() => (rows = [...rows.slice(1), { code: "FR", name: "France" }])}>rows</button>
      <List picked="CA" textOf={(one) => mark + one.name}>{rows.map((one) => <Row key={one.code} value={one} />)}</List>
    </div>
  );
}
function Named() {
  let rows = $state(all);
  return (
    <div class="named">
      <button type="button" onClick={() => (rows = rows.toReversed())}>named</button>
      <List picked="CA" textOf={nameOf}>{rows.map((one) => <Row key={one.code} value={one} />)}</List>
    </div>
  );
}
function Props() {
  let one = $state(all[0] as Country);
  return (
    <div class="props">
      <button type="button" onClick={() => (one = { code: "FR", name: "France" })}>props</button>
      <Direct value={one} textOf={(it) => it.name.toUpperCase()} />
      <Direct value={one} />
      <Through one={one} write={nameOf} />
    </div>
  );
}

const Inside = () => <section class="inside"><Root.Provider value={{ picked: "CA", textOf: (one) => one.name + "!" }}><ToldInside value={all[1] as Country} /></Root.Provider></section>;
const Lent = () => (
  <section class="lent">
    <List picked="CA" textOf={nameOf}><Row value={all[1] as Country} /></List>
    <List picked="CA" textOf={(one) => one.name + "?"}><ToldInside value={all[1] as Country} /></List>
    <Direct value={all[0] as Country} textOf={nameOf} />
  </section>
);
const Outside = () => <section class="outside"><Root.Provider value={{ picked: "CA" }}><ToldInside value={all[1] as Country} /></Root.Provider></section>;

export default function Home() {
  return (
    <main>
      <Rows mark="- " />
      <Named />
      <Props />
      <Told value={all[1] as Country} textOf={(one) => one.name} />
      <Inside />
      <Lent />
      <Outside />
      <Still value={all[0] as Country} textOf={(one) => one.name} />
    </main>
  );
}
`;

const one = "let one = $state(all[0] as Country);";
const next = '<button type="button" onClick={() => (one = all[1] as Country)}>NAME</button>';
const rows = "let rows = $state(all);";
const less = '<button type="button" onClick={() => (rows = rows.slice(1).concat({ code: "FR", name: "France" }))}>NAME</button>';

// Each with the body of a component, what stands before it, and the texts before and after a click.
export const shapes: readonly { name: string; setup: string; body: string; before?: string; texts: readonly string[]; later: readonly string[] }[] = [
  { name: "an item of a row", setup: rows, body: `${less}<ul>{rows.map((one) => <li key={one.code}><Direct value={one} textOf={nameOf} /></li>)}</ul>`, texts: ["United States", "Canada"], later: ["Canada", "France"] },
  { name: "a row", setup: rows, body: `${less}<ul>{rows.map((one) => <Direct key={one.code} value={one} textOf={(it) => it.name + "?"} />)}</ul>`, texts: ["United States?", "Canada?"], later: ["Canada?", "France?"] },
  { name: "the item in a function", setup: rows, body: `${less}<ul>{rows.map((one) => <Direct key={one.code} value={one} textOf={(it) => it.name + one.code} />)}</ul>`, texts: ["United StatesUS", "CanadaCA"], later: ["CanadaCA", "FranceFR"] },
  { name: "a branch", setup: one, body: `${next}{one.code === "CA" ? <Direct value={one} textOf={nameOf} /> : <p class="direct">none</p>}`, texts: ["none"], later: ["Canada"] },
  { name: "a choice", setup: one, body: `${next}<Direct value={one} textOf={all.length > 1 ? nameOf : undefined} /><Direct value={one} textOf={all.length > 2 ? nameOf : undefined} />`, texts: ["United States", "US"], later: ["Canada", "CA"] },
  { name: "a function of the component", setup: `${one} const loud = (it: Country) => it.name.toUpperCase(); function twice(it: Country) { return loud(it) + loud(it); }`, body: `${next}<Direct value={one} textOf={loud} /><Direct value={one} textOf={twice} />`, texts: ["UNITED STATES", "UNITED STATESUNITED STATES"], later: ["CANADA", "CANADACANADA"] },
  { name: "the rest of the props", before: "const Rest = ({ value, ...rest }: { value: Country; textOf?: (one: Country) => string }) => <section><Direct value={value} {...rest} /></section>;", setup: one, body: `${next}<Rest value={one} textOf={nameOf} /><Rest value={one} />`, texts: ["United States", "US"], later: ["Canada", "CA"] },
  { name: "a function made from a prop", before: 'function Made({ value, label }: { value: Country; label?: (one: Country) => string }) { const text = (one: Country) => (label ? label(one) : one.code); return <Root.Provider value={{ picked: "", textOf: text }}><Row value={value} /></Root.Provider>; }', setup: one, body: `${next}<Made value={one} label={nameOf} /><Made value={one} />`, texts: ["United States", "US"], later: ["Canada", "CA"] },
  { name: "a derived constant", before: 'function Titled({ value, label }: { value: Country; label: (one: Country) => string }) { const text = $derived(label(value)); return <p class="direct" title={text}>{text}</p>; }', setup: one, body: `${next}<Titled value={one} label={nameOf} />`, texts: ["United States"], later: ["Canada"] },
  { name: "a plain constant", before: 'function Plain({ value, label }: { value: Country; label: (one: Country) => string }) { const text = label(value); return <p class="direct">{text}</p>; }', setup: one, body: `${next}<Plain value={one} label={nameOf} />`, texts: ["United States"], later: ["Canada"] },
  { name: "a name that reads state", setup: `${one} let mark = $state("-"); const said = (it: Country) => mark + it.name; const twice = (it: Country) => said(it) + mark;`, body: `<button type="button" onClick={() => { one = all[1] as Country; mark += "!"; }}>NAME</button><Direct value={one} textOf={said} /><Direct value={one} textOf={twice} />`, texts: ["-United States", "-United States-"], later: ["-!Canada", "-!Canada-!"] },
  { name: "a name that reads state, in a row", setup: `${rows} let mark = $state("-"); const said = (it: Country) => mark + it.name;`, body: `<button type="button" onClick={() => { rows = rows.slice(1).concat({ code: "FR", name: "France" }); mark += "!"; }}>NAME</button><ul>{rows.map((one) => <li key={one.code}><Direct value={one} textOf={said} /></li>)}</ul>`, texts: ["-United States", "-Canada"], later: ["-!Canada", "-!France"] },
  { name: "state beside a component whose script calls it", setup: `${one} let mark = $state("-");`, before: 'function Both({ value, label }: { value: Country; label: (one: Country) => string }) { let said = $state(""); return <section><button type="button" onClick={() => (said = label(value))}>{said}</button><Direct value={value} textOf={label} /></section>; }', body: `<button type="button" onClick={() => { one = all[1] as Country; mark += "!"; }}>NAME</button><Direct value={one} textOf={(it) => mark + it.name} /><Both value={one} label={nameOf} />`, texts: ["-United States", "United States"], later: ["-!Canada", "Canada"] },
  { name: "a value of a call", before: "const madeBy = (end: number) => (it: Country) => it.name + end;", setup: one, body: `${next}<Direct value={one} textOf={madeBy(1)} /><Through one={one} write={madeBy(2)} />`, texts: ["United States1", "United States2"], later: ["Canada1", "Canada2"] },
  { name: "two providers of one context", before: 'const Loud = ({ children }: { children: Children }) => <section><Root.Provider value={{ picked: "", textOf: (it) => it.name + "!" }}>{children}</Root.Provider></section>;\nconst Low = ({ children }: { children: Children }) => <section><Root.Provider value={{ picked: "", textOf: (it) => it.name + "." }}>{children}</Root.Provider></section>;', setup: one, body: `${next}<Loud><Row value={one} /></Loud><Low><Row value={one} /></Low>`, texts: ["United States!", "United States."], later: ["Canada!", "Canada."] },
  { name: "a function for a text and a script", before: 'function Pressing({ value, label }: { value: Country; label: (one: Country) => string }) { let said = $state(""); return <section><button type="button" onClick={() => (said = label(value))}>{said}</button><Same value={value} textOf={label} /></section>; }\nconst Same = ({ value, textOf }: { value: Country; textOf: (one: Country) => string }) => <p class="direct">{textOf(value)}</p>;', setup: one, body: `${next}<Same value={one} textOf={madeBy(3)} /><Pressing value={one} label={nameOf} />`, texts: ["United States3", "United States"], later: ["Canada3", "Canada"] },
  { name: "a field whose name starts with on", before: 'const Say = $context<{ value: Country; onSay?: (one: Country) => string }>({ value: { code: "", name: "" } });\nconst Saying = ({ value, children }: { value: Country; children: Children }) => <section><Say.Provider value={{ value, onSay: (one) => one.name + "!" }}>{children}</Say.Provider></section>;\nfunction Said() { const { value, onSay } = $use(Say); let told = $state(""); return <p class="direct" onClick={() => (told = onSay?.(value) ?? "none")}>{told}{onSay ? onSay(value) : ""}</p>; }', setup: one, body: `${next}<Saying value={one}><Said /></Saying>`, texts: ["United States!"], later: ["Canada!"] },
  { name: "a function of the component that calls it", setup: 'let mark = $state("a");', before: 'function Saying1({ label }: { label: (n: number) => string }) { const once = () => label(1); return <p class="direct">{once()}</p>; }\nfunction Saying2(props: { label: (n: number) => string }) { function once() { return props.label(2); } return <p class="direct">{once()}</p>; }', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Saying1 label={(n) => mark + n} /><Saying2 label={(n) => mark + n} />', texts: ["a1", "a2"], later: ["ab1", "ab2"] },
  { name: "a function handed on beside state", before: 'function Counted({ label }: { label: (n: number) => string }) { let n = $state(1); return <section><Shown1 value={n} label={label} /><button type="button" onClick={() => n++}>{n}</button></section>; }\nfunction Shown1({ value, label }: { value: number; label: (n: number) => string }) { return <p class="direct">{label(value)}</p>; }', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Counted label={(n) => mark + n} /><Counted label={(n) => "f" + n} />', texts: ["a1", "f1"], later: ["ab1", "f1"] },
  { name: "new rows, with nothing that moves the function", before: 'function Lister({ name, format }: { name: string; format: (n: number) => string }) { let rows = $state([1]); return <section><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>{name}</button><ul>{rows.map((row) => <li key={row}><Item format={format} row={row} /></li>)}</ul></section>; }\nconst Item = ({ format, row }: { format: (n: number) => string; row: number }) => <i class="direct">{format(row)}</i>;\nconst upper = (n: number) => "u" + n;', setup: "", body: '<Lister name="NAME" format={(n) => "i" + n} /><Lister name="other" format={upper} />', texts: ["i1", "u1"], later: ["i1", "i2", "u1"] },
  { name: "new rows, where the function is only tested", before: 'function Told({ format, mark }: { format?: (n: number) => string; mark: string }) { return <i class="direct">{format ? "has" : "lacks"}{mark}</i>; }\nfunction Rows({ name, format, mark }: { name: string; mark: string; format?: (n: number) => string }) { let rows = $state([1]); return <section><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>{name}</button><ul>{rows.map((row) => <li key={row}><Told format={format} mark={mark} /></li>)}</ul></section>; }\nconst loud = (n: number) => "l" + n;', setup: 'let mark = $state("a");', body: '<Rows name="NAME" format={loud} mark={mark} /><button type="button" onClick={() => (mark += "b")}>mark</button>', texts: ["hasa"], later: ["hasa", "hasa"] },
  { name: "an optional value that a built row leaves to its list", before: 'function Side({ k, pick }: { k?: number; pick: () => string }) { let picked = $state(""); return <p><button type="button" onClick={() => (picked += pick())}>pick</button>{picked === "" ? <i class="direct">{k === undefined ? "none" : String(k)}</i> : null}</p>; }\nfunction Sides({ k, pick }: { k?: number; pick: () => string }) { let rows = $state([1, 2, 3]); return <section><button type="button" onClick={() => (rows = rows.slice(1))}>less</button><ul>{rows.map((row) => <li key={row}><Side k={k} pick={pick} /></li>)}</ul></section>; }', setup: "let n = $state(0);", body: '<button type="button" onClick={() => (n += 1)}>NAME</button><Sides k={n} pick={() => "x"} />', texts: ["0", "0", "0"], later: ["1", "1", "1"] },
  { name: "a function in a context beside a live value, read there", before: 'const Fns1 = $context<{ format: (n: number) => string; k: number }>();\nfunction Tail1({ format }: { format: (n: number) => string }) { let said = $state(""); return <p><button type="button" onClick={() => (said = format(3))}>say</button>{said}<i class="direct">{format(1)}</i></p>; }\nfunction Middle1() { const { format, k } = $use(Fns1); return <div><s>{k}</s><i class="direct">{format(1)}</i></div>; }\nconst Giver1 = ({ format, k }: { format: (n: number) => string; k: number }) => <div><Fns1.Provider value={{ format, k }}><Middle1 /></Fns1.Provider></div>;', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Giver1 format={(n) => mark + n} k={mark.length} />', texts: ["a1"], later: ["ab1"] },
  { name: "the same, handed on by its name to what calls it in a handler", before: 'const Fns2 = $context<{ format: (n: number) => string; k: number }>();\nfunction Tail2({ format }: { format: (n: number) => string }) { let said = $state(""); return <p><button type="button" onClick={() => (said = format(3))}>say</button>{said}<i class="direct">{format(1)}</i></p>; }\nfunction Middle2() { const { format, k } = $use(Fns2); return <div><s>{k}</s><Tail2 format={format} /></div>; }\nconst Giver2 = ({ format, k }: { format: (n: number) => string; k: number }) => <div><Fns2.Provider value={{ format, k }}><Middle2 /></Fns2.Provider></div>;', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Giver2 format={(n) => mark + n} k={mark.length} />', texts: ["a1"], later: ["ab1"] },
  { name: "the same, handed on in place, where it reads no state", before: 'const Fns3 = $context<{ format: (n: number) => string; k: number }>();\nfunction Tail3({ format }: { format: (n: number) => string }) { let said = $state(""); return <p><button type="button" onClick={() => (said = format(3))}>say</button>{said}<i class="direct">{format(1)}</i></p>; }\nfunction Middle3() { const { format, k } = $use(Fns3); return <div><s>{k}</s><Tail3 format={(n) => format(n)} /></div>; }\nconst Giver3 = ({ format, k }: { format: (n: number) => string; k: number }) => <div><Fns3.Provider value={{ format, k }}><Middle3 /></Fns3.Provider></div>;', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Giver3 format={(n) => "i" + n} k={mark.length} />', texts: ["i1"], later: ["i1"] },
  { name: "the same, handed on by its name, a choice of two", before: 'const Fns4 = $context<{ format: (n: number) => string; k: number }>();\nfunction Tail4({ format }: { format: (n: number) => string }) { let said = $state(""); return <p><button type="button" onClick={() => (said = format(3))}>say</button>{said}<i class="direct">{format(1)}</i></p>; }\nfunction Middle4() { const { format, k } = $use(Fns4); return <div><s>{k}</s><Tail4 format={format} /></div>; }\nconst Giver4 = ({ format, k }: { format: (n: number) => string; k: number }) => <div><Fns4.Provider value={{ format, k }}><Middle4 /></Fns4.Provider></div>;', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Giver4 format={mark.length > 1 ? (n) => "l" + n : (n) => "s" + n} k={mark.length} />', texts: ["s1"], later: ["l1"] },
  { name: "a function alone in a live context", before: 'const LiveFns = $context.live<{ format: (n: number) => string }>();\nfunction Heard() { const c = $use(LiveFns); return <i class="direct">{c.format(1)}</i>; }\nconst Holder = ({ format }: { format: (n: number) => string }) => <div><LiveFns.Provider value={{ format }}><Heard /></LiveFns.Provider></div>;', setup: 'let mark = $state("a");', body: '<button type="button" onClick={() => (mark += "b")}>NAME</button><Holder format={(n) => mark + n} />', texts: ["a1"], later: ["ab1"] },
  { name: "a function in a live context, in a side that was hidden", before: 'const LiveFns5 = $context.live<{ format: (n: number) => string }>();\nfunction Heard5() { const c = $use(LiveFns5); return <i class="direct">{c.format(1)}</i>; }\nconst Holder5 = ({ format }: { format: (n: number) => string }) => <div><LiveFns5.Provider value={{ format }}><Heard5 /></LiveFns5.Provider></div>;\nfunction Shut5({ name, format }: { name: string; format: (n: number) => string }) { let open = $state(false); return <section><button type="button" onClick={() => (open = !open)}>{name}</button>{open ? <div><Holder5 format={format} /></div> : null}</section>; }', setup: 'let mark = $state("a");', body: '<Shut5 name="NAME" format={(n) => mark + n} /><button type="button" onClick={() => (mark += "b")}>mark</button>', texts: [], later: ["a1"] },
  { name: "a function in a live context, in a new row", before: 'const LiveFns6 = $context.live<{ format: (n: number) => string }>();\nfunction Heard6() { const c = $use(LiveFns6); return <i class="direct">{c.format(1)}</i>; }\nconst Holder6 = ({ format }: { format: (n: number) => string }) => <div><LiveFns6.Provider value={{ format }}><Heard6 /></LiveFns6.Provider></div>;\nfunction Added6({ name, format }: { name: string; format: (n: number) => string }) { let rows = $state([1]); return <section><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>{name}</button><ul>{rows.map((row) => <li key={row}><Holder6 format={format} /></li>)}</ul></section>; }', setup: 'let mark = $state("a");', body: '<Added6 name="NAME" format={(n) => mark + n} /><button type="button" onClick={() => (mark += "b")}>mark</button>', texts: ["a1"], later: ["a1", "a1"] },
  { name: "a function in a plain context, in a side that was hidden", before: 'const PlainFns7 = $context<{ format: (n: number) => string }>();\nfunction Heard7() { const c = $use(PlainFns7); return <i class="direct">{c.format(1)}</i>; }\nconst Holder7 = ({ format }: { format: (n: number) => string }) => <div><PlainFns7.Provider value={{ format }}><Heard7 /></PlainFns7.Provider></div>;\nfunction Shut7({ name, format }: { name: string; format: (n: number) => string }) { let open = $state(false); return <section><button type="button" onClick={() => (open = !open)}>{name}</button>{open ? <div><Holder7 format={format} /></div> : null}</section>; }', setup: 'let mark = $state("a");', body: '<Shut7 name="NAME" format={(n) => mark + n} /><button type="button" onClick={() => (mark += "b")}>mark</button>', texts: [], later: ["a1"] },
  { name: "a function in a plain context, in a new row", before: 'const PlainFns8 = $context<{ format: (n: number) => string }>();\nfunction Heard8() { const c = $use(PlainFns8); return <i class="direct">{c.format(1)}</i>; }\nconst Holder8 = ({ format }: { format: (n: number) => string }) => <div><PlainFns8.Provider value={{ format }}><Heard8 /></PlainFns8.Provider></div>;\nfunction Added8({ name, format }: { name: string; format: (n: number) => string }) { let rows = $state([1]); return <section><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>{name}</button><ul>{rows.map((row) => <li key={row}><Holder8 format={format} /></li>)}</ul></section>; }', setup: 'let mark = $state("a");', body: '<Added8 name="NAME" format={(n) => mark + n} /><button type="button" onClick={() => (mark += "b")}>mark</button>', texts: ["a1"], later: ["a1", "a1"] },
  { name: "a filter", before: 'function Kept({ items, keep, name }: { items: Country[]; keep: (one: Country) => boolean; name: string }) { let least = $state(0); return <div><button type="button" onClick={() => (least += 7)}>{name}</button><ul>{items.filter((one) => keep(one) && one.name.length > least).map((one) => <li key={one.code} class="direct">{one.name}</li>)}</ul></div>; }', setup: "", body: '<Kept name="NAME" items={[...all, { code: "FR", name: "France" }]} keep={(one) => one.code !== "CA"} />', texts: ["United States", "France"], later: ["United States"] },
  { name: "a choice of its own", before: 'function Chosen({ value, label }: { value: Country; label?: (one: Country) => string }) { return <p class="direct">{(label ?? nameOf)(value)}</p>; }', setup: one, body: `${next}<Chosen value={one} label={(it) => it.code} /><Chosen value={one} />`, texts: ["US", "United States"], later: ["CA", "Canada"] },
];

export const shapesPage = `
import type { Children } from "statosphere";
import { type Country, Direct, Root, Row, Through } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }, { code: "CA", name: "Canada" }];
const nameOf = (one: Country) => one.name;
${shapes.map(({ before = "", setup, body, name }, index) => `${before}\nfunction Shape${index}() { ${setup} return <div class="shape">${body.replace("NAME", name)}</div>; }`).join("\n")}
export default () => <main>${shapes.map((_, index) => `<Shape${index} />`).join("")}</main>;
`;

// Each place that the browser writes before a push can bring anything, with the function read as a name and from the props.
export const early = `
type Given = { textOf: (n: number) => string };
export function Control({ textOf }: Given) { return <input aria-label="control" value={textOf(1)} />; }
export function Rows(props: Given) {
  let rows = $state([1]);
  return <div class="rows"><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>Add</button><ul>{rows.map((row) => <li key={row} title={props.textOf(row)}>{row}</li>)}</ul></div>;
}
export function Side({ textOf }: Given) {
  let on = $state(false);
  return <div class="side"><button type="button" onClick={() => (on = !on)}>Turn</button>{on ? <b title={textOf(3)}>shown</b> : null}</div>;
}
export function Handed(props: Given) { return <section class="handed"><Rows textOf={props.textOf} /></section>; }
export function Spread(props: Given) { return <Side {...props} />; }
export function Helped({ textOf }: Given) {
  const label = () => textOf(6);
  return <i class="helped" title={label()}>{label()}</i>;
}
export function Lines(props: Given) {
  let lines = $state([1]);
  let on = $state(false);
  const label = () => props.textOf(7);
  return <div class="lines"><button type="button" onClick={() => { lines = [...lines, lines.length + 1]; on = true; }}>More</button><input aria-label="label" value={label()} /><dl>{lines.map((line) => <dt key={line} title={label()}>{line}</dt>)}</dl>{on ? <em>{label()}</em> : null}</div>;
}
export function Maybe({ first, textOf, last }: { first: string; textOf: ((n: number) => string) | null; last: number }) {
  let one = $state(first);
  let said = $state("");
  return <p class="maybe"><button type="button" onClick={() => { one += "!"; said = [textOf ? textOf(last) : String(textOf), one, last].join(); }}>Tell</button><output>{said}</output></p>;
}
export function Beside({ textOf }: Given) {
  let said = $state("");
  return <div class="beside"><button type="button" onClick={() => (said = textOf(5))}>Say</button><q>{said}</q><Said textOf={textOf} /></div>;
}
function Said({ textOf }: Given) { return <u title="said">{textOf(4)}</u>; }
function Tell({ textOf }: Given) {
  let told = $state("");
  return <span><button type="button" onClick={() => (told = textOf(9))}>Tell</button><q>{told}</q></span>;
}
export const Later = ({ mark }: { mark: string }) => <p class="later"><Tell textOf={(n) => mark + n} /></p>;
function Pressed({ textOf }: Given) {
  let said = $state("");
  return <span><button type="button" onClick={() => (said = textOf(2))}>Press</button><q>{said}</q><u>{textOf(3)}</u></span>;
}
function Between({ textOf }: Given) { return <em><Pressed textOf={textOf} /></em>; }
export function Passed({ textOf }: Given) {
  let rows = $state([{ id: 1, name: "x" }]);
  return <div class="passed"><button type="button" onClick={() => (rows = [...rows, { id: 2, name: "y" }])}>Longer</button><button type="button" onClick={() => (rows = rows.map((row) => ({ ...row, name: row.name + "z" })))}>Rename</button><ol>{rows.map((row) => <li key={row.id}><Between textOf={textOf} />{row.id > 0 && <Pressed textOf={textOf} />}<Between textOf={(n) => row.name + textOf(n)} /></li>)}</ol></div>;
}
export function Listed({ textOf }: Given) {
  let rows = $state([1]);
  return <div class="listed"><button type="button" onClick={() => (rows = [...rows, rows.length + 1])}>Add</button><ol>{rows.map((row) => <li key={row}><Said textOf={textOf} /></li>)}</ol></div>;
}
`;
export const earlyPage = `
import { Beside, Control, Handed, Helped, Later, Lines, Listed, Maybe, Passed, Rows, Side, Spread } from "../early";
export default function Page() {
  let mark = $state("a");
  let helped = $state([1]);
  return <main><button type="button" onClick={() => (mark += "b")}>Mark</button><button type="button" onClick={() => (helped = [...helped, 2])}>Help</button><Helped textOf={(n) => mark + n} />{helped.map((one) => <Helped key={one} textOf={(n) => mark + one + n} />)}<Lines textOf={(n) => mark + n} /><Maybe first="x" textOf={(n) => mark + n} last={8} /><Maybe first="y" textOf={null} last={9} /><Control textOf={(n) => mark + n} /><Rows textOf={(n) => mark + n} /><Side textOf={(n) => mark + n} /><Handed textOf={(n) => mark + n} /><section class="spread"><Spread textOf={(n) => mark + n} /></section><Listed textOf={(n) => mark + n} /><Passed textOf={(n) => mark + n} /><Beside textOf={(n) => mark + n} /><Later mark={mark} /></main>;
}
`;
