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
            <input aria-label={\`Row \${row.id}\`} value={row.text} onInput={(event) => change(row.id, { text: event.currentTarget.value })} />
            <input type="checkbox" aria-label={\`Done \${row.id}\`} checked={row.done} onChange={() => change(row.id, { done: !row.done })} />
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

export const tasks = `export const tasks = $store({ list: [{ id: 1, done: false }, { id: 2, done: false }] });\n`;

export const page = `import { Form, Lazy } from "../components/form.tsx";
import { Field } from "../components/fields.tsx";
import { Group, Item } from "../components/group.tsx";
import { Rows, Tasks } from "../components/rows.tsx";

export default () => (
  <main>
    <Form />
    <Group><Item value="one" /><Item value="two" /><Item value="three" /></Group>
    <Rows />
    <Tasks />
    <Lazy load="interact" />
    <Field aria-label="Fixed" value="fixed" />
    <input aria-label="Plain" />
    <a href="/other/">Other</a>
  </main>
);
`;
