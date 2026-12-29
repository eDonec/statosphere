export const fields = `import type { JSX } from "statosphere";

export function Field({ value, ...props }: { value?: string } & Omit<JSX.IntrinsicElements["input"], "value">) {
  return <input {...props} value={value} />;
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange?: () => void; label: string }) {
  return <label>{label}<input type="checkbox" checked={checked} onChange={onChange} /></label>;
}

export function Labelled({ value, onValue, label }: { value: string; onValue: (value: string) => void; label: string }) {
  return <div><Pick value={value} onValue={onValue} label={label} /></div>;
}

export function Pick({ value, onValue, label }: { value: string; onValue: (value: string) => void; label: string }) {
  return <select aria-label={label} value={value} onChange={(event) => onValue(event.currentTarget.value)}><option>a</option><option>b</option><option>c</option></select>;
}
`;

export const form = `import { Check, Field, Labelled } from "./fields.tsx";

export function Form() {
  let who = $state({ name: "", mail: "" });
  let digits = $state("");
  let on = $state(false);
  let pick = $state("a");
  let plan = $state("free");
  let calls = $state(0);
  let left = $state("");
  return (
    <form>
      <div class="who">
        <Field aria-label="Name" value={who.name} onInput={(event) => { calls++; who = { ...who, name: event.currentTarget.value }; }} />
        <Field aria-label="Mail" value={who.mail} onInput={(event) => { calls++; who = { ...who, mail: event.currentTarget.value }; }} />
      </div>
      <input aria-label="Own name" value={who.name} onInput={(event) => (who = { ...who, name: event.currentTarget.value })} />
      <Field aria-label="Digits" value={digits} onInput={(event) => { if (/^\\d*$/.test(event.currentTarget.value)) digits = event.currentTarget.value; }} />
      <Field aria-label="Unheard" value={left} />
      <Check label="Terms" checked={on} onChange={() => (on = !on)} />
      <Labelled label="Letter" value={pick} onValue={(value) => (pick = value)} />
      {["free", "pro", "team"].map((name) => <label>{name}<input type="radio" name="plan" value={name} checked={plan === name} onChange={() => { calls++; plan = name; }} /></label>)}
      <output>{[who.name, who.mail, digits, on ? "on" : "off", pick, plan, calls].join("|")}</output>
      <button type="button" onClick={() => { left = "set"; who = { name: "n", mail: "m" }; }}>Set</button>
    </form>
  );
}

export function Lazy() {
  let text = $state("");
  return <section><h2>Lazy</h2><Field aria-label="Lazy" value={text} onInput={(event) => (text = event.currentTarget.value)} /><p class="lazy">{text}</p></section>;
}

function Middle({ value, onText }: { value: string; onText: (text: string) => void }) {
  let label = $state("Between");
  return <div><button type="button" onClick={() => (label = "Renamed")}>Rename</button><Field aria-label={label} value={value} onInput={(event) => onText(event.currentTarget.value)} /></div>;
}

export function Outer() {
  let text = $state("");
  return <section><h3>Outer</h3><Middle load="eager" value={text} onText={(value) => (text = value)} /><p class="outer">{text}</p></section>;
}

export function Branch() {
  let open = $state(false);
  let text = $state("");
  return <section><button type="button" onClick={() => (open = !open)}>Open</button>{open && <Field aria-label="Hidden" value={text} onInput={(event) => (text = event.currentTarget.value)} />}<p class="hidden">{text}</p></section>;
}
`;

export const group = `import type { Children } from "statosphere";

export const Choice = $context.live<{ value: string }>();

export function Group({ children }: { children: Children }) {
  let value = $state("one");
  return <fieldset><Choice.Provider value={{ value }}>{children}</Choice.Provider><p class="choice">{value}</p></fieldset>;
}

export function Item({ value }: { value: string }) {
  const group = $use(Choice);
  return <label>{value}<input type="radio" name="group" checked={group.value === value} onChange={() => (group.value = value)} /></label>;
}
`;

export const rows = `import { Field } from "./fields.tsx";
import { tasks } from "./tasks.ts";

export function Rows() {
  let list = $state([{ id: 1, text: "one", done: false }, { id: 2, text: "two", done: false }]);
  const change = (id: number, part: { text?: string; done?: boolean }) => (list = list.map((row) => (row.id === id ? { ...row, ...part } : row)));
  return (
    <div class="rows">
      <ul>
        {list.map((row) => (
          <li key={row.id}>
            <input name={\`row-\${row.id}\`} aria-label={\`Row \${row.id}\`} value={row.text} onInput={(event) => change(row.id, { text: event.currentTarget.value })} />
            <input type="checkbox" name={\`done-\${row.id}\`} aria-label={\`Done \${row.id}\`} checked={row.done} onChange={() => change(row.id, { done: !row.done })} />
            <Field aria-label={\`Part \${row.id}\`} value={row.text} onInput={(event) => change(row.id, { text: event.currentTarget.value })} />
          </li>
        ))}
      </ul>
      <p class="list">{list.map((row) => \`\${row.text}:\${row.done}\`).join("|")}</p>
    </div>
  );
}

function Task({ id, done }: { id: number; done: boolean }) {
  return <li><input type="checkbox" aria-label={\`Task \${id}\`} checked={done} onChange={() => (tasks.list = tasks.list.map((task) => (task.id === id ? { ...task, done: !task.done } : task)))} /></li>;
}

export function Tasks() {
  return <div><ol>{tasks.list.map((task) => <Task key={task.id} id={task.id} done={task.done} />)}</ol><p class="tasks">{tasks.list.map((task) => \`\${task.done}\`).join("|")}</p></div>;
}
`;

export const corners = `import { Field } from "./fields.tsx";
import { draft } from "./tasks.ts";

export function Untouched() {
  let level = $state(33);
  let mail = $state(" a@b.c ");
  let day = $state("never");
  let tint = $state("none");
  let letter = $state("b");
  let letters = $state(["a"]);
  let calls = $state("");
  return (
    <section>
      <Slide value={level} onLevel={(value) => { calls += "level "; level = value; }} />
      <Field type="email" aria-label="Trimmed" value={mail} onInput={(event) => { calls += "mail "; mail = event.currentTarget.value; }} />
      <Field type="date" aria-label="Day" value={day} onInput={(event) => { calls += "day "; day = event.currentTarget.value; }} />
      <Field type="color" aria-label="Tint" value={tint} onInput={(event) => { calls += "tint "; tint = event.currentTarget.value; }} />
      <select aria-label="Late letter" value={letter.trim()} onChange={(event) => { calls += "letter "; letter = event.currentTarget.value; }}>{letters.map((each) => <option key={each}>{each}</option>)}</select>
      <button type="button" onClick={() => (letters = ["a", "b"])}>More letters</button>
      <p class="untouched">{\`\${calls}|\${letter}\`}</p>
    </section>
  );
}

function Slide({ value, onLevel }: { value: number; onLevel: (value: number) => void }) {
  return <input type="range" min="0" max="100" step="5" aria-label="Level" value={value} onInput={(event) => onLevel(+event.currentTarget.value)} />;
}

export function Ticks() {
  let list = $state([{ id: 1, done: false }, { id: 2, done: false }]);
  return (
    <div>
      <ul>{list.map((row) => <li key={row.id}><input type="checkbox" aria-label={\`Tick \${row.id}\`} checked={row.done} onChange={() => (list = list.map((each) => (each.id === row.id ? { ...each, done: !each.done } : each)))} /></li>)}</ul>
      <button type="button" onClick={() => (list = list.map((each) => ({ ...each, done: false })))}>Untick</button>
      <p class="ticks">{list.map(({ done }) => \`\${done}\`).join("|")}</p>
    </div>
  );
}

function Option({ value, checked, onPick, name }: { value: string; checked: boolean; onPick: (value: string) => void; name: string }) {
  return <label>{value}<input type="radio" name={name} checked={checked} onChange={() => onPick(value)} /></label>;
}

export function Split({ name, refuses = "" }: { name: string; refuses?: string }) {
  let picked = $state(\`\${name}-a\`);
  let calls = $state(0);
  const pick = (value: string) => {
    calls++;
    if (value !== refuses) picked = value;
  };
  return (
    <fieldset>
      <Option name={name} value={\`\${name}-a\`} checked={picked === \`\${name}-a\`} onPick={pick} />
      <Option name={name} value={\`\${name}-b\`} checked={picked === \`\${name}-b\`} onPick={pick} load={{ media: "(min-width: 1500px)" }} />
      <p class={name}>{\`\${picked}|\${calls}\`}</p>
    </fieldset>
  );
}

export function Draft() {
  return <input aria-label="Draft" value={draft.text.trimStart()} onInput={(event) => (draft.text = event.currentTarget.value)} />;
}

export function Wipe() {
  return <div><button type="button" onClick={() => (draft.text = "")}>Wipe</button><p class="draft">{draft.text}</p></div>;
}

export function Throws() {
  let text = $state("");
  let kind = $state("");
  return <div><input aria-label="Throws" value={text.trim()} onInput={(event) => { if (event.currentTarget.value === "early") throw new Error("refused"); kind = event instanceof InputEvent ? "InputEvent" : "Event"; text = event.currentTarget.value; }} /><p class="throws">{\`\${text}|\${kind}\`}</p></div>;
}
`;

export const tasks = `export const tasks = $store({ list: [{ id: 1, done: false }, { id: 2, done: false }] });\nexport const draft = $store({ text: "" });\n`;

export const page = `import { Branch, Form, Lazy, Outer } from "../components/form.tsx";
import { Field } from "../components/fields.tsx";
import { Draft, Split, Throws, Ticks, Untouched, Wipe } from "../components/corners.tsx";
import { Group, Item } from "../components/group.tsx";
import { Rows, Tasks } from "../components/rows.tsx";

export default () => (
  <main>
    <Form />
    <Group><Item value="one" /><Item value="two" /><Item value="three" /></Group>
    <Rows />
    <Tasks />
    <Lazy load="interact" />
    <Outer load="interact" />
    <Branch />
    <Untouched />
    <Ticks />
    <Split name="kept" />
    <Split name="put" refuses="put-b" />
    <Draft load={{ media: "(min-width: 1500px)" }} />
    <Wipe />
    <Throws />
    <Field aria-label="Fixed" value="fixed" />
    <input aria-label="Plain" />
    <a href="/other/">Other</a>
  </main>
);
`;
